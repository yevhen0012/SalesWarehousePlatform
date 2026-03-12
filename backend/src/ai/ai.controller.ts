import { Body, Controller, Get, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { JWTPayload } from '../common/types';
import { CallsService } from '../calls/calls.service';
import { AiAssistantService } from './ai-assistant.service';

@Controller('ai')
export class AiController {
  constructor(
    private readonly aiAssistant: AiAssistantService,
    private readonly calls: CallsService,
  ) {}

  @Post('assistant/respond')
  @UseGuards(JwtAuthGuard)
  async respond(
    @CurrentUser() user: JWTPayload,
    @Body()
    body: {
      query?: string;
      callId?: string;
      transcripts?: Array<{ speaker: string; text: string; timestamp?: number }>;
    },
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    return {
      text: this.aiAssistant.generateAssistantReply({
        query: body.query ?? '',
        transcripts: body.transcripts ?? [],
      }),
    };
  }

  @Get('dashboard-insights')
  @UseGuards(JwtAuthGuard)
  async dashboardInsights(@CurrentUser() user: JWTPayload) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const recentCalls = await this.calls.listByUser(user.sub, 20, 0);
    const todayStats = await this.calls.getTodayStats(user.sub, {
      orgId: user.orgId ?? null,
      platformRole: user.platformRole ?? 'rep',
    });
    return this.aiAssistant.buildDashboardInsights(recentCalls, todayStats);
  }
}
