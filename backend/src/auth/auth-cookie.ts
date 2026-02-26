import { Response } from 'express';
import { env, AUTH_COOKIE_NAME } from '../config/env';

const COOKIE_MAX_AGE_SEC = 7 * 24 * 60 * 60; // 7 days

type SameSiteOption = 'lax' | 'none';

function computeCookieFlags(): { secure: boolean; sameSite: SameSiteOption } {
  const isProd = env.nodeEnv === 'production';

  // Default: development → same-site lax, non-secure; production → secure, cross-site compatible
  let sameSite: SameSiteOption = isProd ? 'none' : 'lax';
  let secure = isProd;

  // If frontend and API are on different "sites" (scheme + host), always use SameSite=None
  // so Safari/Chrome will actually send the cookie on XHR/fetch with credentials.
  try {
    if (env.frontendUrl && env.apiBaseUrl) {
      const fe = new URL(env.frontendUrl);
      const api = new URL(env.apiBaseUrl);
      const sameSiteContext =
        fe.protocol === api.protocol &&
        fe.hostname === api.hostname;

      if (!sameSiteContext) {
        sameSite = 'none';
        // Browsers require Secure for SameSite=None; only set it when API is HTTPS.
        secure = api.protocol === 'https:';
      }
    }
  } catch {
    // If URLs are invalid or missing, fall back to defaults above.
  }

  return { secure, sameSite };
}

export function setAuthCookie(res: Response, token: string) {
  const { secure, sameSite } = computeCookieFlags();
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure,
    sameSite,
    maxAge: COOKIE_MAX_AGE_SEC * 1000,
    path: '/',
  });
}

/** Clear auth cookie; must use same options as setCookie so the browser actually removes it. */
export function clearAuthCookie(res: Response) {
  const { secure, sameSite } = computeCookieFlags();
  res.clearCookie(AUTH_COOKIE_NAME, {
    path: '/',
    httpOnly: true,
    secure,
    sameSite,
  });
}
