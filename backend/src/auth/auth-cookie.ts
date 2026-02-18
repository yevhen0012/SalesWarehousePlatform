import { Response } from 'express';
import { env, AUTH_COOKIE_NAME } from '../config/env';

const COOKIE_MAX_AGE_SEC = 7 * 24 * 60 * 60; // 7 days

export function setAuthCookie(res: Response, token: string) {
  const isProd = env.nodeEnv === 'production';
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: COOKIE_MAX_AGE_SEC * 1000,
    path: '/',
  });
}

/** Clear auth cookie; must use same options as setCookie so the browser actually removes it. */
export function clearAuthCookie(res: Response) {
  const isProd = env.nodeEnv === 'production';
  res.clearCookie(AUTH_COOKIE_NAME, {
    path: '/',
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
  });
}
