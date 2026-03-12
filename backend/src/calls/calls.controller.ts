import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Query,
  Patch,
  UseGuards,
  HttpCode,
  HttpStatus,
  Logger,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Readable } from 'stream';
import { Res } from '@nestjs/common';
import { Response } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { WebhookSecretGuard } from '../common/guards/webhook-secret.guard';
import { RingCentralWebhookGuard } from '../common/guards/ringcentral-webhook.guard';
import { CurrentUser } from '../common/decorators/user.decorator';
import { JWTPayload } from '../common/types';
import { RingCentralService } from '../config/ringcentral.service';
import { ComplianceRulesService } from '../compliance/compliance-rules.service';
import { ViolationsService } from '../compliance/violations.service';
import { CallsService } from './calls.service';
import { RingOutDto } from './dto/ring-out.dto';

/**
 * Call event webhooks and REST endpoints.
 * - POST /calls/webhook/ringcentral: RingCentral telephony subscription (all calls, any platform).
 * - POST /calls/webhook/ringcentral/ringout: RingCentral RingOut subscription (status: Completed, Failed, etc.).
 * - POST /calls/webhook: Legacy/test payload with event + userId.
 * Calls created via webhook are tracked for recording, transcript save, and compliance;
 * live transcription runs when the user has the dialer open and joins the call.
 */
@Controller('calls')
export class CallsController {
  private readonly logger = new Logger(CallsController.name);

  constructor(
    private readonly calls: CallsService,
    private readonly ringCentral: RingCentralService,
    private readonly complianceRules: ComplianceRulesService,
    private readonly violations: ViolationsService,
  ) {}

  /**
   * POST /calls/webhook/ringcentral
   * RingCentral telephony session webhook. Called for every call (any platform: RingOut, RC app, mobile).
   * - Validation: if body.validationToken present, return it (subscription creation).
   * - Event: body.ownerId (extension id) → userId; body.body.telephonySessionId, body.body.parties[].status.code.
   *   On Setup/Proceeding: create call record. On Disconnected: update call (completed, duration).
   * So calls are always tracked and can be transcribed/analysed regardless of how they were placed.
   */
  @Post('webhook/ringcentral')
  @SkipThrottle()
  @UseGuards(RingCentralWebhookGuard)
  async webhookRingCentral(@Body() body: Record<string, unknown>) {
    const validationToken = body.validationToken as string | undefined;
    if (validationToken) {
      this.logger.log('RC Webhook validation request');
      return { validationToken };
    }

    const ownerId = body.ownerId as string | undefined;
    const rcBody = body.body as Record<string, unknown> | undefined;
    const telephonySessionId = (rcBody?.telephonySessionId ?? rcBody?.sessionId) as string | undefined;
    const parties = (rcBody?.parties ?? []) as Array<{ status?: { code?: string } }>;
    const eventTime = rcBody?.eventTime as string | undefined;
    const statusCodes = parties.map((p) => p.status?.code).filter(Boolean) as string[];
    this.logger.log(`RC Webhook event ownerId=${ownerId} sessionId=${telephonySessionId} statusCodes=${statusCodes.join(',')}`);

    if (!ownerId) {
      this.logger.warn('RC Webhook missing ownerId');
      return { ok: false, message: 'Missing ownerId' };
    }

    const userId = await this.ringCentral.findUserIdByExtensionId(String(ownerId));
    if (!userId) {
      this.logger.warn('RC Webhook unknown extension ownerId');
      return { ok: false, message: 'Unknown extension' };
    }

    const isDisconnected = statusCodes.some((c) => c === 'Disconnected' || c === 'Gone');
    const isSetupOrProceeding = statusCodes.some((c) => c === 'Setup' || c === 'Proceeding' || c === 'Answered');

    const rcCallId = telephonySessionId ? String(telephonySessionId) : null;

    if (isDisconnected && rcCallId) {
      const existing = await this.calls.findByRingCentralId(rcCallId);
      const duration = existing?.startedAt && eventTime
        ? Math.round((new Date(eventTime).getTime() - new Date(existing.startedAt).getTime()) / 1000)
        : undefined;
      this.logger.log(`RC Webhook call ended rcCallId=${rcCallId} duration=${duration}`);
      await this.calls.updateByRingCentralId(rcCallId, {
        status: existing?.status === 'disconnected' ? 'disconnected' : 'completed',
        endedAt: new Date(),
        duration: duration ?? undefined,
      });
      return { ok: true };
    }

    if ((isSetupOrProceeding || statusCodes.length > 0) && rcCallId) {
      const existing = await this.calls.findByRingCentralId(rcCallId);
      if (!existing) {
        this.logger.log(`RC Webhook call started rcCallId=${rcCallId}`);
        await this.calls.create({
          userId,
          organizationId: null,
          ringcentralCallId: rcCallId,
        });
      } else {
        this.logger.log(`RC Webhook existing session rcCallId=${rcCallId}`);
      }
      return { ok: true };
    }

    return { ok: true };
  }

  /**
   * POST /calls/webhook/ringcentral/ringout
   * RingCentral RingOut subscription webhook. Receives status updates: Started, Completed, Failed.
   * Payload shape: { validationToken? } for subscription validation; else { body: { id?, callId?, status, from?, to?, duration?, startTime?, endTime? } }.
   * Updates call record by ringcentralCallId (RingOut id) when status is Completed or Failed.
   * Optional: verify X-RingCentral-Signature header for production.
   */
  @Post('webhook/ringcentral/ringout')
  @SkipThrottle()
  @UseGuards(RingCentralWebhookGuard)
  async webhookRingOut(@Body() body: Record<string, unknown>) {
    const validationToken = body.validationToken as string | undefined;
    if (validationToken) {
      this.logger.log('RC RingOut Webhook validation request');
      return { validationToken };
    }

    const payload = (body.body ?? body) as Record<string, unknown>;
    const status = (payload.status ?? payload.callStatus) as string | undefined;
    const ringoutId = (payload.id ?? payload.callId) as string | undefined;
    const duration = payload.duration != null ? Number(payload.duration) : undefined;
    const endTime = payload.endTime as string | undefined;
    const startTime = payload.startTime as string | undefined;
    this.logger.log(`RC RingOut Webhook ringoutId=${ringoutId} status=${status}`);

    if (!ringoutId) {
      this.logger.warn('RC RingOut Webhook missing id/callId');
      return { ok: true };
    }

    const isEnded =
      status === 'Completed' ||
      status === 'Success' ||
      status === 'Failed' ||
      status === 'Error' ||
      status === 'Busy' ||
      status === 'NoAnswer';
    if (!isEnded) {
      this.logger.log(`RC RingOut Webhook ignoring status=${status}`);
      return { ok: true };
    }

    const existing = await this.calls.findByRingCentralId(String(ringoutId));
    if (!existing) {
      this.logger.warn(`RC RingOut Webhook no call for ringoutId=${ringoutId}`);
      return { ok: true };
    }

    const endedAt = endTime ? new Date(endTime) : new Date();
    const durationSeconds =
      duration != null && !Number.isNaN(duration)
        ? Math.round(Number(duration))
        : existing.startedAt
          ? Math.round((endedAt.getTime() - new Date(existing.startedAt).getTime()) / 1000)
          : undefined;
    this.logger.log(`RC RingOut Webhook updating call ringoutId=${ringoutId} durationSeconds=${durationSeconds}`);
    await this.calls.updateByRingCentralId(String(ringoutId), {
      status: existing.status === 'disconnected' ? 'disconnected' : 'completed',
      endedAt,
      duration: durationSeconds ?? undefined,
    });
    return { ok: true };
  }

  /**
   * POST /calls/webhook
   * Legacy/test: call events with explicit event + userId.
   * Body: { event: 'call.started' | 'call.ended', callId?, userId?, organizationId?, duration? }
   */
  @Post('webhook')
  @SkipThrottle()
  @UseGuards(WebhookSecretGuard)
  async webhook(@Body() body: Record<string, unknown>) {
    const event = body.event as string;
    const callId = body.callId ?? body.ringcentral_call_id;
    const userId = body.userId as string | undefined;
    const organizationId = body.organizationId as string | undefined;

    if (event === 'call.started' && userId) {
      return this.calls.create({
        userId,
        organizationId: organizationId ?? null,
        ringcentralCallId: callId ? String(callId) : null,
      });
    }

    if (event === 'call.ended' && callId) {
      const duration = body.duration as number | undefined;
      const existing = await this.calls.findByRingCentralId(String(callId));
      await this.calls.updateByRingCentralId(String(callId), {
        status: existing?.status === 'disconnected' ? 'disconnected' : 'completed',
        endedAt: new Date(),
        duration,
      });
      return { ok: true };
    }

    return { ok: false, message: 'Unhandled event' };
  }

  /**
   * POST /calls/ring-out
   * Authenticated: place a real RingCentral outbound call (RingOut), create a call record, and return it.
   * Body: { to: string, from?: string }. "to" is the number to dial; "from" is optional (uses extension default).
   */
  @Post('ring-out')
  @UseGuards(JwtAuthGuard)
  async ringOut(@CurrentUser() user: JWTPayload, @Body() body: RingOutDto) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const to = body.to?.trim();
    if (!to) throw new BadRequestException('Phone number (to) is required');
    const organizationId = await this.calls.resolveEffectiveOrgId(user.sub, user.orgId ?? null);
    if (!organizationId && user.platformRole !== 'super_admin') {
      throw new ForbiddenException('You must belong to an organization to use the dialer');
    }
    const hasReachedDailyCallLimit = await this.calls.hasReachedDailyCallLimit(user.sub, {
      orgId: organizationId,
      platformRole: user.platformRole ?? 'rep',
    });
    if (hasReachedDailyCallLimit) {
      throw new ForbiddenException('Daily calls limit reached');
    }
    this.logger.log(`RingOut request userId=${user.sub} to=${to}`);
    const ringOut = await this.ringCentral.makeRingOut(user.sub, to, body.from?.trim());
    const call = await this.calls.create({
      userId: user.sub,
      organizationId,
      ringcentralCallId: ringOut.id || null,
    });
    this.logger.log(`RingOut call created callId=${call.id} ringcentralCallId=${ringOut.id}`);
    return { id: call.id, ringcentralCallId: ringOut.id, status: ringOut.status };
  }

  /**
   * GET /calls/ring-out/status/:ringoutId
   * Authenticated: get RingOut call status from RingCentral (InProgress, Success, Error, Busy, NoAnswer).
   */
  @Get('ring-out/status/:ringoutId')
  @UseGuards(JwtAuthGuard)
  async ringOutStatus(@CurrentUser() user: JWTPayload, @Param('ringoutId') ringoutId: string) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    if (!ringoutId?.trim()) {
      throw new BadRequestException('RingOut ID is required');
    }
    const status = await this.ringCentral.getRingOutStatus(user.sub, ringoutId);
    if (!status) {
      this.logger.warn(`RingOut status not found ringoutId=${ringoutId}`);
      throw new BadRequestException('RingOut call not found or access denied. The call may have expired or been cancelled.');
    }
    return status;
  }

  /**
   * POST /calls/start
   * Authenticated: create a new call record when rep starts a call from the dialer.
   */
  @Post('start')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard)
  async start(@CurrentUser() user: JWTPayload, @Body() body: { ringcentralCallId?: string }) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const organizationId = await this.calls.resolveEffectiveOrgId(user.sub, user.orgId ?? null);
    if (!organizationId && user.platformRole !== 'super_admin') {
      throw new ForbiddenException('You must belong to an organization to use the dialer');
    }
    const hasReachedDailyCallLimit = await this.calls.hasReachedDailyCallLimit(user.sub, {
      orgId: organizationId,
      platformRole: user.platformRole ?? 'rep',
    });
    if (hasReachedDailyCallLimit) {
      throw new ForbiddenException('Daily calls limit reached');
    }
    return this.calls.create({
      userId: user.sub,
      organizationId,
      ringcentralCallId: body.ringcentralCallId ?? null,
    });
  }

  /**
   * POST /calls/:id/end
   * End a call, optionally set duration + compliance score, save transcript.
   * Violations are saved only when the user clicks Save Call (PATCH).
   */
  @Post(':id/end')
  @UseGuards(JwtAuthGuard)
  async end(
    @CurrentUser() user: JWTPayload,
    @Param('id') id: string,
    @Body()
    body: {
      duration?: number;
      complianceScore?: number;
      transcripts?: Array<{ speaker: string; text: string; timestamp: number }>;
    },
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const call = await this.calls.findById(id);
    if (!call) throw new NotFoundException('Call not found');
    const canAccess =
      call.userId === user.sub ||
      user.platformRole === 'super_admin' ||
      (user.platformRole === 'admin' && user.orgId && call.organizationId === user.orgId);
    if (!canAccess) throw new ForbiddenException('Call not found');
    if (body.transcripts && body.transcripts.length > 0) {
      await this.calls.replaceTranscripts(id, body.transcripts);
    }
    return this.calls.update(id, {
      status: call.status === 'disconnected' ? 'disconnected' : 'completed',
      endedAt: new Date(),
      duration: body.duration ?? undefined,
      complianceScore: body.complianceScore ?? undefined,
    });
  }

  @Post(':id/disconnect')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async disconnect(
    @CurrentUser() user: JWTPayload,
    @Param('id') id: string,
    @Body()
    body: {
      duration?: number;
      transcripts?: Array<{ speaker: string; text: string; timestamp: number }>;
    },
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const call = await this.calls.findById(id);
    if (!call) throw new NotFoundException('Call not found');
    const canAccess =
      call.userId === user.sub ||
      user.platformRole === 'super_admin' ||
      (user.platformRole === 'admin' && user.orgId && call.organizationId === user.orgId);
    if (!canAccess) throw new ForbiddenException('Call not found');
    if (call.status === 'completed' || call.status === 'disconnected') {
      return call;
    }
    if (body.transcripts && body.transcripts.length > 0) {
      await this.calls.replaceTranscripts(id, body.transcripts);
    }
    return this.calls.update(id, {
      status: 'disconnected',
      endedAt: new Date(),
      duration: body.duration ?? undefined,
    });
  }

  /**
   * PATCH /calls/:id
   * Update call disposition (outcome, notes). Used when rep saves the call after ending.
   * Optionally saves violations for the call (creates if not already present).
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async update(
    @CurrentUser() user: JWTPayload,
    @Param('id') id: string,
    @Body()
    body: {
      callOutcome?: string | null;
      callNotes?: string | null;
      violations?: Array<{ ruleId: string; violationType?: string }>;
      violationsSource?: 'voice' | 'simulation';
    },
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const call = await this.calls.findById(id);
    if (!call) throw new NotFoundException('Call not found');
    const canAccess =
      call.userId === user.sub ||
      user.platformRole === 'super_admin' ||
      (user.platformRole === 'admin' && user.orgId && call.organizationId === user.orgId);
    if (!canAccess) throw new ForbiddenException('Call not found');
    const violationsSource = body.violationsSource ?? 'simulation';
    if (Array.isArray(body.violations) && body.violations.length > 0) {
      for (const v of body.violations) {
        if (v.ruleId) {
          await this.violations.createForCallIfNotExists({
            callId: id,
            ruleId: v.ruleId,
            userId: user.sub,
            violationType: v.violationType ?? v.ruleId,
            source: violationsSource,
          });
        }
      }
    }
    return this.calls.update(id, {
      callOutcome: body.callOutcome ?? undefined,
      callNotes: body.callNotes ?? undefined,
    });
  }

  /**
   * GET /calls
   * List calls: rep = own only; admin = managed org's users; super_admin = all. Supports ?page=1&limit=50.
   */
  @Get()
  @UseGuards(JwtAuthGuard)
  async list(
    @CurrentUser() user: JWTPayload,
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const page = Math.max(1, parseInt(pageStr ?? '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(limitStr ?? '50', 10) || 50));
    const skip = (page - 1) * limit;
    const role = user.platformRole ?? 'rep';
    const effectiveOrgId = await this.calls.resolveEffectiveOrgId(user.sub, user.orgId ?? null);
    if (role === 'super_admin') {
      const [calls, total] = await Promise.all([
        this.calls.listAll(limit, skip),
        this.calls.countAll(),
      ]);
      const data = await this.calls.attachUserProfiles(calls);
      return { data, total, page, limit };
    }
    if (role === 'admin' && effectiveOrgId) {
      const [calls, total] = await Promise.all([
        this.calls.listByOrg(effectiveOrgId, limit, skip),
        this.calls.countByOrg(effectiveOrgId),
      ]);
      const data = await this.calls.attachUserProfiles(calls);
      return { data, total, page, limit };
    }
    const [calls, total] = await Promise.all([
      this.calls.listByUser(user.sub, limit, skip),
      this.calls.countByUser(user.sub),
    ]);
    return { data: calls, total, page, limit };
  }

  /**
   * GET /calls/stats/today
   * Today's goals for the current user: calls, connects, qualified, booked (completed today).
   */
  @Get('stats/today')
  @UseGuards(JwtAuthGuard)
  async getTodayStats(@CurrentUser() user: JWTPayload) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    return this.calls.getTodayStats(user.sub, {
      orgId: user.orgId ?? null,
      platformRole: user.platformRole ?? 'rep',
    });
  }

  /**
   * GET /calls/:id/recording
   * Fetch and stream RingCentral call recording for this call (requires ringcentralCallId).
   */
  @Get(':id/recording')
  @UseGuards(JwtAuthGuard)
  async getRecording(
    @CurrentUser() user: JWTPayload,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const call = await this.calls.findById(id);
    if (!call) throw new NotFoundException('Call not found');
    const canAccess =
      call.userId === user.sub ||
      user.platformRole === 'super_admin' ||
      (user.platformRole === 'admin' && user.orgId && call.organizationId === user.orgId);
    if (!canAccess) throw new ForbiddenException('Call not found');
    if (!call.ringcentralCallId) {
      res.status(400).json({ error: 'No RingCentral call linked' });
      return;
    }
    const recording = await this.ringCentral.getCallRecordingContentUrl(user.sub, call.ringcentralCallId);
    if (!recording) {
      res.status(404).json({ error: 'Recording not found or not yet available' });
      return;
    }
    const token = await this.ringCentral.getValidAccessToken(user.sub);
    if (!token) {
      res.status(503).json({ error: 'RingCentral session expired' });
      return;
    }
    const rcRes = await fetch(recording.contentUri, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!rcRes.ok) {
      res.status(502).json({ error: 'Failed to fetch recording from RingCentral' });
      return;
    }
    const contentType = recording.contentType || rcRes.headers.get('content-type') || 'audio/mpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `inline; filename="call-${id}.mp3"`);
    if (rcRes.body) {
      Readable.fromWeb(rcRes.body).pipe(res);
    } else {
      res.status(502).json({ error: 'No recording stream' });
    }
  }

  /**
   * GET /calls/:id
   * Get single call with transcripts, violations, and compliance evaluation.
   */
  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async get(@CurrentUser() user: JWTPayload, @Param('id') id: string) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const call = await this.calls.findById(id);
    if (!call) throw new NotFoundException('Call not found');
    const canAccess =
      call.userId === user.sub ||
      user.platformRole === 'super_admin' ||
      (user.platformRole === 'admin' && user.orgId && call.organizationId === user.orgId);
    if (!canAccess) throw new ForbiddenException('Call not found');
    // Run compliance evaluation on saved transcripts for ended call view
    const repTranscript = (call.transcripts ?? [])
      .filter((t) => t.speaker === 'rep')
      .map((t) => t.text)
      .join(' ');
    const customerTranscript = (call.transcripts ?? [])
      .filter((t) => t.speaker === 'customer')
      .map((t) => t.text)
      .join(' ');
    const aiTranscript = (call.transcripts ?? [])
      .filter((t) => t.speaker === 'ai')
      .map((t) => t.text)
      .join(' ');
    const orgId = user.platformRole === 'super_admin' ? null : user.orgId ?? null;
    const compliance = await this.complianceRules.evaluateTranscript(
      orgId,
      repTranscript,
      customerTranscript,
      aiTranscript,
    );
    return {
      ...call,
      compliance: {
        satisfied: compliance.satisfied,
        violated: compliance.violated,
        score: compliance.score,
      },
    };
  }
}
