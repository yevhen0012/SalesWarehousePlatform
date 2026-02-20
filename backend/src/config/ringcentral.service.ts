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
   * Force refresh the access token using refresh_token and update DB.
   * Use when RC API returns 401 (e.g. "Access token is invalid") to get a fresh token.
   */
  async forceRefreshAccessToken(userId: string): Promise<string | null> {
    const supabase = this.supabase.getClient();
    const { data: row, error } = await supabase
      .from('ringcentral_tokens')
      .select('refresh_token')
      .eq('user_id', userId)
      .single();
    if (error || !row?.refresh_token) return null;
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
    const now = Date.now();
    const newExpiresAt = new Date(now + (data.expires_in ?? 3600) * 1000).toISOString();
    await supabase.from('ringcentral_tokens').upsert(
      {
        user_id: userId,
        access_token: data.access_token,
        refresh_token: data.refresh_token ?? row.refresh_token,
        expires_at: newExpiresAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );
    return data.access_token ?? null;
  }

  /**
   * Get phone numbers assigned to the user's extension (for RingOut "from").
   * Returns E.164 strings; first direct number is typically the main line.
   */
  async getExtensionPhoneNumbers(userId: string): Promise<string[]> {
    const token = await this.getValidAccessToken(userId);
    if (!token) return [];
    const base = env.ringcentralServer.replace(/\/$/, '');
    const url = `${base}/restapi/v1.0/account/~/extension/~/phone-number?perPage=50`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      records?: Array<{ phoneNumber?: string; usageType?: string }>;
    };
    const records = data?.records ?? [];
    const numbers = records
      .map((r) => r.phoneNumber)
      .filter((n): n is string => typeof n === 'string' && n.length > 0);
    return numbers;
  }

  /**
   * Normalize a dial string to E.164-like form (digits only, optional + prefix).
   * US/NA: 10 digits -> +1xxxxxxxxxx; 11 digits starting with 1 -> +1xxxxxxxxxx.
   */
  private normalizeToE164(raw: string): string {
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 10 && /^[2-9]/.test(digits)) {
      return `+1${digits}`;
    }
    if (digits.length === 11 && digits.startsWith('1')) {
      return `+${digits}`;
    }
    if (digits.length > 0 && !digits.startsWith('+')) {
      return `+${digits}`;
    }
    return raw.trim() || digits;
  }

  /**
   * Make a RingOut call: dial the user's number (from) and the destination (to), then connect.
   * Requires RingCentral RingOut permission. "from" is optional; uses first extension number if omitted.
   * Returns the RingOut call status (id, uri, status) or throws.
   */
  async makeRingOut(
    userId: string,
    to: string,
    fromNumber?: string,
  ): Promise<{ id: string; status: string; uri?: string }> {
    let token = await this.getValidAccessToken(userId);
    if (!token) {
      throw new Error('RingCentral not connected or token expired. Please reconnect.');
    }
    let from = fromNumber?.trim();
    if (!from) {
      const numbers = await this.getExtensionPhoneNumbers(userId);
      from = numbers[0];
    }
    if (!from) {
      throw new Error('No RingCentral phone number found for your extension. Add a number in RingCentral Admin.');
    }
    const toE164 = this.normalizeToE164(to);
    const fromE164 = from.startsWith('+') ? from : this.normalizeToE164(from);
    const base = env.ringcentralServer.replace(/\/$/, '');
    const url = `${base}/restapi/v1.0/account/~/extension/~/ring-out`;
    const body = JSON.stringify({
      from: { phoneNumber: fromE164 },
      to: { phoneNumber: toE164 },
      playPrompt: false,
    });

    const doRequest = (accessToken: string) =>
      fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body,
      });

    let res = await doRequest(token);
    if (res.status === 401) {
      const newToken = await this.forceRefreshAccessToken(userId);
      if (newToken) {
        res = await doRequest(newToken);
      }
    }
    if (!res.ok) {
      const text = await res.text();
      let errMsg = `RingOut failed (${res.status})`;
      try {
        const json = JSON.parse(text) as { message?: string; error_description?: string };
        errMsg = json.message ?? json.error_description ?? errMsg;
      } catch {
        if (text.length < 200) errMsg = text;
      }
      if (res.status === 401) {
        errMsg =
          'RingCentral session expired or invalid. Please disconnect RingCentral in the dialer and connect again.';
      }
      if (errMsg.includes('RingOut') && errMsg.toLowerCase().includes('permission')) {
        errMsg =
          'Your RingCentral app does not have RingOut permission. In RingCentral Developer Portal → your app → Auth → enable "RingOut" (or "Outbound Calls"), then reconnect in the dialer.';
      }
      throw new Error(errMsg);
    }
    const data = (await res.json()) as {
      id?: string;
      status?: string;
      uri?: string;
      callStatus?: string;
    };
    return {
      id: String(data.id ?? data.uri ?? ''),
      status: data.status ?? data.callStatus ?? 'Unknown',
      uri: data.uri,
    };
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
