import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { createClient, LiveTranscriptionEvents } from '@deepgram/sdk';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { evaluateCompliance, DEFAULT_COMPLIANCE_RULES } from '../compliance/compliance.service';

export type TranscriptChunk = {
  speaker: 'rep' | 'customer';
  text: string;
  timestamp: number;
  isFinal?: boolean;
};

export type OnTranscriptCallback = (chunk: TranscriptChunk) => void;
export type OnComplianceCallback = (data: { satisfiedRules: string[]; score: number }) => void;

type DeepgramTranscriptData = {
  channel?: { alternatives?: Array<{ transcript?: string; words?: Array<{ speaker?: number }> }> };
  is_final?: boolean;
};

@Injectable()
export class TranscriptionService implements OnModuleDestroy {
  private liveConnections = new Map<
    string,
    {
      live: { send: (data: Buffer | Uint8Array) => void; requestClose: () => void };
      satisfiedRules: string[];
      transcriptBuffer: TranscriptChunk[];
    }
  >();

  /** Buffer audio that arrives before Deepgram connection is open. */
  private audioBuffer = new Map<string, Buffer[]>();

  constructor(private readonly prisma: PrismaService) {}

  isConfigured(): boolean {
    return !!env.deepgramApiKey;
  }

  /**
   * Start a live transcription session for a call.
   * Call stopTranscription(callId) when call ends.
   */
  async startTranscription(
    callId: string,
    onTranscript: OnTranscriptCallback,
    onCompliance: OnComplianceCallback,
  ): Promise<boolean> {
    if (!env.deepgramApiKey) return false;

    this.audioBuffer.set(callId, []);
    const dg = createClient(env.deepgramApiKey);
    const live = dg.listen.live({
      model: 'nova-2',
      language: 'en',
      smart_format: true,
      diarize: true,
      punctuate: true,
      encoding: 'linear16',
      sample_rate: 16000,
    });

    const state = { satisfiedRules: [] as string[], transcriptBuffer: [] as TranscriptChunk[] };

    live.on(LiveTranscriptionEvents.Open, () => {
      const conn = { live: live as any, ...state };
      this.liveConnections.set(callId, conn);
      const buffered = this.audioBuffer.get(callId) ?? [];
      this.audioBuffer.delete(callId);
      for (const buf of buffered) conn.live.send(buf);
    });

    live.on(LiveTranscriptionEvents.Transcript, (data: DeepgramTranscriptData) => {
      const alt = data.channel?.alternatives?.[0];
      const text = alt?.transcript?.trim();
      if (!text) return;

      const speakerNum = alt?.words?.[0]?.speaker ?? 0;
      const speaker: 'rep' | 'customer' = speakerNum === 0 ? 'rep' : 'customer';

      const chunk: TranscriptChunk = {
        speaker,
        text,
        timestamp: Math.floor(Date.now() / 1000),
        isFinal: data.is_final ?? true,
      };
      const conn = this.liveConnections.get(callId);
      if (conn) conn.transcriptBuffer.push(chunk);
      onTranscript(chunk);

      if (chunk.isFinal && conn) {
        const { satisfiedRules, score } = evaluateCompliance(text, conn.satisfiedRules, DEFAULT_COMPLIANCE_RULES);
        conn.satisfiedRules = satisfiedRules;
        onCompliance({ satisfiedRules, score });
      }
    });

    live.on(LiveTranscriptionEvents.Error, () => {
      // Deepgram error — ignore or handle silently
    });

    live.on(LiveTranscriptionEvents.Close, () => {
      this.liveConnections.delete(callId);
      this.audioBuffer.delete(callId);
    });

    return true;
  }

  /** Send audio chunk to the active Deepgram connection for this call. */
  sendAudio(callId: string, audio: Buffer | Uint8Array): boolean {
    const conn = this.liveConnections.get(callId);
    if (conn) {
      conn.live.send(audio);
      return true;
    }
    const buf = Buffer.isBuffer(audio) ? audio : Buffer.from(audio);
    const list = this.audioBuffer.get(callId);
    if (list) {
      list.push(buf);
      return true;
    }
    return false;
  }

  /** Stop transcription and optionally persist transcript to DB. */
  async stopTranscription(callId: string, persistTranscript?: TranscriptChunk[]): Promise<TranscriptChunk[]> {
    this.audioBuffer.delete(callId);
    const conn = this.liveConnections.get(callId);
    const buffer = conn?.transcriptBuffer ?? persistTranscript ?? [];
    if (conn) {
      try {
        conn.live.requestClose();
      } catch {}
      this.liveConnections.delete(callId);
    }

    if (buffer.length > 0) {
      await this.prisma.transcript.createMany({
        data: buffer.map((t) => ({
          callId,
          speaker: t.speaker,
          text: t.text,
          timestamp: new Date(t.timestamp * 1000),
        })),
      });
    }
    return buffer;
  }

  onModuleDestroy() {
    for (const [, conn] of this.liveConnections) {
      try {
        conn.live.requestClose();
      } catch {}
    }
    this.liveConnections.clear();
  }
}
