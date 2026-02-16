import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Server } from 'ws';
import { IncomingMessage } from 'http';
import { env } from '../config/env';
import { TranscriptionService } from '../transcription/transcription.service';
import { evaluateCompliance, DEFAULT_COMPLIANCE_RULES } from '../compliance/compliance.service';

type WebSocketClient = WebSocket & {
  userId?: string | null;
  userEmail?: string | null;
  callId?: string | null;
  send: (data: string) => void;
  readyState: number;
  close: (code?: number, reason?: string) => void;
};

// In-memory compliance state per call (keyword-based, no LLM)
const callComplianceState = new Map<string, { satisfiedRules: string[] }>();

@WebSocketGateway({ path: '/ws' })
export class WsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly transcription: TranscriptionService,
  ) {}

  handleConnection(client: WebSocketClient, request?: IncomingMessage) {
    const url = new URL(request?.url ?? '', `http://${request?.headers?.host ?? 'localhost'}`);
    const token =
      url.searchParams.get('token') ??
      (request?.headers?.['sec-websocket-protocol'] as string)?.replace('Bearer ', '');
    const allowAnonymous = env.nodeEnv === 'development' && process.env.WS_ALLOW_ANONYMOUS === 'true';

    if (!token && !allowAnonymous) {
      client.close(4001, 'Missing auth token');
      return;
    }

    if (token) {
      try {
        const decoded = this.jwtService.verify<{ sub: string; email?: string }>(token, {
          secret: env.sessionSecret,
        });
        client.userId = decoded.sub;
        client.userEmail = decoded.email;
        client.send(JSON.stringify({ type: 'connected', userId: decoded.sub, email: decoded.email }));
      } catch {
        client.close(4002, 'Invalid or expired token');
        return;
      }
    } else {
      client.userId = null;
      client.userEmail = null;
      client.send(JSON.stringify({ type: 'connected', message: 'Anonymous (dev only)' }));
    }
  }

  handleDisconnect(client: WebSocketClient) {
    client.callId = null;
  }

  /** Send message to all WS connections for a specific user (e.g. user-update sync). */
  sendToUser(userId: string, msg: object) {
    const data = JSON.stringify(msg);
    this.server.clients.forEach((c) => {
      const ws = c as unknown as WebSocketClient;
      if (ws.readyState === 1 && ws.userId === userId) {
        ws.send(data);
      }
    });
  }

  /** Broadcast to all clients subscribed to this callId */
  private broadcastToCall(callId: string, msg: object) {
    const data = JSON.stringify(msg);
    this.server.clients.forEach((c) => {
      const ws = c as unknown as WebSocketClient;
      if (ws.readyState === 1 && ws.callId === callId) {
        ws.send(data);
      }
    });
  }

  @SubscribeMessage('message')
  handleMessage(client: WebSocketClient, payload: unknown) {
    const from = client.userEmail ?? 'anonymous';
    this.server.clients.forEach((c) => {
      if (c.readyState === 1) {
        (c as unknown as WebSocketClient).send(JSON.stringify({ type: 'message', from, payload }));
      }
    });
    return { type: 'message', from, payload };
  }

  @SubscribeMessage('join-call')
  async handleJoinCall(client: WebSocketClient, payload: { callId: string }) {
    const callId = payload?.callId;
    if (!callId) return;
    client.callId = callId;
    if (!callComplianceState.has(callId)) {
      callComplianceState.set(callId, { satisfiedRules: [] });
    }
    const state = callComplianceState.get(callId)!;
    client.send(
      JSON.stringify({
        type: 'compliance',
        satisfiedRules: state.satisfiedRules,
        score: Math.round((state.satisfiedRules.length / DEFAULT_COMPLIANCE_RULES.length) * 100),
      }),
    );
    if (
      this.transcription.isConfigured() &&
      !this.transcriptionSessions.has(callId)
    ) {
      this.transcriptionSessions.add(callId);
      await this.transcription.startTranscription(
        callId,
        (chunk) => this.broadcastToCall(callId, { type: 'transcript', ...chunk }),
        ({ satisfiedRules, score }) => {
          const s = callComplianceState.get(callId) ?? { satisfiedRules: [] };
          s.satisfiedRules = satisfiedRules;
          callComplianceState.set(callId, s);
          this.broadcastToCall(callId, { type: 'compliance', satisfiedRules, score });
        },
      );
    }
  }

  @SubscribeMessage('leave-call')
  handleLeaveCall(client: WebSocketClient) {
    client.callId = null;
  }

  @SubscribeMessage('end-call')
  async handleEndCall(client: WebSocketClient, payload: { callId: string }) {
    const callId = payload?.callId;
    if (!callId) return;
    this.transcriptionSessions.delete(callId);
    await this.transcription.stopTranscription(callId);
    callComplianceState.delete(callId);
    client.callId = null;
  }

  private transcriptionSessions = new Set<string>();

  @SubscribeMessage('audio')
  handleAudio(client: WebSocketClient, payload: { callId: string; data: string }) {
    const { callId, data } = payload ?? {};
    if (!callId || !data) return;
    try {
      const buf = Buffer.from(data, 'base64');
      this.transcription.sendAudio(callId, buf);
    } catch {}
  }

  /**
   * Simulate transcript chunk (demo mode when Deepgram not configured).
   * Runs compliance evaluation and broadcasts to call subscribers.
   */
  @SubscribeMessage('simulate-transcript')
  handleSimulateTranscript(
    client: WebSocketClient,
    payload: { callId: string; speaker: 'rep' | 'customer'; text: string },
  ) {
    const { callId, speaker, text } = payload ?? {};
    if (!callId || !text?.trim()) return;

    const chunk = { speaker, text: text.trim(), timestamp: Math.floor(Date.now() / 1000), isFinal: true };
    this.broadcastToCall(callId, { type: 'transcript', ...chunk });

    const state = callComplianceState.get(callId) ?? { satisfiedRules: [] };
    const { satisfiedRules, score } = evaluateCompliance(text, state.satisfiedRules, DEFAULT_COMPLIANCE_RULES);
    state.satisfiedRules = satisfiedRules;
    callComplianceState.set(callId, state);
    this.broadcastToCall(callId, { type: 'compliance', satisfiedRules, score });
  }
}
