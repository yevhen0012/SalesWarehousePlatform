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

/** AssemblyAI v2 is deprecated; use v3 (Universal Streaming). */
const ASSEMBLYAI_WS_V3_BASE = 'wss://streaming.assemblyai.com/v3/ws';
const SAMPLE_RATE = 16000;
/** AssemblyAI expects 50–1000 ms per chunk. 16kHz 16-bit: 50ms = 1600 bytes, 1000ms = 32000 bytes. */
const MIN_CHUNK_BYTES = 1600;
const MAX_CHUNK_BYTES = 32000;
/** Send 50ms silence every 45s to avoid 3006 inactivity close (60s timeout). */
const KEEPALIVE_MS = 45000;
const SILENCE_CHUNK = Buffer.alloc(MIN_CHUNK_BYTES);

function buildV3Url(): string {
  const params = new URLSearchParams();
  params.set('sample_rate', String(SAMPLE_RATE));
  params.set('format_turns', 'true');
  params.set('inactivity_timeout', '60'); // keep session alive 60s without audio (avoid silent close)
  return `${ASSEMBLYAI_WS_V3_BASE}?${params.toString()}`;
}

@Injectable()
export class TranscriptionService implements OnModuleDestroy {
  private liveConnections = new Map<
    string,
    {
      ws: WebSocket;
      satisfiedRules: string[];
      transcriptBuffer: TranscriptChunk[];
      keepAliveTimer?: NodeJS.Timeout;
    }
  >();

  /** Buffer audio that arrives before AssemblyAI connection is open. Key = callId:speaker */
  private audioBuffer = new Map<string, Buffer[]>();
  /** Accumulate audio to send only 50–1000 ms chunks (avoid 3007 Input Duration Violation). Key = callId:speaker */
  private sendAccumulator = new Map<string, Buffer>();

  private sessionKey(callId: string, speaker: 'rep' | 'customer'): string {
    return `${callId}:${speaker}`;
  }

  constructor(private readonly prisma: PrismaService) {}

  isConfigured(): boolean {
    return !!env.assemblyaiApiKey;
  }

  /**
   * Start a live transcription session for one speaker (rep or customer) on a call.
   * Call stopTranscription(callId) when call ends to stop both sessions.
   */
  async startTranscription(
    callId: string,
    speaker: 'rep' | 'customer',
    onTranscript: OnTranscriptCallback,
    onCompliance: OnComplianceCallback,
  ): Promise<boolean> {
    if (!env.assemblyaiApiKey?.trim()) return false;

    const key = this.sessionKey(callId, speaker);
    this.audioBuffer.set(key, []);

    const url = buildV3Url();
    const ws = new WebSocket(url, {
      headers: {
        Authorization: env.assemblyaiApiKey,
      },
    });

    const state = { satisfiedRules: [] as string[], transcriptBuffer: [] as TranscriptChunk[] };

    ws.on('open', () => {
      const keepAliveTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(SILENCE_CHUNK);
          } catch {
            // ignore
          }
        }
      }, KEEPALIVE_MS);
      const conn = { ws, ...state, keepAliveTimer };
      this.liveConnections.set(key, conn);
      const buffered = this.audioBuffer.get(key) ?? [];
      this.audioBuffer.delete(key);
      // Merge pre-open buffers into send accumulator and flush in valid chunk sizes
      let acc = this.sendAccumulator.get(key) ?? Buffer.alloc(0);
      for (const buf of buffered) acc = Buffer.concat([acc, buf]);
      this.sendAccumulator.set(key, acc);
      this.flushAudioChunks(key, conn);
    });

    ws.on('message', (data: Buffer | string) => {
      try {
        const raw = typeof data === 'string' ? data : data.toString('utf8');
        const msg = JSON.parse(raw) as {
          type?: string;
          transcript?: string;
          turn_is_formatted?: boolean;
        };
        if (msg.type === 'Begin' || msg.type === 'Termination') return;
        if (msg.type !== 'Turn') return;
        const text = (msg.transcript ?? '').trim();
        if (!text) return;

        const isFinal = msg.turn_is_formatted === true;
        const chunk: TranscriptChunk = {
          speaker,
          text,
          timestamp: Math.floor(Date.now() / 1000),
          isFinal,
        };
        const conn = this.liveConnections.get(key);
        if (conn) conn.transcriptBuffer.push(chunk);
        onTranscript(chunk);

        if (isFinal && conn && speaker === 'rep') {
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

    ws.on('error', (err) => {
      console.error('[Transcription] AssemblyAI WS error', callId, speaker, (err as Error)?.message ?? err);
    });

    ws.on('close', (code, reason) => {
      const conn = this.liveConnections.get(key);
      if (conn?.keepAliveTimer) clearInterval(conn.keepAliveTimer);
      this.liveConnections.delete(key);
      this.audioBuffer.delete(key);
      this.sendAccumulator.delete(key);
      if (code !== 1000 && code !== 1005) {
        console.warn('[Transcription] AssemblyAI WS closed', callId, speaker, code, reason?.toString?.() ?? reason);
      }
    });

    return true;
  }

  /** Flush accumulated audio in 50–1000 ms chunks to avoid AssemblyAI 3007. */
  private flushAudioChunks(
    key: string,
    conn: { ws: WebSocket; satisfiedRules: string[]; transcriptBuffer: TranscriptChunk[]; keepAliveTimer?: NodeJS.Timeout },
  ): void {
    let acc = this.sendAccumulator.get(key);
    if (!acc || acc.length < MIN_CHUNK_BYTES || conn.ws.readyState !== WebSocket.OPEN) return;
    while (acc.length >= MIN_CHUNK_BYTES && conn.ws.readyState === WebSocket.OPEN) {
      const toSend = Math.min(MAX_CHUNK_BYTES, acc.length);
      const chunk = acc.subarray(0, toSend);
      acc = acc.length > toSend ? acc.subarray(toSend) : Buffer.alloc(0);
      try {
        conn.ws.send(chunk);
      } catch {
        break;
      }
    }
    if (acc.length > 0) this.sendAccumulator.set(key, acc);
    else this.sendAccumulator.delete(key);
  }

  /** Send audio chunk to the AssemblyAI connection for this call and speaker. */
  sendAudio(callId: string, speaker: 'rep' | 'customer', audio: Buffer | Uint8Array): boolean {
    const key = this.sessionKey(callId, speaker);
    const buf = Buffer.isBuffer(audio) ? audio : Buffer.from(audio);
    const conn = this.liveConnections.get(key);
    if (conn) {
      let acc = this.sendAccumulator.get(key) ?? Buffer.alloc(0);
      acc = Buffer.concat([acc, buf]);
      this.sendAccumulator.set(key, acc);
      this.flushAudioChunks(key, conn);
      return true;
    }
    const list = this.audioBuffer.get(key);
    if (list) {
      list.push(buf);
      return true;
    }
    return false;
  }

  /** Stop all transcription sessions for this call (rep + customer) and persist merged transcript. */
  async stopTranscription(callId: string, persistTranscript?: TranscriptChunk[]): Promise<TranscriptChunk[]> {
    const repKey = this.sessionKey(callId, 'rep');
    const customerKey = this.sessionKey(callId, 'customer');
    const buffers: TranscriptChunk[] = persistTranscript ?? [];
    for (const key of [repKey, customerKey]) {
      this.audioBuffer.delete(key);
      this.sendAccumulator.delete(key);
      const conn = this.liveConnections.get(key);
      if (conn) {
        buffers.push(...conn.transcriptBuffer);
        try {
          if (conn.ws.readyState === WebSocket.OPEN) {
            try {
              conn.ws.send(JSON.stringify({ type: 'Terminate' }));
            } catch {
              // ignore
            }
            conn.ws.close();
          }
        } catch {}
        this.liveConnections.delete(key);
      }
    }
    const buffer = buffers.length > 0 ? buffers.sort((a, b) => a.timestamp - b.timestamp) : [];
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
            conn.ws.send(JSON.stringify({ type: 'Terminate' }));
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
