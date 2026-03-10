import {
  Controller,
  Get,
  Delete,
  Query,
  Res,
  UseGuards,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Response } from 'express';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from '../auth/auth.service';
import { RingCentralService } from '../config/ringcentral.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/user.decorator';
import { JWTPayload } from '../common/types';
import { env } from '../config/env';
import { Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * RingCentral integration endpoints.
 * Matches architecture: Frontend → Backend → RingCentral OAuth.
 */
@Controller('integrations/ringcentral')
export class IntegrationsController {
  private readonly logger = new Logger(IntegrationsController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly jwtService: JwtService,
    private readonly ringCentral: RingCentralService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * GET /integrations/ringcentral/auth?state=JWT
   * Server-side redirect flow: Frontend redirects user here (with state from init URL),
   * backend verifies state and redirects to RingCentral OAuth.
   */
  @Get('auth')
  async authRedirect(
    @Query('state') state: string,
    @Res() res: Response,
  ) {
    if (!state) {
      return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_missing_state`);
    }
    let userId: string;
    try {
      const decoded = this.jwtService.verify<{ userId?: string; purpose?: string }>(state, {
        secret: env.sessionSecret,
      });
      if (!decoded?.userId || decoded?.purpose !== 'rc_init') {
        return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_invalid_state`);
      }
      userId = decoded.userId;
    } catch {
      return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_invalid_state`);
    }
    if (!this.ringCentral.isConfigured()) {
      return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_not_configured`);
    }
    const { authUrl } = this.authService.getRingCentralAuthUrl(userId);
    return res.redirect(authUrl);
  }

  /**
   * GET /integrations/ringcentral/init
   * Returns init URL for redirect flow. Requires JWT auth.
   * Frontend: fetch this (with Bearer token), then window.location.href = url
   */
  @Get('init')
  @UseGuards(JwtAuthGuard)
  async init(@CurrentUser() user: JWTPayload) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    this.logger.log(`RC Init requested userId=${user.sub}`);
    if (!this.ringCentral.isConfigured()) {
      const missing = this.ringCentral.getMissingEnv();
      throw new ServiceUnavailableException(
        missing.length ? `RingCentral not configured. Missing: ${missing.join(', ')}` : 'RingCentral OAuth is not configured.',
      );
    }
    const { url } = this.authService.getRingCentralInitUrl(user.sub);
    this.logger.log('RC Init redirect URL generated');
    return { url };
  }

  /**
   * GET /integrations/ringcentral/sip-provision
   * Returns { sipInfo, deviceId } for Web Phone SDK (custom widget). Requires RC connected.
   */
  @Get('sip-provision')
  @UseGuards(JwtAuthGuard)
  async sipProvision(@CurrentUser() user: JWTPayload) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    if (!this.ringCentral.isConfigured()) {
      throw new ServiceUnavailableException('RingCentral is not configured.');
    }
    const result = await this.ringCentral.getSipProvision(user.sub);
    if (!result || 'error' in result) {
      throw new ServiceUnavailableException(
        (result as { error?: string })?.error ?? 'RingCentral SIP provision failed.',
      );
    }
    return result;
  }

  /**
   * GET /integrations/ringcentral/redirect-uri
   * Returns the RingCentral OAuth callback URL. Protected so config is not exposed to unauthenticated users.
   */
  @Get('redirect-uri')
  @UseGuards(JwtAuthGuard)
  redirectUri() {
    return {
      redirect_uri: env.ringcentralCallbackUrl,
      message: 'Add this EXACT value in RingCentral Developer Portal → your app → Auth → Redirect URI.',
    };
  }

  /**
   * GET /integrations/ringcentral/status
   * Returns { connected, expiresAt }. Uses Prisma (tokens stored encrypted).
   */
  @Get('status')
  @UseGuards(JwtAuthGuard)
  async status(@CurrentUser() user: JWTPayload) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const row = await this.prisma.ringcentralToken.findUnique({
      where: { userId: user.sub },
      select: { expiresAt: true, accessToken: true },
    });
    const connected = !!(row?.accessToken && String(row.accessToken).trim());
    return { connected, expiresAt: row?.expiresAt ?? null };
  }

  /**
   * DELETE /integrations/ringcentral
   * Disconnect RingCentral (remove stored tokens).
   */
  @Delete()
  @UseGuards(JwtAuthGuard)
  async disconnect(@CurrentUser() user: JWTPayload) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    await this.prisma.ringcentralToken.deleteMany({ where: { userId: user.sub } });
    return { ok: true, message: 'RingCentral disconnected' };
  }
}
