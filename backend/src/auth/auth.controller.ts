import * as crypto from 'crypto';
import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthGuard } from '@nestjs/passport';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/user.decorator';
import { RingCentralService } from '../config/ringcentral.service';
import { SupabaseService } from '../config/supabase.service';
import { TokenEncryptionService } from '../config/token-encryption.service';
import { PrismaService } from '../prisma/prisma.service';
import { env } from '../config/env';
import { setAuthCookie, clearAuthCookie } from './auth-cookie';
import { PassportUser } from './strategies/google.strategy';
import { JWTPayload } from '../common/types';
import { SignupDto } from './dto/signup.dto';
import { LoginDto } from './dto/login.dto';

/** Short-lived codes for Google OAuth exchange (avoid passing JWT in URL). TTL 60s. */
const GOOGLE_CODE_TTL_MS = 60_000;
const googleCodeStore = new Map<
  string,
  { token: string; user: object; expiresAt: number }
>();

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly jwtService: JwtService,
    private readonly ringCentral: RingCentralService,
    private readonly supabase: SupabaseService,
    private readonly tokenEncryption: TokenEncryptionService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('signup')
  @Throttle({ short: { limit: 3, ttl: 60000 } })
  async signup(@Body() dto: SignupDto, @Res() res: Response) {
    if (dto.password !== dto.confirmPassword) {
      return res.status(400).json({ error: 'Password and confirm password do not match' });
    }
    const result = await this.authService.signup(dto.email, dto.password, dto.confirmPassword);
    return res.status(result.status as number).json(
      'error' in result ? { error: result.error } : { message: result.message, user: result.user },
    );
  }

  @Post('login')
  @Throttle({ short: { limit: 5, ttl: 60000 } })
  async login(@Body() dto: LoginDto, @Res() res: Response) {
    const result = await this.authService.login(dto.email, dto.password);
    if ('token' in result && result.token) {
      setAuthCookie(res, result.token);
    }
    return res.status(result.status as number).json(
      'error' in result ? { error: result.error } : { user: result.user, token: result.token },
    );
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Res() res: Response) {
    clearAuthCookie(res);
    return res.send();
  }

  @Get('ws-token')
  @UseGuards(JwtAuthGuard)
  async wsToken(@CurrentUser() user: JWTPayload) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const profile = await this.authService.getProfileForWsToken(user.sub);
    const token = this.jwtService.sign(
      {
        sub: user.sub,
        email: profile.email,
        orgId: profile.orgId ?? null,
        platformRole: profile.platformRole ?? null,
      },
      { secret: env.sessionSecret, expiresIn: '5m' },
    );
    return { token };
  }

  @Post('forgot-password')
  async forgotPassword(@Body('email') email: string, @Res() res: Response) {
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }
    const result = await this.authService.forgotPassword(email);
    return res.status(result.status as number).json(
      'error' in result ? { error: result.error } : { message: result.message },
    );
  }

  @Post('supabase-session')
  async supabaseSession(@Body('access_token') accessToken: string, @Res() res: Response) {
    if (!accessToken) {
      return res.status(400).json({ error: 'access_token is required' });
    }
    const result = await this.authService.exchangeSupabaseSession(accessToken);
    if ('token' in result && result.token) {
      setAuthCookie(res, result.token);
    }
    return res.status(result.status as number).json(
      'error' in result ? { error: result.error } : { user: result.user, token: result.token },
    );
  }

  @Post('supabase-update-password')
  async supabaseUpdatePassword(
    @Body('access_token') accessToken: string,
    @Body('password') password: string,
    @Res() res: Response,
  ) {
    if (!accessToken || !password) {
      return res.status(400).json({ error: 'access_token and password are required' });
    }
    const result = await this.authService.supabaseUpdatePassword(accessToken, password);
    if ('error' in result) {
      return res.status(result.status as number).json({ error: result.error });
    }
    if (result.token) {
      setAuthCookie(res, result.token);
    }
    return res.status(200).json({
      ok: true,
      token: result.token,
      user: result.user,
    });
  }

  @Post('verify-email')
  async verifyEmail(
    @Body('email') email: string,
    @Body('code') code: string,
    @Res() res: Response,
  ) {
    if (!email || !code) {
      return res.status(400).json({ error: 'Email and code are required' });
    }
    const result = await this.authService.verifyEmail(email, code);
    if ('token' in result && result.token) {
      setAuthCookie(res, result.token);
    }
    return res.status(result.status as number).json(
      'error' in result ? { error: result.error } : { user: result.user, token: result.token },
    );
  }

  @Post('resend-verification')
  async resendVerification(@Body('email') email: string, @Res() res: Response) {
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }
    const result = await this.authService.resendVerification(email);
    return res.status(result.status as number).json(
      'error' in result ? { error: result.error } : { message: result.message },
    );
  }

  @Post('accept-invite')
  async acceptInvite(
    @Body('token') token: string,
    @Body('password') password: string,
    @Res() res: Response,
  ) {
    if (!token) {
      return res.status(400).json({ error: 'Invitation token is required' });
    }
    const result = await this.authService.acceptInvite(token, password);
    if ('token' in result && result.token) {
      setAuthCookie(res, result.token);
    }
    return res.status(result.status as number).json(
      'error' in result ? { error: result.error } : { user: result.user, token: result.token },
    );
  }

  @Get('google/redirect-uri')
  @UseGuards(JwtAuthGuard)
  getGoogleRedirectUri() {
    const redirectUri =
      (env.googleCallbackUrl && env.googleCallbackUrl.trim()) ||
      `http://localhost:${env.port}/auth/google/callback`;
    return {
      redirect_uri: redirectUri,
      message:
        'Add this EXACT value in Google Cloud Console → APIs & Services → Credentials → your OAuth client → Authorized redirect URIs',
    };
  }

  @Get('google')
  @UseGuards(AuthGuard('google'))
  googleAuth() {
    if (!env.googleClientId || !env.googleClientSecret) {
      throw new ServiceUnavailableException('Google OAuth is not configured');
    }
    // Passport redirects
  }

  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  async googleCallback(@Req() req: Request & { user: PassportUser }, @Res() res: Response) {
    const user = req.user;
    const deactivated = await this.authService.getDeactivatedError(user.id);
    if (deactivated) {
      return res.redirect(
        `${env.frontendUrl}/login?error=${encodeURIComponent(deactivated.error)}`,
      );
    }
    const token = this.jwtService.sign(
      { sub: user.id, email: user.email },
      { secret: env.sessionSecret, expiresIn: '60m' },
    );
    const redirectUser = await this.authService.getOAuthRedirectUser(user.id, user.email);
    const code = crypto.randomBytes(24).toString('base64url');
    const expiresAt = Date.now() + GOOGLE_CODE_TTL_MS;
    googleCodeStore.set(code, { token, user: redirectUser, expiresAt });
    // Prune expired entries
    for (const [k, v] of googleCodeStore.entries()) {
      if (v.expiresAt < Date.now()) googleCodeStore.delete(k);
    }
    res.redirect(`${env.frontendUrl}/auth/google/callback?code=${encodeURIComponent(code)}`);
  }

  @Post('google/exchange')
  @HttpCode(HttpStatus.OK)
  async googleExchange(@Body('code') code: string, @Res() res: Response) {
    if (!code?.trim()) {
      throw new UnauthorizedException('Missing code');
    }
    const entry = googleCodeStore.get(code.trim());
    googleCodeStore.delete(code);
    if (!entry || entry.expiresAt < Date.now()) {
      throw new UnauthorizedException('Invalid or expired code');
    }
    setAuthCookie(res, entry.token);
    return res.json({ user: entry.user, token: entry.token });
  }

  @Post('ringcentral')
  @UseGuards(JwtAuthGuard)
  ringcentralInit(@CurrentUser() user: JWTPayload, @Res() res: Response) {
    if (!this.ringCentral.isConfigured()) {
      const missing = this.ringCentral.getMissingEnv();
      const message =
        missing.length > 0
          ? `RingCentral not configured. Missing in backend/.env: ${missing.join(', ')}. Restart the backend after adding them.`
          : 'RingCentral OAuth is not configured. Set RINGCENTRAL_CLIENT_ID, RINGCENTRAL_CLIENT_SECRET, RINGCENTRAL_CALLBACK_URL in backend/.env and restart.';
      return res.status(503).json({ error: message, missing });
    }
    if (!user?.sub) {
      throw new UnauthorizedException('Authentication required');
    }
    const { authUrl } = this.authService.getRingCentralAuthUrl(user.sub);
    return res.json({ authUrl });
  }

  @Get('ringcentral/callback')
  async ringcentralCallback(
    @Req() req: Request & { query: { code?: string; state?: string } },
    @Res() res: Response,
  ) {
    const { code, state } = req.query;
    this.logger.log('[RC Connect] Callback received');
    if (!code || !state) {
      this.logger.warn('[RC Connect] Missing code or state, redirecting to error');
      return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_missing_code`);
    }
    let userId: string;
    try {
      const decoded = this.jwtService.verify<{ userId?: string }>(state as string, {
        secret: env.sessionSecret,
      });
      if (!decoded?.userId) {
        this.logger.warn('[RC Connect] State missing userId');
        return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_invalid_state`);
      }
      userId = decoded.userId;
    } catch {
      this.logger.warn('[RC Connect] Invalid or expired state');
      return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_invalid_state`);
    }
    try {
      const platform = this.ringCentral.getSDK().platform();
      await platform.login({
        code: code as string,
        redirect_uri: env.ringcentralCallbackUrl,
      });
      const token = await platform.auth().data();
      const accessToken = (token as { access_token?: string }).access_token;
      const refreshToken = (token as { refresh_token?: string }).refresh_token;
      const expiresIn = (token as { expires_in?: number }).expires_in ?? 3600;
      if (!accessToken || !refreshToken) {
        this.logger.warn('[RC Connect] No tokens in response');
        return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_no_tokens`);
      }
      const extensionId = await this.ringCentral.getExtensionId(accessToken);
      if (!extensionId) {
        this.logger.debug('[RC Connect] Extension ID not available - RingOut may be limited');
      }
      const expiresAt = new Date(Date.now() + expiresIn * 1000);
      const storedAccess = this.tokenEncryption.encrypt(accessToken);
      const storedRefresh = this.tokenEncryption.encrypt(refreshToken);

      try {
        await this.prisma.ringcentralToken.upsert({
          where: { userId },
          create: {
            userId,
            accessToken: storedAccess,
            refreshToken: storedRefresh,
            expiresAt,
            extensionId: extensionId ?? null,
          },
          update: {
            accessToken: storedAccess,
            refreshToken: storedRefresh,
            expiresAt,
            extensionId: extensionId ?? null,
          },
        });
      } catch (upsertErr) {
        const msg = upsertErr instanceof Error ? upsertErr.message : 'token_save_failed';
        this.logger.warn('[RC Connect] Database upsert failed', msg);
        return res.redirect(
          `${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_failed&details=${encodeURIComponent(msg)}`,
        );
      }

      const savedRow = await this.prisma.ringcentralToken.findUnique({
        where: { userId },
        select: { userId: true, accessToken: true, expiresAt: true },
      });

      if (!savedRow?.accessToken) {
        this.logger.warn('[RC Connect] Token read-back failed');
        return res.redirect(
          `${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_failed&details=token_verify_failed`,
        );
      }

      this.ringCentral.createTelephonySubscription(userId).then((sub) => {
        if (sub) this.logger.log('[RC Connect] Telephony subscription created');
        else this.logger.warn('[RC Connect] Telephony subscription failed (check API_BASE_URL and webhook URL)');
      }).catch((err) => {
        this.logger.warn('[RC Connect] Telephony subscription error:', (err as Error)?.message);
      });
      this.ringCentral.createRingOutSubscription(userId).then((sub) => {
        if (sub) this.logger.log('[RC Connect] RingOut subscription created');
        else this.logger.warn('[RC Connect] RingOut subscription failed (check API_BASE_URL and webhook URL)');
      }).catch((err) => {
        this.logger.warn('[RC Connect] RingOut subscription error:', (err as Error)?.message);
      });
      return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?rc=connected`);
    } catch (e) {
      const err = e as Error & { message?: string; error?: string };
      const errMsg = (err?.message ?? err?.error ?? 'unknown').replace(/[^a-zA-Z0-9-_]/g, '_').slice(0, 80);
      this.logger.warn('[RC Connect] Error:', errMsg);
      const qs = env.nodeEnv === 'development' && errMsg
        ? `error=ringcentral_failed&details=${encodeURIComponent(errMsg)}`
        : 'error=ringcentral_failed';
      return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?${qs}`);
    }
  }

}
