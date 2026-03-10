import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import WebSocket from 'ws';
import { env } from '../config/env';

const ASSEMBLYAI_WS_URL = 'wss://streaming.assemblyai.com/v3/ws';
const SAMPLE_RATE = 16000;
/** AssemblyAI expects 50–1000 ms per chunk. 16kHz 16-bit: 50ms = 1600 bytes. */
const MIN_CHUNK_BYTES = 1600;
const MAX_CHUNK_BYTES = 32000;
const KEEPALIVE_MS = 45000;
const SILENCE_CHUNK = Buffer.alloc(MIN_CHUNK_BYTES);

export type AssemblyAITurnCallback = (payload: {
  transcript: string;
  isFinal: boolean;
  endOfTurn?: boolean;
}) => void;

/**
 * AssemblyAI real-time streaming STT for the AI assistant (RAG).
 * Receives linear16 PCM at 16kHz mono (same audio path as compliance STT).
 * Emits transcript turns to the callback for RAG/suggestions.
 */
@Injectable()
export class AssemblyAIStreamingService implements OnModuleDestroy {
  private readonly logger = new Logger(AssemblyAIStreamingService.name);
  private sessions = new Map<
    string,
    {
      ws: WebSocket;
      audioBuffer: Buffer[];
      keepAliveTimer?: NodeJS.Timeout;
    }
  >();
  private callbacks = new Map<string, AssemblyAITurnCallback>();
  /** Buffer audio that arrives before AssemblyAI connection is open */
  private pendingBuffers = new Map<string, Buffer[]>();
  /** Accumulate audio to send only 50–1000 ms chunks (avoid 3007). */
  private sendAccumulator = new Map<string, Buffer>();

  isConfigured(): boolean {
    return !!env.assemblyaiApiKey?.trim();
  }

  /**
   * Start an AssemblyAI streaming session for a call.
   * Audio sent via sendAudio() will be forwarded to AssemblyAI.
   * Turn events (partial/final transcript) are passed to onTurn.
   */
  async startSession(
    callId: string,
    onTurn: AssemblyAITurnCallback,
  ): Promise<boolean> {
    if (!env.assemblyaiApiKey?.trim()) return false;

    this.pendingBuffers.set(callId, []);
    this.callbacks.set(callId, onTurn);

    const url = `${ASSEMBLYAI_WS_URL}?sample_rate=${SAMPLE_RATE}&format_turns=true&inactivity_timeout=60`;
    const ws = new WebSocket(url, {
      headers: {
        Authorization: env.assemblyaiApiKey,
      },
    });

    const audioBuffer: Buffer[] = [];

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
      const session = { ws, audioBuffer, keepAliveTimer };
      this.sessions.set(callId, session);
      const buffered = this.pendingBuffers.get(callId) ?? [];
      this.pendingBuffers.delete(callId);
      let acc = this.sendAccumulator.get(callId) ?? Buffer.alloc(0);
      for (const buf of buffered) acc = Buffer.concat([acc, buf]);
      this.sendAccumulator.set(callId, acc);
      this.flushRagChunks(callId, session);
      this.logger.log(`Session opened callId=${callId}`);
    });

    ws.on('message', (data: Buffer | string) => {
      try {
        const raw = typeof data === 'string' ? data : data.toString('utf8');
        const msg = JSON.parse(raw) as {
          type?: string;
          transcript?: string;
          turn_is_formatted?: boolean;
          end_of_turn?: boolean;
        };
        if (msg.type === 'Turn' && msg.transcript != null) {
          const cb = this.callbacks.get(callId);
          if (cb) {
            cb({
              transcript: String(msg.transcript).trim(),
              isFinal: !!msg.turn_is_formatted,
              endOfTurn: msg.end_of_turn,
            });
          }
        }
      } catch {
        // ignore parse errors
      }
    });

    ws.on('error', (err) => {
      console.error('[AssemblyAI RAG] WS error', callId, (err as Error)?.message ?? err);
    });

    ws.on('close', (code, reason) => {
      const session = this.sessions.get(callId);
      if (session?.keepAliveTimer) clearInterval(session.keepAliveTimer);
      this.sessions.delete(callId);
      this.callbacks.delete(callId);
      this.pendingBuffers.delete(callId);
      this.sendAccumulator.delete(callId);
      if (code !== 1000 && code !== 1005) {
        console.warn('[AssemblyAI RAG] WS closed', callId, code, reason?.toString?.() ?? reason);
      }
    });

    return true;
  }

  private flushRagChunks(
    callId: string,
    session: { ws: WebSocket; audioBuffer: Buffer[] },
  ): void {
    let acc = this.sendAccumulator.get(callId);
    if (!acc || acc.length < MIN_CHUNK_BYTES || session.ws.readyState !== WebSocket.OPEN) return;
    while (acc.length >= MIN_CHUNK_BYTES && session.ws.readyState === WebSocket.OPEN) {
      const toSend = Math.min(MAX_CHUNK_BYTES, acc.length);
      const chunk = acc.subarray(0, toSend);
      acc = acc.length > toSend ? acc.subarray(toSend) : Buffer.alloc(0);
      try {
        session.ws.send(chunk);
      } catch {
        break;
      }
    }
    if (acc.length > 0) this.sendAccumulator.set(callId, acc);
    else this.sendAccumulator.delete(callId);
  }

  sendAudio(callId: string, audio: Buffer | Uint8Array): boolean {
    const buf = Buffer.isBuffer(audio) ? audio : Buffer.from(audio);
    const session = this.sessions.get(callId);
    if (session) {
      let acc = this.sendAccumulator.get(callId) ?? Buffer.alloc(0);
      acc = Buffer.concat([acc, buf]);
      this.sendAccumulator.set(callId, acc);
      this.flushRagChunks(callId, session);
      return true;
    }
    const pending = this.pendingBuffers.get(callId);
    if (pending) {
      pending.push(buf);
      return true;
    }
    return false;
  }

  async stopSession(callId: string): Promise<void> {
    this.pendingBuffers.delete(callId);
    this.sendAccumulator.delete(callId);
    const session = this.sessions.get(callId);
    if (session) {
      if (session.keepAliveTimer) clearInterval(session.keepAliveTimer);
      try {
        if (session.ws.readyState === WebSocket.OPEN) {
          session.ws.send(JSON.stringify({ type: 'Terminate' }));
          session.ws.close();
        }
      } catch {
        // ignore
      }
      this.sessions.delete(callId);
      this.callbacks.delete(callId);
    }
  }

  onModuleDestroy() {
    for (const [callId, session] of this.sessions) {
      try {
        if (session.ws.readyState === WebSocket.OPEN) {
          session.ws.send(JSON.stringify({ type: 'Terminate' }));
          session.ws.close();
        }
      } catch {
        // ignore
      }
    }
    this.sessions.clear();
    this.callbacks.clear();
  }
}
