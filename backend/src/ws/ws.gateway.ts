/**
 * WebSocket gateway for the dialer: real-time audio, live transcript, compliance, and AI assistant.
 *
 * Live transcript: Client sends PCM audio (event "audio"); TranscriptionService streams to AssemblyAI
 * and broadcasts transcript chunks (type "transcript"). When server-side STT is not configured,
 * client can send simulate-transcript (browser Speech Recognition) and we run compliance on that.
 *
 * Compliance: On each transcript update we evaluate org compliance rules (disclosure + prohibited
 * language). Satisfied rules and score are broadcast (type "compliance"); violated rules are
 * broadcast so the UI can show alerts. Violations are persisted to DB only when the user saves
 * the call (PATCH /calls/:id with violations).
 *
 * AssemblyAI RAG assist: AssemblyAIStreamingService runs in parallel for the same audio stream;
 * it sends assistant-transcript and we derive RAG suggestions from transcript turns (stub;
 * replace ragSuggestionFromTranscript with real RAG/LLM when available).
 */
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Server } from 'ws';
import { PrismaService } from '../prisma/prisma.service';
import { CallsService } from '../calls/calls.service';
import { IncomingMessage } from 'http';
import { env } from '../config/env';
import { TranscriptionService } from '../transcription/transcription.service';
import { AssemblyAIStreamingService } from '../assemblyai/assemblyai-streaming.service';
import { ComplianceRulesService } from '../compliance/compliance-rules.service';
import { ViolationsService } from '../compliance/violations.service';
import { evaluateCompliance, DEFAULT_COMPLIANCE_RULES } from '../compliance/compliance.service';
import { AiAssistantService } from '../ai/ai-assistant.service';

type WebSocketClient = WebSocket & {
  userId?: string | null;
  userEmail?: string | null;
  orgId?: string | null;
  platformRole?: string | null;
  callId?: string | null;
  send: (data: string) => void;
  readyState: number;
  close: (code?: number, reason?: string) => void;
};

type CallComplianceState = {
  satisfiedRules: string[];
  repTranscript: string;
  customerTranscript: string;
  aiTranscript: string;
  orgId: string | null;
  userId: string | null;
  lastSuggestion: string | null;
  lastAssistantMessage: string | null;
  lastAssistantMessageAt: number;
};

const callComplianceState = new Map<string, CallComplianceState>();
/** Track which rule violations we've already saved per call to avoid duplicates */
const callViolationsSaved = new Map<string, Set<string>>();
/** Track which in-call compliance alerts we've already logged (callId:ruleId) to avoid duplicate rows */
const callAlertsLogged = new Map<string, Set<string>>();

const WS_RATE_LIMIT_WINDOW_MS = 1000;
const WS_RATE_LIMIT_MAX = 100;
const ASSISTANT_MESSAGE_INTERVAL_MS = 10000;
const clientMessageCounts = new WeakMap<WebSocket, { count: number; windowStart: number }>();

@WebSocketGateway({
  path: '/ws',
  cors: {
    origin: env.frontendUrl,
    credentials: true,
  },
  transports: ['websocket'],
})
export class WSGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private logger = new Logger(WSGateway.name);

  @WebSocketServer()
  server!: Server;

  private sessions = new Map<string, WebSocketClient>();
  private transcriptionSessions = new Set<string>();

  // WebRTC configuration for better audio compatibility
  private readonly webrtcConfig = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
    iceCandidatePoolSize: 10,
    bundlePolicy: 'max-bundle' as const,
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      codecPreferences: ['opus/48000', 'PCMU/8000'],
    },
  };

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly calls: CallsService,
    private readonly transcription: TranscriptionService,
    private readonly assemblyai: AssemblyAIStreamingService,
    private readonly complianceRules: ComplianceRulesService,
    private readonly violations: ViolationsService,
    private readonly aiAssistant: AiAssistantService,
  ) {}

  handleConnection(client: WebSocketClient, request?: IncomingMessage) {
    const url = new URL(request?.url ?? '', `http://${request?.headers?.host ?? 'localhost'}`);
    const token =
      url.searchParams.get('token') ??
      (request?.headers?.['sec-websocket-protocol'] as string)?.replace('Bearer ', '');
    const allowAnonymous = env.wsAllowAnonymous;

    if (!token && !allowAnonymous) {
      client.close(4001, 'Missing auth token');
      return;
    }

    if (token) {
      try {
        const decoded = this.jwtService.verify<{
          sub: string;
          email?: string;
          orgId?: string | null;
          platformRole?: string;
        }>(token, { secret: env.sessionSecret });
        client.userId = decoded.sub;
        client.userEmail = decoded.email;
        client.orgId = decoded.orgId ?? null;
        client.platformRole = decoded.platformRole ?? null;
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
    const callId = client.callId ?? null;
    client.callId = null;
    if (callId) {
      const othersInCall = Array.from(this.server.clients).filter(
        (c) => (c as unknown as WebSocketClient).callId === callId,
      );
      if (othersInCall.length === 0) {
        callComplianceState.delete(callId);
        callViolationsSaved.delete(callId);
        callAlertsLogged.delete(callId);
      }
    }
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

  /** Per-client message rate limit (e.g. 100/sec). Returns false if over limit. */
  private checkMessageRateLimit(client: WebSocketClient): boolean {
    const now = Date.now();
    let entry = clientMessageCounts.get(client as unknown as WebSocket);
    if (!entry) {
      clientMessageCounts.set(client as unknown as WebSocket, { count: 1, windowStart: now });
      return true;
    }
    if (now - entry.windowStart >= WS_RATE_LIMIT_WINDOW_MS) {
      entry.count = 1;
      entry.windowStart = now;
      return true;
    }
    entry.count++;
    return entry.count <= WS_RATE_LIMIT_MAX;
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

  private async evaluateAndBroadcastCompliance(callId: string): Promise<void> {
    const state = callComplianceState.get(callId);
    if (!state) return;

    let violatedRules: Array<{ id?: string; name: string; severity: string; matchedIn: string }> = [];
    try {
      const evalResult = await this.complianceRules.evaluateTranscript(
        state.orgId ?? null,
        state.repTranscript,
        state.customerTranscript,
        state.aiTranscript,
      );
      violatedRules = evalResult.violated.map((v) => ({
        id: v.id,
        name: v.name,
        severity: v.severity,
        matchedIn: v.matchedIn,
      }));
      const mergedSatisfied = new Set(state.satisfiedRules);
      for (const rule of evalResult.satisfied) {
        const name = rule.name.toLowerCase();
        const category = rule.category.toLowerCase();
        if (category.includes('disclosure') && (name.includes('record') || name.includes('recording'))) {
          mergedSatisfied.add('recording_disclosure');
          continue;
        }
        if (category.includes('disclosure') && (name.includes('intro') || name.includes('company'))) {
          mergedSatisfied.add('introduced_company');
          continue;
        }
        if (name.includes('purpose') || category.includes('purpose')) {
          mergedSatisfied.add('stated_purpose');
          continue;
        }
        if (category.includes('consent')) {
          mergedSatisfied.add('asked_consent');
        }
      }
      state.satisfiedRules = Array.from(mergedSatisfied);
      await this.logComplianceAlertsIfNeeded(callId, state.userId, violatedRules);
    } catch (err) {
      this.logger.warn(`Compliance evaluation failed: ${err instanceof Error ? err.message : String(err)}`);
    }

    this.broadcastToCall(callId, {
      type: 'compliance',
      satisfiedRules: state.satisfiedRules,
      score: Math.round((state.satisfiedRules.length / DEFAULT_COMPLIANCE_RULES.length) * 100),
      violatedRules,
    });

    const suggestion = this.aiAssistant.generateRealtimeSuggestion({
      repTranscript: state.repTranscript,
      customerTranscript: state.customerTranscript,
      aiTranscript: state.aiTranscript,
    });
    if (suggestion && suggestion !== state.lastSuggestion) {
      state.lastSuggestion = suggestion;
      const combinedTranscript = [state.repTranscript, state.customerTranscript, state.aiTranscript]
        .filter(Boolean)
        .join(' ')
        .trim();
      this.broadcastToCall(callId, { type: 'assistant-suggestion', text: suggestion });
      await this.persistAssistantLog(callId, combinedTranscript, suggestion);
    }

    const now = Date.now();
    if (now - state.lastAssistantMessageAt < ASSISTANT_MESSAGE_INTERVAL_MS) {
      return;
    }
    const assistantMessage = this.aiAssistant.generateRealtimeAssistantMessage({
      repTranscript: state.repTranscript,
      customerTranscript: state.customerTranscript,
      aiTranscript: state.aiTranscript,
      violatedRules,
    });
    if (assistantMessage && assistantMessage !== state.lastAssistantMessage) {
      state.lastAssistantMessage = assistantMessage;
      state.lastAssistantMessageAt = now;
      this.broadcastToCall(callId, {
        type: 'assistant-message',
        text: assistantMessage,
        timestamp: Math.floor(now / 1000),
      });
    }
  }

  @SubscribeMessage('message')
  handleMessage(client: WebSocketClient, payload: unknown) {
    if (!this.checkMessageRateLimit(client)) return;
    const from = client.userEmail ?? 'anonymous';
    const msg = { type: 'message' as const, from, payload };
    const callId =
      (payload as { callId?: string; data?: { callId?: string } })?.callId ??
      (payload as { data?: { callId?: string } })?.data?.callId;
    if (callId) {
      this.broadcastToCall(callId, msg);
    } else {
      client.send(JSON.stringify(msg));
    }
    return msg;
  }

  @SubscribeMessage('join-call')
  async handleJoinCall(client: WebSocketClient, payload: unknown) {
    const data = (payload as { data?: { callId?: string } })?.data ?? payload;
    const callId = (data as { callId?: string })?.callId ?? (payload as { callId?: string })?.callId;
    if (!callId) return;
    client.callId = callId;
    let orgId: string | null = client.orgId ?? null;
    if (orgId == null && client.userId) {
      const profile = await this.prisma.profile.findUnique({
        where: { id: client.userId },
        select: { organizationId: true },
      });
      orgId = profile?.organizationId ?? null;
    }
    if (!callComplianceState.has(callId)) {
      callComplianceState.set(callId, {
        satisfiedRules: [],
        repTranscript: '',
        customerTranscript: '',
        aiTranscript: '',
        orgId,
        userId: client.userId ?? null,
        lastSuggestion: null,
        lastAssistantMessage: null,
        lastAssistantMessageAt: Date.now(),
      });
    }
    const state = callComplianceState.get(callId)!;
    if (state.orgId == null) state.orgId = orgId;
    if (state.userId == null) state.userId = client.userId ?? null;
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
      const onTranscript = (chunk: { speaker: 'rep' | 'customer'; text: string; timestamp: number; isFinal?: boolean }) => {
        const s = callComplianceState.get(callId);
        if (s) {
          if (chunk.speaker === 'rep') {
            s.repTranscript = (s.repTranscript + ' ' + chunk.text).trim();
          } else {
            s.customerTranscript = (s.customerTranscript + ' ' + chunk.text).trim();
          }
        }
        this.broadcastToCall(callId, { type: 'transcript', ...chunk });
        if (chunk.isFinal !== false) {
          void this.evaluateAndBroadcastCompliance(callId);
        }
      };
      const onCompliance = async ({ satisfiedRules, score }: { satisfiedRules: string[]; score: number }) => {
          const s = callComplianceState.get(callId) ?? {
            satisfiedRules: [],
            repTranscript: '',
            customerTranscript: '',
            aiTranscript: '',
            orgId: null,
            userId: null,
            lastSuggestion: null,
            lastAssistantMessage: null,
            lastAssistantMessageAt: Date.now(),
          };
          s.satisfiedRules = satisfiedRules;
          callComplianceState.set(callId, s);
          await this.evaluateAndBroadcastCompliance(callId);
      };
      await this.transcription.startTranscription(callId, 'rep', onTranscript, onCompliance);
      await this.transcription.startTranscription(callId, 'customer', onTranscript, onCompliance);
    }

    if (
      this.assemblyai.isConfigured() &&
      !this.assemblyaiSessions.has(callId)
    ) {
      this.assemblyaiSessions.add(callId);
      await this.assemblyai.startSession(callId, async (turn) => {
        this.broadcastToCall(callId, {
          type: 'assistant-transcript',
          transcript: turn.transcript,
          isFinal: turn.isFinal,
          endOfTurn: turn.endOfTurn,
        });
      });
    }
  }

  /** Persist AssemblyAI RAG assistant transcript + suggestion to DB. */
  private async persistAssistantLog(callId: string, transcript: string, suggestion: string): Promise<void> {
    try {
      const prisma = this.prisma as unknown as {
        callAssistantLog: { create: (arg: { data: { callId: string; transcript: string; suggestion: string } }) => Promise<unknown> };
      };
      await prisma.callAssistantLog.create({
        data: { callId, transcript, suggestion },
      });
    } catch (err) {
      this.logger.warn(`Failed to persist assistant log: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private assemblyaiSessions = new Set<string>();

  @SubscribeMessage('leave-call')
  handleLeaveCall(client: WebSocketClient) {
    client.callId = null;
  }

  @SubscribeMessage('end-call')
  async handleEndCall(client: WebSocketClient, payload: unknown) {
    const data = (payload as { data?: { callId?: string } })?.data ?? payload;
    const callId = (data as { callId?: string })?.callId ?? (payload as { callId?: string })?.callId;
    if (!callId) return;
    this.transcriptionSessions.delete(callId);
    await this.transcription.stopTranscription(callId);
    this.assemblyaiSessions.delete(callId);
    await this.assemblyai.stopSession(callId);
    callComplianceState.delete(callId);
    callViolationsSaved.delete(callId);
    callAlertsLogged.delete(callId);
    client.callId = null;
  }

  /** Persist in-call compliance alerts to compliance_alerts for history; skip if already logged for this call+rule. */
  private async logComplianceAlertsIfNeeded(
    callId: string,
    userId: string | null,
    violatedRules: Array<{ id?: string; name: string; severity: string }>,
  ): Promise<void> {
    if (!userId || violatedRules.length === 0) return;
    let logged = callAlertsLogged.get(callId);
    if (!logged) {
      logged = new Set<string>();
      callAlertsLogged.set(callId, logged);
    }
    for (const v of violatedRules) {
      const key = v.id ?? v.name;
      if (logged.has(key)) continue;
      logged.add(key);
      try {
        await (this.prisma as unknown as { complianceAlert: { create: (arg: { data: { callId: string; userId: string; ruleId: string | null; ruleName: string; severity: string } }) => Promise<unknown> } }).complianceAlert.create({
          data: {
            callId,
            userId,
            ruleId: v.id ?? null,
            ruleName: v.name,
            severity: v.severity,
          },
        });
      } catch (err) {
        this.logger.warn(`Failed to log compliance alert: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  @SubscribeMessage('assistant-response')
  async handleAssistantResponse(
    client: WebSocketClient,
    payload: unknown,
  ) {
    if (!this.checkMessageRateLimit(client)) return;
    const data = (payload as { data?: { callId?: string; text?: string } })?.data ?? payload;
    const parsed = data as { callId?: string; text?: string };
    const callId = parsed.callId;
    const text = parsed.text?.trim();
    if (!callId || !text) return;

    const state = callComplianceState.get(callId) ?? {
      satisfiedRules: [],
      repTranscript: '',
      customerTranscript: '',
      aiTranscript: '',
      orgId: client.orgId ?? null,
      userId: client.userId ?? null,
      lastSuggestion: null,
      lastAssistantMessage: null,
      lastAssistantMessageAt: Date.now(),
    };
    state.aiTranscript = `${state.aiTranscript} ${text}`.trim();
    callComplianceState.set(callId, state);

    this.broadcastToCall(callId, {
      type: 'transcript',
      speaker: 'ai',
      text,
      timestamp: Math.floor(Date.now() / 1000),
      isFinal: true,
    });
    await this.evaluateAndBroadcastCompliance(callId);
  }

  @SubscribeMessage('audio')
  handleAudio(client: WebSocketClient, payload: unknown) {
    if (!this.checkMessageRateLimit(client)) return;
    const raw = (payload ?? {}) as {
      callId?: string;
      data?: string | { callId?: string; data?: string; speaker?: 'rep' | 'customer'; metadata?: { speaker?: string } };
    };
    const inner = typeof raw.data === 'object' && raw.data !== null ? raw.data : null;
    const callId = inner?.callId ?? raw.callId;
    const base64 = inner?.data ?? (typeof raw.data === 'string' ? raw.data : undefined);
    const speaker = (inner?.speaker ?? (inner as { metadata?: { speaker?: string } })?.metadata?.speaker) === 'customer' ? 'customer' : 'rep';
    if (!callId || !base64 || typeof base64 !== 'string') return;
    try {
      const buf = Buffer.from(base64, 'base64');
      this.transcription.sendAudio(callId, speaker, buf);
      // AI assistant context uses both human speakers; AI voice is appended as text separately.
      this.assemblyai.sendAudio(callId, buf);
    } catch (err) {
      this.logger.debug(`handleAudio malformed or failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Simulate transcript chunk (demo mode when server-side STT is not configured).
   * Runs compliance evaluation and broadcasts to call subscribers.
   * Uses hardcoded rules for satisfied checks + DB rules for Prohibited Language violations.
   */
  @SubscribeMessage('simulate-transcript')
  async handleSimulateTranscript(
    client: WebSocketClient,
    payload: unknown,
  ) {
    if (!this.checkMessageRateLimit(client)) return;
    const data = (payload as { data?: { callId?: string; speaker?: string; text?: string } })?.data ?? payload;
    const parsed = data as { callId?: string; speaker?: string; text?: string };
    const callId = parsed?.callId;
    const speaker = (parsed?.speaker === 'customer' ? 'customer' : 'rep') as 'rep' | 'customer';
    const text = parsed?.text;
    if (!callId || !text?.trim()) return;

    const chunk = { speaker, text: text.trim(), timestamp: Math.floor(Date.now() / 1000), isFinal: true };
    this.broadcastToCall(callId, { type: 'transcript', ...chunk });

    const state = callComplianceState.get(callId) ?? {
      satisfiedRules: [],
      repTranscript: '',
      customerTranscript: '',
      aiTranscript: '',
      orgId: null,
      userId: null,
      lastSuggestion: null,
      lastAssistantMessage: null,
      lastAssistantMessageAt: Date.now(),
    };
    if (state.userId == null) state.userId = client.userId ?? null;
    if (speaker === 'rep') {
      state.repTranscript = (state.repTranscript + ' ' + text.trim()).trim();
    } else {
      state.customerTranscript = (state.customerTranscript + ' ' + text.trim()).trim();
    }
    callComplianceState.set(callId, state);

    const { satisfiedRules: hardcodedSatisfied } = evaluateCompliance(
      text,
      state.satisfiedRules,
      DEFAULT_COMPLIANCE_RULES,
    );

    try {
      // Resolve orgId: use from token, or fallback to user's profile (dialer may have stale/missing token orgId)
      let orgId = client.orgId ?? null;
      if (orgId == null && client.userId) {
        const profile = await this.prisma.profile.findUnique({
          where: { id: client.userId },
          select: { organizationId: true },
        });
        orgId = profile?.organizationId ?? null;
      }
      state.orgId = orgId;
    } catch (err) {
      this.logger.warn(`Organization resolution failed: ${err instanceof Error ? err.message : String(err)}`);
    }

    state.satisfiedRules = [...hardcodedSatisfied];
    await this.evaluateAndBroadcastCompliance(callId);
  }
}
