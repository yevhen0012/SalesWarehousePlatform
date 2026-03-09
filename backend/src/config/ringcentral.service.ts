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
   * Get SIP provision (sipInfo) for RingCentral Web Phone SDK (custom widget).
   * Returns sipInfo[0] and device.id, or { error } on failure.
   */
  async getSipProvision(
    userId: string,
  ): Promise<{ sipInfo: Record<string, unknown>; deviceId?: string } | { error: string }> {
    const token = await this.getValidAccessToken(userId);
    if (!token) {
      return {
        error:
          'RingCentral not connected or token expired. Connect RingCentral in the dialer first.',
      };
    }
    const base = env.ringcentralServer.replace(/\/$/, '');
    const url = `${base}/restapi/v1.0/client-info/sip-provision`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sipInfo: [{ transport: 'WSS' }] }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.log('[RC SipProvision] Failed', res.status, text?.slice(0, 200));
      if (res.status === 403) {
        return {
          error:
            'RingCentral app needs VoIP Calling and WebSocket Subscriptions. In Developer Console → your app → Auth, add these, then disconnect and reconnect RingCentral.',
        };
      }
      try {
        const body = JSON.parse(text) as { message?: string; error_description?: string };
        const msg = body.message ?? body.error_description ?? text?.slice(0, 100);
        return { error: msg ? `RingCentral: ${msg}` : `RingCentral API error (${res.status}).` };
      } catch {
        return { error: `RingCentral API error (${res.status}).` };
      }
    }
    const data = (await res.json()) as {
      sipInfo?: Array<Record<string, unknown>>;
      device?: { id?: string };
    };
    const sipInfo = data.sipInfo?.[0];
    const deviceId = data.device?.id;
    if (!sipInfo) {
      return {
        error:
          'RingCentral did not return SIP credentials. Ensure app has VoIP Calling and WebSocket Subscriptions, then reconnect.',
      };
    }
    return { sipInfo, deviceId };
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
   * UK: leading 0 (e.g. 01254 936358) -> +44 and rest of digits.
   */
  private normalizeToE164(raw: string): string {
    let digits = raw.replace(/\D/g, '');
    if (digits.length === 10 && /^[2-9]/.test(digits)) {
      return `+1${digits}`;
    }
    if (digits.length === 11 && digits.startsWith('1')) {
      return `+${digits}`;
    }
    // UK domestic: leading 0 then 10 digits -> +44xxxxxxxxxx
    if (digits.startsWith('0') && digits.length === 11) {
      return `+44${digits.slice(1)}`;
    }
    // Strip leading zeros to avoid invalid +0... (e.g. 01234 -> +1234 or keep for short codes)
    while (digits.length > 1 && digits.startsWith('0')) {
      digits = digits.slice(1);
    }
    if (digits.length > 0) {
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
    console.log('[RC RingOut] makeRingOut start', { userId, to, from: fromNumber ?? '(auto)' });
    let token = await this.getValidAccessToken(userId);
    if (!token) {
      console.log('[RC RingOut] No valid token');
      throw new Error('RingCentral not connected or token expired. Please reconnect.');
    }
    let from = fromNumber?.trim();
    if (!from) {
      const numbers = await this.getExtensionPhoneNumbers(userId);
      from = numbers[0];
      console.log('[RC RingOut] Using extension default from:', from);
    }
    if (!from) {
      console.log('[RC RingOut] No from number found');
      throw new Error('No RingCentral phone number found for your extension. Add a number in RingCentral Admin.');
    }
    const toE164 = this.normalizeToE164(to);
    const fromE164 = from.startsWith('+') ? from : this.normalizeToE164(from);
    console.log('[RC RingOut] E.164', { from: fromE164, to: toE164 });
    const base = env.ringcentralServer.replace(/\/$/, '');
    const url = `${base}/restapi/v1.0/account/~/extension/~/ring-out`;
    const body = JSON.stringify({
      from: { phoneNumber: fromE164 },
      to: { phoneNumber: toE164 },
      playPrompt: true, // Only dial customer after you answer; avoids "first leg failed" leaving customer with dead air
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
      console.log('[RC RingOut] 401, refreshing token and retrying');
      const newToken = await this.forceRefreshAccessToken(userId);
      if (newToken) {
        res = await doRequest(newToken);
      }
    }
    if (!res.ok) {
      const text = await res.text();
      console.log('[RC RingOut] RingCentral API error', res.status, text?.slice(0, 300));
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
    // RingOut API returns 'id' as the primary identifier
    const ringOutId = data.id;
    if (!ringOutId) {
      throw new Error('RingOut response missing required ID field');
    }
    const result = {
      id: String(ringOutId),
      status: data.status ?? data.callStatus ?? 'Unknown',
      uri: data.uri,
    };
    console.log('[RC RingOut] Success', result);
    return result;
  }

  /**
   * Get current extension id for the given access token (used to map webhook ownerId → userId).
   */
  async getExtensionId(accessToken: string): Promise<string | null> {
    const base = env.ringcentralServer.replace(/\/$/, '');
    console.log('[RC] getExtensionId: fetching extension');
    const res = await fetch(`${base}/restapi/v1.0/account/~/extension/~`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      console.log('[RC] getExtensionId: failed', res.status);
      return null;
    }
    const data = (await res.json()) as { id?: string };
    const id = data.id ? String(data.id) : null;
    console.log('[RC] getExtensionId: extension id', id);
    return id;
  }

  /**
   * Find our user id by RingCentral extension id (for webhook payload ownerId).
   */
  async findUserIdByExtensionId(extensionId: string): Promise<string | null> {
    const supabase = this.supabase.getClient();
    const { data, error } = await supabase
      .from('ringcentral_tokens')
      .select('user_id')
      .eq('extension_id', String(extensionId))
      .single();
    if (error || !data?.user_id) return null;
    return data.user_id;
  }

  /**
   * Create RingCentral webhook subscription for telephony session events (call start/end).
   * So we get notified for every call regardless of platform (RingOut, RC app, mobile, etc.).
   */
  async createTelephonySubscription(userId: string): Promise<{ subscriptionId: string; expiresAt: Date } | null> {
    // Skip webhook subscriptions in development to avoid localhost reachability issues
    if (env.nodeEnv === 'development') {
      console.log('[RC] createTelephonySubscription: skipped in development mode (webhooks not reachable on localhost)');
      return null;
    }

    const token = await this.getValidAccessToken(userId);
    if (!token) {
      console.log('[RC] createTelephonySubscription: no token for user', userId);
      return null;
    }
    const base = env.ringcentralServer.replace(/\/$/, '');
    const webhookUrl = (env.apiBaseUrl || `http://localhost:${process.env.PORT || '3001'}`).replace(/\/+$/, '') + '/calls/webhook/ringcentral';
    console.log('[RC] createTelephonySubscription: creating subscription', { userId, webhookUrl });
    const res = await fetch(`${base}/restapi/v1.0/subscription`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        eventFilters: ['/restapi/v1.0/account/~/extension/~/telephony/sessions'],
        deliveryMode: {
          transportType: 'WebHook',
          address: webhookUrl,
        },
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.log('[RC] createTelephonySubscription: failed', res.status, text?.slice(0, 200));
      return null;
    }
    const data = (await res.json()) as { id?: string; expiresIn?: number };
    const subscriptionId = data.id ? String(data.id) : null;
    const expiresIn = data.expiresIn ?? 604800; // 7 days default
    if (!subscriptionId) {
      console.log('[RC] createTelephonySubscription: no subscription id in response');
      return null;
    }
    const expiresAt = new Date(Date.now() + expiresIn * 1000);
    const supabase = this.supabase.getClient();
    await supabase
      .from('ringcentral_tokens')
      .update({
        subscription_id: subscriptionId,
        subscription_expires_at: expiresAt.toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);
    console.log('[RC] createTelephonySubscription: done', { subscriptionId, expiresAt: expiresAt.toISOString() });
    return { subscriptionId, expiresAt };
  }

  /**
   * Create RingCentral webhook subscription for RingOut events (call status: Started, Completed, Failed).
   * Payload includes callId, from, to, duration, startTime, endTime. Use with POST /calls/webhook/ringcentral/ringout.
   */
  async createRingOutSubscription(userId: string): Promise<{ subscriptionId: string; expiresAt: Date } | null> {
    // Skip webhook subscriptions in development to avoid localhost reachability issues
    if (env.nodeEnv === 'development') {
      console.log('[RC] createRingOutSubscription: skipped in development mode (webhooks not reachable on localhost)');
      return null;
    }

    const token = await this.getValidAccessToken(userId);
    if (!token) {
      console.log('[RC] createRingOutSubscription: no token for user', userId);
      return null;
    }
    const base = env.ringcentralServer.replace(/\/$/, '');
    const webhookUrl = (env.apiBaseUrl || `http://localhost:${process.env.PORT || '3001'}`).replace(/\/+$/, '') + '/calls/webhook/ringcentral/ringout';
    console.log('[RC] createRingOutSubscription: creating subscription', { userId, webhookUrl });
    const res = await fetch(`${base}/restapi/v1.0/subscription`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        eventFilters: ['/restapi/v1.0/account/~/extension/~/ring-out'],
        deliveryMode: {
          transportType: 'WebHook',
          address: webhookUrl,
        },
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.log('[RC] createRingOutSubscription: failed', res.status, text?.slice(0, 200));
      return null;
    }
    const data = (await res.json()) as { id?: string; expiresIn?: number };
    const subscriptionId = data.id ? String(data.id) : null;
    const expiresIn = data.expiresIn ?? 604800;
    if (!subscriptionId) {
      console.log('[RC] createRingOutSubscription: no subscription id in response');
      return null;
    }
    const expiresAt = new Date(Date.now() + expiresIn * 1000);
    console.log('[RC] createRingOutSubscription: done', { subscriptionId, expiresAt: expiresAt.toISOString() });
    return { subscriptionId, expiresAt };
  }

  /**
   * Get RingOut call status from RingCentral.
   * Status values: InProgress, Success, Error, Busy, NoAnswer.
   */
  async getRingOutStatus(
    userId: string,
    ringoutId: string,
  ): Promise<{ id: string; status: string; from?: { phoneNumber?: string }; to?: { phoneNumber?: string } } | null> {
    console.log('[RC RingOut] Getting status', { userId, ringoutId });
    const token = await this.getValidAccessToken(userId);
    if (!token) {
      console.log('[RC RingOut] No valid token for user', userId);
      return null;
    }
    const base = env.ringcentralServer.replace(/\/$/, '');
    const url = `${base}/restapi/v1.0/account/~/extension/~/ring-out/${encodeURIComponent(ringoutId)}`;
    console.log('[RC RingOut] Status request URL', url);
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const errorText = await res.text();
      console.log('[RC RingOut] Status request failed', { 
        status: res.status, 
        ringoutId, 
        error: errorText.slice(0, 200) 
      });
      return null;
    }
    const data = (await res.json()) as {
      id?: string;
      status?: string;
      from?: { phoneNumber?: string };
      to?: { phoneNumber?: string };
    };
    const result = {
      id: String(data.id ?? ringoutId),
      status: data.status ?? 'Unknown',
      from: data.from,
      to: data.to,
    };
    console.log('[RC RingOut] Status retrieved', result);
    return result;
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
