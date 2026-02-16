import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Query,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/user.decorator';
import { JWTPayload } from '../common/types';
import { CallsService } from './calls.service';

/**
 * Call event webhooks and REST endpoints.
 * RingCentral can POST to /calls/webhook when call starts/ends.
 */
@Controller('calls')
export class CallsController {
  constructor(private readonly calls: CallsService) {}

  /**
   * POST /calls/webhook
   * Receives call events from RingCentral (or test harness).
   * Body: { event: 'call.started' | 'call.ended', callId?, userId?, organizationId?, duration? }
   */
  @Post('webhook')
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
      await this.calls.updateByRingCentralId(String(callId), {
        status: 'completed',
        endedAt: new Date(),
        duration,
      });
      return { ok: true };
    }

    return { ok: false, message: 'Unhandled event' };
  }

  /**
   * POST /calls/start
   * Authenticated: create a new call record when rep starts a call from the dialer.
   */
  @Post('start')
  @UseGuards(JwtAuthGuard)
  async start(@CurrentUser() user: JWTPayload, @Body() body: { ringcentralCallId?: string }) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    return this.calls.create({
      userId: user.sub,
      organizationId: user.orgId ?? null,
      ringcentralCallId: body.ringcentralCallId ?? null,
    });
  }

  /**
   * POST /calls/:id/end
   * End a call, optionally set duration + compliance score, and save transcript.
   */
  @Post(':id/end')
  @UseGuards(JwtAuthGuard)
  async end(
    @CurrentUser() user: JWTPayload,
    @Param('id') id: string,
    @Body()
  body: { duration?: number; complianceScore?: number; transcripts?: Array<{ speaker: string; text: string; timestamp: number }> },
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    if (body.transcripts?.length) {
      await this.calls.saveTranscripts(id, body.transcripts);
    }
    return this.calls.update(id, {
      status: 'completed',
      endedAt: new Date(),
      duration: body.duration ?? undefined,
      complianceScore: body.complianceScore ?? undefined,
    });
  }

  /**
   * GET /calls
   * List calls for current user (or org if admin).
   */
  @Get()
  @UseGuards(JwtAuthGuard)
  async list(@CurrentUser() user: JWTPayload, @Query('limit') limit?: string) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    return this.calls.listByUser(user.sub, limit ? parseInt(limit, 10) : 50);
  }

  /**
   * GET /calls/:id
   * Get single call with transcripts.
   */
  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async get(@CurrentUser() user: JWTPayload, @Param('id') id: string) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    return this.calls.findById(id);
  }
}
