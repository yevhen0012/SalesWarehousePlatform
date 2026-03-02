import { Injectable, OnModuleDestroy } from '@nestjs/common';
import WebSocket from 'ws';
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

const ASSEMBLYAI_WS_URL_V2 = 'wss://api.assemblyai.com/v2/realtime/ws';
const SAMPLE_RATE = 16000;

@Injectable()
export class TranscriptionService implements OnModuleDestroy {
  private liveConnections = new Map<
    string,
    {
      ws: WebSocket;
      satisfiedRules: string[];
      transcriptBuffer: TranscriptChunk[];
    }
  >();

  /** Buffer audio that arrives before AssemblyAI connection is open. */
  private audioBuffer = new Map<string, Buffer[]>();

  constructor(private readonly prisma: PrismaService) {}

  isConfigured(): boolean {
    return !!env.assemblyaiApiKey;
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
    if (!env.assemblyaiApiKey?.trim()) return false;

    this.audioBuffer.set(callId, []);

    const url = `${ASSEMBLYAI_WS_URL_V2}?sample_rate=${SAMPLE_RATE}`;
    const ws = new WebSocket(url, {
      headers: {
        Authorization: env.assemblyaiApiKey,
      },
    });

    const state = { satisfiedRules: [] as string[], transcriptBuffer: [] as TranscriptChunk[] };

    ws.on('open', () => {
      const conn = { ws, ...state };
      this.liveConnections.set(callId, conn);
      const buffered = this.audioBuffer.get(callId) ?? [];
      this.audioBuffer.delete(callId);
      for (const buf of buffered) {
        if (ws.readyState === WebSocket.OPEN) ws.send(buf);
      }
    });

    ws.on('message', (data: Buffer | string) => {
      try {
        const raw = typeof data === 'string' ? data : data.toString('utf8');
        const msg = JSON.parse(raw) as {
          text?: string;
          message_type?: string;
        };
        const text = msg.text?.trim();
        if (!text) return;

        const isFinal = msg.message_type === 'FinalTranscript';
        const chunk: TranscriptChunk = {
          speaker: 'rep',
          text,
          timestamp: Math.floor(Date.now() / 1000),
          isFinal,
        };
        const conn = this.liveConnections.get(callId);
        if (conn) conn.transcriptBuffer.push(chunk);
        onTranscript(chunk);

        if (isFinal && conn) {
          const { satisfiedRules, score } = evaluateCompliance(
            text,
            conn.satisfiedRules,
            DEFAULT_COMPLIANCE_RULES,
          );
          conn.satisfiedRules = satisfiedRules;
          onCompliance({ satisfiedRules, score });
        }
      } catch {
        // ignore parse errors
      }
    });

    ws.on('error', () => {
      // AssemblyAI error — ignore or handle silently
    });

    ws.on('close', () => {
      this.liveConnections.delete(callId);
      this.audioBuffer.delete(callId);
    });

    return true;
  }

  /** Send audio chunk to the active AssemblyAI connection for this call. */
  sendAudio(callId: string, audio: Buffer | Uint8Array): boolean {
    const conn = this.liveConnections.get(callId);
    if (conn) {
      if (conn.ws.readyState === WebSocket.OPEN) {
        conn.ws.send(audio);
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
        if (conn.ws.readyState === WebSocket.OPEN) {
          try {
            conn.ws.send(JSON.stringify({ terminate_session: true }));
          } catch {
            // ignore
          }
          conn.ws.close();
        }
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
        if (conn.ws.readyState === WebSocket.OPEN) {
          try {
            conn.ws.send(JSON.stringify({ terminate_session: true }));
          } catch {
            // ignore
          }
          conn.ws.close();
        }
      } catch {}
    }
    this.liveConnections.clear();
  }
}
