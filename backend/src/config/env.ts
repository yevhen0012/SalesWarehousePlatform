import * as crypto from 'crypto';

const raw = {
  port: process.env.PORT ?? '3001',
  nodeEnv: process.env.NODE_ENV ?? 'development',
  databaseUrl: process.env.DATABASE_URL ?? '',
  supabaseUrl: process.env.SUPABASE_URL ?? '',
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? '',
  supabaseJwtSecret: process.env.SUPABASE_JWT_SECRET ?? '',
  frontendUrl: process.env.FRONTEND_URL ?? '',
  apiBaseUrl: process.env.API_BASE_URL ?? '',
  sessionSecret: process.env.SESSION_SECRET ?? '',
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
  googleCallbackUrl: process.env.GOOGLE_CALLBACK_URL ?? process.env.CALLBACK_URL ?? '',
  ringcentralClientId: process.env.RINGCENTRAL_CLIENT_ID ?? '',
  ringcentralClientSecret: process.env.RINGCENTRAL_CLIENT_SECRET ?? '',
  ringcentralServer: process.env.RINGCENTRAL_SERVER ?? '',
  ringcentralCallbackUrl: process.env.RINGCENTRAL_CALLBACK_URL ?? '',
  assemblyaiApiKey: process.env.ASSEMBLYAI_API_KEY ?? '',
  webhookSecret: process.env.WEBHOOK_SECRET ?? '',
  tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY ?? '',
  wsAllowAnonymous: process.env.WS_ALLOW_ANONYMOUS === 'true',
  /** Optional: secret for verifying RingCentral webhook X-RingCentral-Signature (HMAC-SHA256). When set, webhook handlers require valid signature. */
  ringcentralWebhookSecret: process.env.RINGCENTRAL_WEBHOOK_SECRET ?? '',
};

function validateStartup(): void {
  if (raw.nodeEnv === 'production') {
    if (!raw.sessionSecret?.trim()) throw new Error('SESSION_SECRET must be set in .env when NODE_ENV=production');
    if (!raw.frontendUrl?.trim()) throw new Error('FRONTEND_URL must be set in .env when NODE_ENV=production');
    if (!raw.databaseUrl?.trim()) throw new Error('DATABASE_URL must be set in .env when NODE_ENV=production');
    if (raw.wsAllowAnonymous) throw new Error('WS_ALLOW_ANONYMOUS must not be true in production');
    if (!raw.webhookSecret?.trim()) throw new Error('WEBHOOK_SECRET must be set in .env when NODE_ENV=production');
  }
  if (!raw.sessionSecret?.trim() && raw.nodeEnv !== 'production') {
    console.warn('[env] SESSION_SECRET not set; using random secret for this process. Set SESSION_SECRET in .env for stable sessions.');
  }
}

validateStartup();

export const env = {
  port: parseInt(raw.port, 10),
  nodeEnv: raw.nodeEnv,
  databaseUrl: raw.databaseUrl,
  supabaseUrl: raw.supabaseUrl,
  supabaseServiceKey: raw.supabaseServiceKey,
  supabaseAnonKey: raw.supabaseAnonKey,
  supabaseJwtSecret: (raw.supabaseJwtSecret || '').trim(),
  frontendUrl: raw.frontendUrl,
  apiBaseUrl: raw.apiBaseUrl,
  sessionSecret: (() => {
    if (raw.sessionSecret?.trim()) return raw.sessionSecret.trim();
    if (raw.nodeEnv === 'production') throw new Error('SESSION_SECRET must be set in .env when NODE_ENV=production');
    return crypto.randomBytes(32).toString('hex');
  })(),
  googleClientId: raw.googleClientId,
  googleClientSecret: raw.googleClientSecret,
  googleCallbackUrl: raw.googleCallbackUrl,
  ringcentralClientId: raw.ringcentralClientId,
  ringcentralClientSecret: raw.ringcentralClientSecret,
  ringcentralServer: raw.ringcentralServer,
  ringcentralCallbackUrl: (raw.ringcentralCallbackUrl || 'http://localhost:3001/auth/ringcentral/callback').trim().replace(/\/+$/, ''),
  assemblyaiApiKey: (raw.assemblyaiApiKey || '').trim(),
  webhookSecret: (raw.webhookSecret || '').trim(),
  tokenEncryptionKey: (raw.tokenEncryptionKey || '').trim(),
  wsAllowAnonymous: raw.wsAllowAnonymous,
  ringcentralWebhookSecret: (raw.ringcentralWebhookSecret || '').trim(),
};

export const AUTH_COOKIE_NAME = 'swp_session';
