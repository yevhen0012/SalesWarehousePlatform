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
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AuthGuard } from '@nestjs/passport';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/user.decorator';
import { RingCentralService } from '../config/ringcentral.service';
import { SupabaseService } from '../config/supabase.service';
import { env } from '../config/env';
import { setAuthCookie, clearAuthCookie } from './auth-cookie';
import { PassportUser } from './strategies/google.strategy';
import { JWTPayload } from '../common/types';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly jwtService: JwtService,
    private readonly ringCentral: RingCentralService,
    private readonly supabase: SupabaseService,
  ) {}

  @Post('signup')
  async signup(
    @Body('email') email: string,
    @Body('password') password: string,
    @Body('confirmPassword') confirmPassword: string,
    @Res() res: Response,
  ) {
    if (!email || !password || !confirmPassword) {
      return res.status(400).json({ error: 'Email, password and confirm password are required' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Password and confirm password do not match' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    const result = await this.authService.signup(email, password, confirmPassword);
    return res.status(result.status as number).json(
      'error' in result ? { error: result.error } : { message: result.message, user: result.user },
    );
  }

  @Post('login')
  async login(
    @Body('email') email: string,
    @Body('password') password: string,
    @Res() res: Response,
  ) {
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const result = await this.authService.login(email, password);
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
  wsToken(@CurrentUser() user: JWTPayload) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const token = this.jwtService.sign(
      {
        sub: user.sub,
        email: user.email,
        orgId: user.orgId ?? null,
        platformRole: user.platformRole ?? null,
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
    return res.status(result.status as number).json(
      'error' in result ? { error: result.error } : { ok: true },
    );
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
      { secret: env.sessionSecret, expiresIn: '7d' },
    );
    setAuthCookie(res, token);
    const redirectUser = await this.authService.getOAuthRedirectUser(user.id, user.email);
    const userJson = encodeURIComponent(JSON.stringify(redirectUser));
    const tokenParam = encodeURIComponent(token);
    res.redirect(`${env.frontendUrl}/auth/callback?user=${userJson}&token=${tokenParam}`);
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
    console.log('[RC Connect] Callback received', { hasCode: !!code, hasState: !!state });
    if (!code || !state) {
      console.log('[RC Connect] Missing code or state, redirecting to error');
      return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_missing_code`);
    }
    let userId: string;
    try {
      const decoded = this.jwtService.verify<{ userId?: string }>(state as string, {
        secret: env.sessionSecret,
      });
      if (!decoded?.userId) {
        console.log('[RC Connect] State missing userId');
        return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_invalid_state`);
      }
      userId = decoded.userId;
      console.log('[RC Connect] State verified, userId:', userId);
    } catch {
      console.log('[RC Connect] Invalid or expired state');
      return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_invalid_state`);
    }
    try {
      console.log('[RC Connect] Exchanging code for tokens...');
      const platform = this.ringCentral.getSDK().platform();
      await platform.login({
        code: code as string,
        redirect_uri: env.ringcentralCallbackUrl,
      });
      const token = await platform.auth().data();
      const accessToken = (token as { access_token?: string }).access_token;
      const refreshToken = (token as { refresh_token?: string }).refresh_token;
      const expiresIn = (token as { expires_in?: number }).expires_in ?? 3600;
      console.log('[RC Connect] Tokens received', { hasAccessToken: !!accessToken, hasRefreshToken: !!refreshToken, expiresIn });
      if (!accessToken || !refreshToken) {
        console.log('[RC Connect] No tokens in response');
        return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_no_tokens`);
      }
      const extensionId = await this.ringCentral.getExtensionId(accessToken);
      console.log('[RC Connect] Extension id:', extensionId);
      if (!extensionId) {
        console.log('[RC Connect] Failed to get extension ID - this may affect RingOut functionality');
        // Continue without extension_id for now, but log the issue
      }
      const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
      const updatedAt = new Date().toISOString();
      const supabase = this.supabase.getClient();

      let upsertError = (await supabase.from('ringcentral_tokens').upsert(
        {
          user_id: userId,
          access_token: accessToken,
          refresh_token: refreshToken,
          expires_at: expiresAt,
          extension_id: extensionId ?? null,
          updated_at: updatedAt,
        },
        { onConflict: 'user_id' },
      )).error;

      if (upsertError) {
        console.log('[RC Connect] Database upsert failed', upsertError.message, upsertError.details);
        const maybeMissingColumn = upsertError.message?.toLowerCase().includes('extension_id');
        if (maybeMissingColumn) {
          const { error: retryError } = await supabase.from('ringcentral_tokens').upsert(
            {
              user_id: userId,
              access_token: accessToken,
              refresh_token: refreshToken,
              expires_at: expiresAt,
              updated_at: updatedAt,
            },
            { onConflict: 'user_id' },
          );
          if (retryError) {
            console.log('[RC Connect] Retry upsert (no extension_id) failed', retryError.message);
            return res.redirect(
              `${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_failed&details=${encodeURIComponent(retryError.message || 'token_save_failed')}`,
            );
          }
          console.log('[RC Connect] Tokens saved without extension_id (run migration to add column)');
        } else {
          return res.redirect(
            `${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_failed&details=${encodeURIComponent(upsertError.message || 'token_save_failed')}`,
          );
        }
      } else {
        console.log('[RC Connect] Tokens and extension_id saved for user', userId);
      }

      const { data: savedRow, error: selectError } = await supabase
        .from('ringcentral_tokens')
        .select('user_id, access_token, expires_at')
        .eq('user_id', userId)
        .single();

      if (selectError || !savedRow?.access_token) {
        console.log('[RC Connect] Token read-back failed', selectError?.message ?? 'no row or no access_token');
        return res.redirect(
          `${env.frontendUrl}/dashboard/rep-portal/dialer?error=ringcentral_failed&details=token_verify_failed`,
        );
      }
      console.log('[RC Connect] Token verified in database for user', userId);

      this.ringCentral.createTelephonySubscription(userId).then((sub) => {
        if (sub) console.log('[RC Connect] Telephony subscription created', { subscriptionId: sub.subscriptionId, expiresAt: sub.expiresAt });
        else console.log('[RC Connect] Telephony subscription failed (check API_BASE_URL and webhook URL)');
      }).catch((err) => {
        console.log('[RC Connect] Telephony subscription error:', (err as Error)?.message);
      });
      this.ringCentral.createRingOutSubscription(userId).then((sub) => {
        if (sub) console.log('[RC Connect] RingOut subscription created', { subscriptionId: sub.subscriptionId, expiresAt: sub.expiresAt });
        else console.log('[RC Connect] RingOut subscription failed (check API_BASE_URL and webhook URL)');
      }).catch((err) => {
        console.log('[RC Connect] RingOut subscription error:', (err as Error)?.message);
      });
      console.log('[RC Connect] Success, redirecting to dialer');
      return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?rc=connected`);
    } catch (e) {
      const err = e as Error & { message?: string; error?: string };
      const errMsg = (err?.message ?? err?.error ?? 'unknown').replace(/[^a-zA-Z0-9-_]/g, '_').slice(0, 80);
      console.log('[RC Connect] Error:', errMsg);
      const qs = env.nodeEnv === 'development' && errMsg
        ? `error=ringcentral_failed&details=${encodeURIComponent(errMsg)}`
        : 'error=ringcentral_failed';
      return res.redirect(`${env.frontendUrl}/dashboard/rep-portal/dialer?${qs}`);
    }
  }

  @Get('ringcentral/redirect-uri')
  ringcentralRedirectUri() {
    const redirectUri = env.ringcentralCallbackUrl;
    return {
      redirect_uri: redirectUri,
      message: 'Add this EXACT value in RingCentral Developer Portal → your app → Auth → Redirect URI.',
      checklist: [
        'Protocol must match (http vs https)',
        'Host must match (localhost vs 127.0.0.1)',
        'Port must match if non-standard',
        'Path must match exactly',
        'No trailing slash (unless you use it consistently everywhere)',
      ],
    };
  }

  @Get('ringcentral/status')
  @UseGuards(JwtAuthGuard)
  async ringcentralStatus(@CurrentUser() user: JWTPayload) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const { data, error } = await this.supabase
      .getClient()
      .from('ringcentral_tokens')
      .select('id, expires_at, access_token')
      .eq('user_id', user.sub)
      .single();
    if (error) {
      console.log('[RC Status] Token lookup failed', error.message);
      return { connected: false, expiresAt: null };
    }
    const hasToken = !!(data?.access_token && String(data.access_token).trim());
    const connected = !!data && hasToken;
    return { connected, expiresAt: data?.expires_at ?? null };
  }

  @Delete('ringcentral')
  @UseGuards(JwtAuthGuard)
  async ringcentralDisconnect(@CurrentUser() user: JWTPayload) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const { error } = await this.supabase.getClient().from('ringcentral_tokens').delete().eq('user_id', user.sub);
    if (error) {
      // Ignore delete errors
    }
    return { ok: true, message: 'RingCentral disconnected' };
  }
}
