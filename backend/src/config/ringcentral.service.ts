import { Injectable } from '@nestjs/common';
import { SDK } from '@ringcentral/sdk';
import { env } from './env';
import { SupabaseService } from './supabase.service';

const TOKEN_EXPIRY_BUFFER_MS = 5 * 60 * 1000;

@Injectable()
export class RingCentralService {
  private sdk: SDK | null = null;

  constructor(private readonly supabase: SupabaseService) {}

  getSDK(): SDK {
    if (!this.sdk) {
      if (!env.ringcentralClientId || !env.ringcentralClientSecret || !env.ringcentralCallbackUrl) {
        throw new Error(
          'RingCentral OAuth is not configured. Set RINGCENTRAL_CLIENT_ID, RINGCENTRAL_CLIENT_SECRET, RINGCENTRAL_CALLBACK_URL.',
        );
      }
      const server = env.ringcentralServer.includes('devtest') ? SDK.server.sandbox : SDK.server.production;
      this.sdk = new SDK({
        server,
        clientId: env.ringcentralClientId,
        clientSecret: env.ringcentralClientSecret,
        redirectUri: env.ringcentralCallbackUrl,
      });
    }
    return this.sdk;
  }

  isConfigured(): boolean {
    return !!(env.ringcentralClientId && env.ringcentralClientSecret && env.ringcentralCallbackUrl);
  }

  getMissingEnv(): string[] {
    const missing: string[] = [];
    if (!env.ringcentralClientId?.trim()) missing.push('RINGCENTRAL_CLIENT_ID');
    if (!env.ringcentralClientSecret?.trim()) missing.push('RINGCENTRAL_CLIENT_SECRET');
    if (!env.ringcentralCallbackUrl?.trim()) missing.push('RINGCENTRAL_CALLBACK_URL');
    return missing;
  }

  async getValidAccessToken(userId: string): Promise<string | null> {
    const supabase = this.supabase.getClient();
    const { data: row, error } = await supabase
      .from('ringcentral_tokens')
      .select('access_token, refresh_token, expires_at')
      .eq('user_id', userId)
      .single();
    if (error) return null;
    if (!row?.access_token || !row?.refresh_token) return null;
    const expiresAt = new Date(row.expires_at).getTime();
    const now = Date.now();
    if (expiresAt - now > TOKEN_EXPIRY_BUFFER_MS) {
      return row.access_token;
    }
    const base = env.ringcentralServer.replace(/\/$/, '');
    const res = await fetch(`${base}/restapi/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: row.refresh_token,
        client_id: env.ringcentralClientId,
        client_secret: env.ringcentralClientSecret,
      }).toString(),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    const newExpiresAt = new Date(now + (data.expires_in ?? 3600) * 1000).toISOString();
    const { error: upsertError } = await supabase.from('ringcentral_tokens').upsert(
      {
        user_id: userId,
        access_token: data.access_token,
        refresh_token: data.refresh_token ?? row.refresh_token,
        expires_at: newExpiresAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );
    if (upsertError) {
      // Ignore upsert errors
    }
    return data.access_token ?? null;
  }

  /**
   * Fetch call recording content URL from RingCentral for a call log record.
   * Returns the contentUri if a recording exists, or null.
   */
  async getCallRecordingContentUrl(
    userId: string,
    ringcentralCallId: string,
  ): Promise<{ contentUri: string; contentType?: string } | null> {
    const token = await this.getValidAccessToken(userId);
    if (!token) return null;
    const base = env.ringcentralServer.replace(/\/$/, '');
    const url = `${base}/restapi/v1.0/account/~/extension/~/call-log?view=Detailed&perPage=100`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      records?: Array<{
        id?: string;
        sessionId?: string;
        recording?: { contentUri?: string; contentType?: string };
      }>;
    };
    const records = data?.records ?? [];
    const match =
      records.find((r) => r.id === ringcentralCallId || r.sessionId === ringcentralCallId) ??
      records.find((r) => String(r.id) === ringcentralCallId || String(r.sessionId) === ringcentralCallId);
    const rec = match?.recording;
    if (!rec?.contentUri) return null;
    return {
      contentUri: rec.contentUri.startsWith('http') ? rec.contentUri : `${base}${rec.contentUri}`,
      contentType: rec.contentType,
    };
  }
}
