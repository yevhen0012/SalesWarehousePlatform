import { Injectable, OnModuleDestroy } from '@nestjs/common';
import WebSocket from 'ws';
import { env } from '../config/env';

const ASSEMBLYAI_WS_URL = 'wss://streaming.assemblyai.com/v3/ws';
const SAMPLE_RATE = 16000;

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
  private sessions = new Map<
    string,
    {
      ws: WebSocket;
      audioBuffer: Buffer[];
    }
  >();
  private callbacks = new Map<string, AssemblyAITurnCallback>();
  /** Buffer audio that arrives before AssemblyAI connection is open */
  private pendingBuffers = new Map<string, Buffer[]>();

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

    const url = `${ASSEMBLYAI_WS_URL}?sample_rate=${SAMPLE_RATE}&format_turns=true`;
    const ws = new WebSocket(url, {
      headers: {
        Authorization: env.assemblyaiApiKey,
      },
    });

    const audioBuffer: Buffer[] = [];

    ws.on('open', () => {
      this.sessions.set(callId, { ws, audioBuffer });
      const buffered = this.pendingBuffers.get(callId) ?? [];
      this.pendingBuffers.delete(callId);
      for (const buf of buffered) {
        if (ws.readyState === WebSocket.OPEN) ws.send(buf);
      }
      console.log('[AssemblyAI] Session opened', { callId });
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
      this.sessions.delete(callId);
      this.callbacks.delete(callId);
      this.pendingBuffers.delete(callId);
      if (code !== 1000 && code !== 1005) {
        console.warn('[AssemblyAI RAG] WS closed', callId, code, reason?.toString?.() ?? reason);
      }
    });

    return true;
  }

  sendAudio(callId: string, audio: Buffer | Uint8Array): boolean {
    const buf = Buffer.isBuffer(audio) ? audio : Buffer.from(audio);
    const session = this.sessions.get(callId);
    if (session) {
      if (session.ws.readyState === WebSocket.OPEN) {
        session.ws.send(buf);
        return true;
      }
      session.audioBuffer.push(buf);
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
    const session = this.sessions.get(callId);
    if (session) {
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
