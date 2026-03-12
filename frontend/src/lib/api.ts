const API_BASE =
  typeof window !== "undefined"
    ? (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001")
    : process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export const API_URL = API_BASE;

export type ApiError = { message: string; code?: string; errors?: Record<string, string> };

/** User shape returned by auth (login/verify/exchange) and /me */
export type AuthUser = {
  id: string;
  email?: string;
  platformRole: PlatformRole;
  fullName?: string | null;
  avatarUrl?: string | null;
  /** Primary org (profile.organizationId). Used for settings and org-scoped data. */
  organizationId?: string | null;
  organization?: { id: string; name: string; slug: string } | null;
  /** Permission keys for this user's role (expandable RBAC). */
  permissions?: string[];
};

export type LoginResponse = { user: AuthUser; token?: string };
export type SignupResponse = { user: { id: string; email: string; name?: string }; token?: string };
export type ForgotPasswordResponse = { message: string };
export type VerifyEmailResponse = { user: AuthUser; token?: string };
export type OAuthAuthResponse = { url: string };

export type OrgRole = "admin" | "member" | "viewer";

/** Platform role: rep (sales rep) < admin (business owner) < super_admin (platform owner) */
export type PlatformRole = "rep" | "admin" | "super_admin";

export type MeResponse = {
  user: AuthUser | null;
  orgs: { id: string; name: string; slug: string; role: OrgRole }[];
};

export type AdminPermission = {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  category?: string | null;
};

export type AdminRoleWithPermissions = {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  permissionKeys: string[];
  permissions: Array<{ id: string; key: string; name: string; category?: string | null }>;
};

export type OrgResponse = { id: string; name: string; slug: string; role?: OrgRole };

const TOKEN_STORAGE_KEY = "auth_token";

/** Store/remove JWT for Authorization header fallback (Safari-safe). */
export function setToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!token) {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    } else {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // Ignore storage errors (e.g. Safari private mode)
  }
}

/** Read JWT for Authorization header fallback. */
export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

const LOGOUT_REDIRECT_PARAM = "logged_out";

/** Logout: clear client auth state, call backend to clear cookie, then hard redirect to login so no stale state remains. */
export function logout(): void {
  if (typeof window === "undefined") return;
  // 1. Clear client state immediately so UI and context show unauthenticated
  window.dispatchEvent(new CustomEvent("auth:session-lost"));
  try {
    sessionStorage.clear();
    localStorage.clear();
  } catch {
    // ignore
  }
  // 2. Clear server session (cookie), then redirect with ?logged_out=1 so login page does not redirect back to app
  fetch(`${API_BASE}/auth/logout`, { method: "POST", credentials: "include" })
    .catch(() => {})
    .finally(() => {
      window.location.replace(`/login?${LOGOUT_REDIRECT_PARAM}=1`);
    });
}

/** Query param set on redirect after logout; login page uses it to avoid redirecting to dashboard. */
export function getLogoutRedirectParam(): string {
  return LOGOUT_REDIRECT_PARAM;
}

/** Clear all client caches (for compatibility). Calls logout to clear server session and redirect. */
export function clearAllCaches(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.clear();
    localStorage.clear();
    logout();
  } catch {
    logout();
  }
}

/** Notify that login succeeded — triggers UserContext refetch so role/user update. */
export function notifyLoginSuccess(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("auth:login-success"));
}

/** Session lost (401 or logout). */
export function clearAuthState(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("auth:session-lost"));
}

async function request<T>(
  path: string,
  options: RequestInit & { params?: Record<string, string>; auth?: boolean } = {}
): Promise<T> {
  const { params, auth, ...init } = options;
  const url = new URL(path.startsWith("http") ? path : `${API_BASE}${path}`);
  if (params) {
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  }
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string>),
  };
  // Attach Bearer token for authenticated calls as a fallback when cookies are blocked (e.g. Safari ITP).
  if (auth) {
    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  const res = await fetch(url.toString(), {
    ...init,
    headers,
    credentials: "include",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (auth && typeof window !== "undefined") {
      if (res.status === 401) clearAuthState();
      else if ([500, 502, 503].includes(res.status)) clearAuthState();
    }
    const err: ApiError = (data as ApiError)?.message
      ? (data as ApiError)
      : { message: (data as { error?: string })?.error ?? `Request failed: ${res.status}` };
    // if (typeof window !== "undefined") {
    //   import("sonner").then(({ toast }) => {
    //     toast.error(err.message, { duration: 6000 });
    //     if (err.errors && typeof err.errors === "object") {
    //       Object.values(err.errors).forEach((msg) => {
    //         if (msg && msg !== err.message) toast.error(msg, { duration: 6000 });
    //       });
    //     }
    //   }).catch(() => {});
    // }
    throw err;
  }
  return data as T;
}

export const api = {
  async login(email: string, password: string): Promise<LoginResponse> {
    return request<LoginResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: email.trim(), password }),
    });
  },

  async signup(
    email: string,
    password: string,
    confirmPassword: string,
  ): Promise<SignupResponse> {
    return request<SignupResponse>("/auth/signup", {
      method: "POST",
      body: JSON.stringify({
        email: email.trim(),
        password,
        confirmPassword,
      }),
    });
  },

  async forgotPassword(email: string): Promise<ForgotPasswordResponse> {
    return request<ForgotPasswordResponse>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email: email.trim() }),
    });
  },

  /** Accept org invitation: set password and create account (role USER). */
  async acceptInvite(token: string, password: string): Promise<LoginResponse> {
    return request<LoginResponse>("/auth/accept-invite", {
      method: "POST",
      body: JSON.stringify({ token, password }),
    });
  },

  /** Verify email with 8-digit code. Returns token and user on success. */
  async verifyEmail(email: string, code: string): Promise<VerifyEmailResponse> {
    return request<VerifyEmailResponse>("/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ email: email.trim(), code }),
    });
  },

  /** Resend 8-digit verification code to email. */
  async resendVerification(email: string): Promise<{ message: string }> {
    return request<{ message: string }>("/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email: email.trim() }),
    });
  },

  /** Exchange Supabase access_token (from magic link OTP) for our JWT + user. */
  async exchangeSupabaseSession(accessToken: string): Promise<LoginResponse> {
    return request<LoginResponse>("/auth/supabase-session", {
      method: "POST",
      body: JSON.stringify({ access_token: accessToken }),
    });
  },

  /** Sync new password to backend after Supabase recovery (updateUser). Returns token/user when successful so the user can be logged in and redirected to dashboard. */
  async supabaseUpdatePassword(
    accessToken: string,
    password: string
  ): Promise<{ ok: boolean; token?: string; user?: AuthUser }> {
    return request<{ ok: boolean; token?: string; user?: AuthUser }>(
      "/auth/supabase-update-password",
      {
        method: "POST",
        body: JSON.stringify({ access_token: accessToken, password }),
        credentials: "include",
      }
    );
  },

  /** Returns the Google OAuth URL (redirect goes to frontend /auth/google/callback). */
  async getGoogleAuthUrl(): Promise<OAuthAuthResponse> {
    return request<OAuthAuthResponse>("/auth/google", { method: "GET" });
  },

  /** Exchange Google OAuth code for user/token (callback page). */
  async exchangeGoogleCode(code: string, redirectUri?: string): Promise<LoginResponse> {
    return request<LoginResponse>("/auth/google/exchange", {
      method: "POST",
      body: JSON.stringify({ code, redirect_uri: redirectUri }),
    });
  },

  /** Get current user and orgs (requires auth via cookie). */
  async getMe(): Promise<MeResponse> {
    return request<MeResponse>("/me", { auth: true });
  },

  /** Get short-lived token for WebSocket (requires auth via cookie). */
  async getWsToken(): Promise<{ token: string }> {
    return request<{ token: string }>("/auth/ws-token", { auth: true });
  },

  /** List organizations (requires auth). */
  async getOrgs(): Promise<{ orgs: OrgResponse[] }> {
    return request<{ orgs: OrgResponse[] }>("/orgs", { auth: true });
  },

  /** Create organization (requires auth). */
  async createOrg(name: string): Promise<{ org: OrgResponse }> {
    return request<{ org: OrgResponse }>("/orgs", {
      method: "POST",
      body: JSON.stringify({ name }),
      auth: true,
    });
  },

  /** List org members (org admin only). Returns email and full_name for display. */
  async getOrgMembers(
    orgId: string
  ): Promise<{
    members: {
      user_id: string;
      email: string | null;
      full_name: string | null;
      role: OrgRole;
      created_at: string;
    }[];
  }> {
    return request(`/orgs/${orgId}/members`, { auth: true });
  },

  /** Add member to org by userId or email (org admin only). */
  async addOrgMember(
    orgId: string,
    userIdOrEmail: string,
    role?: OrgRole,
    options?: { byEmail?: boolean }
  ): Promise<{ member: { user_id: string; role: string } }> {
    const body = options?.byEmail
      ? { email: userIdOrEmail.trim(), role: role ?? "member" }
      : { userId: userIdOrEmail.trim(), role: role ?? "member" };
    return request(`/orgs/${orgId}/members`, {
      method: "POST",
      body: JSON.stringify(body),
      auth: true,
    });
  },

  /** Update org member role (org admin only). */
  async updateOrgMemberRole(orgId: string, userId: string, role: OrgRole): Promise<{ ok: boolean }> {
    return request(`/orgs/${orgId}/members/${userId}`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
      auth: true,
    });
  },

  /** Remove member from org (org admin or self). */
  async removeOrgMember(orgId: string, userId: string): Promise<{ ok: boolean }> {
    return request(`/orgs/${orgId}/members/${userId}`, {
      method: "DELETE",
      auth: true,
    });
  },

  /** Get RingCentral OAuth URL to redirect user (requires auth). */
  async getRingCentralAuthUrl(): Promise<{ authUrl: string }> {
    return request<{ authUrl: string }>("/auth/ringcentral", {
      method: "POST",
      auth: true,
    });
  },

  /**
   * Get RingCentral init URL for redirect flow.
   * Returns backend URL; frontend does window.location.href = url.
   * Backend then redirects to RingCentral OAuth.
   */
  async getRingCentralInitUrl(): Promise<{ url: string }> {
    return request<{ url: string }>("/integrations/ringcentral/init", { auth: true });
  },

  /** Check if RingCentral is connected (requires auth). */
  async getRingCentralStatus(): Promise<{ connected: boolean; expiresAt?: string | null }> {
    return request<{ connected: boolean; expiresAt?: string | null }>(
      "/integrations/ringcentral/status",
      { auth: true }
    );
  },

  /** Get SIP provision for Web Phone SDK (custom widget). Requires RingCentral connected. */
  async getRingCentralSipProvision(): Promise<{ sipInfo: Record<string, unknown>; deviceId?: string }> {
    return request<{ sipInfo: Record<string, unknown>; deviceId?: string }>(
      "/integrations/ringcentral/sip-provision",
      { auth: true }
    );
  },

  /** Disconnect RingCentral (remove stored tokens). Requires auth. */
  async disconnectRingCentral(): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>("/integrations/ringcentral", {
      method: "DELETE",
      auth: true,
    });
  },

  /** Set user platform role (super_admin only). */
  async setUserPlatformRole(userId: string, platformRole: PlatformRole): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/admin/users/${userId}/platform-role`, {
      method: "PATCH",
      body: JSON.stringify({ platformRole }),
      auth: true,
    });
  },

  /** List all users (admin/super_admin). */
  async getAdminUsers(): Promise<{
    users: { id: string; email?: string; full_name?: string; platform_role: PlatformRole; provider?: string; active?: boolean }[];
  }> {
    return request(`/admin/users`, { auth: true });
  },

  /** List all permissions (admin/super_admin). Optional category filter. */
  async getAdminPermissions(category?: string): Promise<AdminPermission[]> {
    const q = category ? `?category=${encodeURIComponent(category)}` : "";
    return request(`/admin/permissions${q}`, { auth: true });
  },

  /** List all roles with their permission keys (admin/super_admin). */
  async getAdminRoles(): Promise<AdminRoleWithPermissions[]> {
    return request(`/admin/roles`, { auth: true });
  },

  /** Create a new permission. */
  async createPermission(data: { key: string; name: string; description?: string; category?: string }): Promise<AdminPermission> {
    return request("/admin/permissions", { method: "POST", body: JSON.stringify(data), auth: true });
  },

  /** Create a new role. */
  async createRole(data: { key: string; name: string; description?: string }): Promise<{ id: string; key: string; name: string; description?: string | null }> {
    return request("/admin/roles", { method: "POST", body: JSON.stringify(data), auth: true });
  },

  /** Assign permissions to a role (replaces existing). */
  async setRolePermissions(roleId: string, permissionIds: string[]): Promise<AdminRoleWithPermissions> {
    return request(`/admin/roles/${roleId}/permissions`, {
      method: "PATCH",
      body: JSON.stringify({ permissionIds }),
      auth: true,
    });
  },

  /** Update a permission (name, description, category). */
  async updatePermission(
    id: string,
    data: { name?: string; description?: string; category?: string }
  ): Promise<AdminPermission> {
    return request(`/admin/permissions/${id}`, { method: "PATCH", body: JSON.stringify(data), auth: true });
  },

  /** Delete a permission. */
  async deletePermission(id: string): Promise<{ ok: boolean }> {
    return request(`/admin/permissions/${id}`, { method: "DELETE", auth: true });
  },

  /** Update a role (name, description). */
  async updateRole(
    id: string,
    data: { name?: string; description?: string }
  ): Promise<{ id: string; key: string; name: string; description?: string | null }> {
    return request(`/admin/roles/${id}`, { method: "PATCH", body: JSON.stringify(data), auth: true });
  },

  /** Delete a role. Cannot delete built-in roles (rep, admin, super_admin). */
  async deleteRole(id: string): Promise<{ ok: boolean }> {
    return request(`/admin/roles/${id}`, { method: "DELETE", auth: true });
  },

  /** Remove user (super_admin only). Deletes user and profile. */
  async removeUser(userId: string): Promise<{ ok: boolean }> {
    return request(`/admin/users/${userId}`, { method: "DELETE", auth: true });
  },

  /** Delete organization (org admin of that org or super_admin). */
  async deleteOrg(orgId: string): Promise<{ ok: boolean }> {
    return request(`/orgs/${orgId}`, { method: "DELETE", auth: true });
  },

  /** Get all settings (profile, notifications, organization, compliance, quality). */
  async getSettings(orgId?: string, targetUserId?: string): Promise<SettingsResponse> {
    const params = new URLSearchParams();
    if (orgId) params.set("orgId", orgId);
    if (targetUserId) params.set("targetUserId", targetUserId);
    const url = params.toString() ? `/settings?${params.toString()}` : "/settings";
    return request<SettingsResponse>(url, { auth: true });
  },

  /** Save settings (profile, notifications, and/or organization/compliance/quality). */
  async saveSettings(payload: SaveSettingsPayload): Promise<SettingsResponse> {
    return request<SettingsResponse>("/settings", {
      method: "PATCH",
      body: JSON.stringify(payload),
      auth: true,
    });
  },

  /** Start a call (creates Call record). */
  async startCall(ringcentralCallId?: string): Promise<{ id: string }> {
    return request<{ id: string }>("/calls/start", {
      method: "POST",
      body: JSON.stringify({ ringcentralCallId: ringcentralCallId ?? undefined }),
      auth: true,
    });
  },

  /**
   * Place a real RingCentral outbound call (RingOut) and create a call record.
   * Rings the user's RingCentral number and the destination, then connects them.
   * Returns the new call id and RingCentral call status.
   * Never call RingCentral from the frontend — always use this backend proxy.
   */
  async startRingOutCall(to: string, from?: string): Promise<{ id: string; ringcentralCallId?: string; status?: string }> {
    return request<{ id: string; ringcentralCallId?: string; status?: string }>("/calls/ring-out", {
      method: "POST",
      body: JSON.stringify({ to: to.trim(), from: from?.trim() || undefined }),
      auth: true,
    });
  },

  /** Get RingOut call status from RingCentral (InProgress, Success, Error, Busy, NoAnswer). */
  async getRingOutStatus(ringoutId: string): Promise<{
    id: string;
    status: string;
    from?: { phoneNumber?: string };
    to?: { phoneNumber?: string };
  }> {
    return request(`/calls/ring-out/status/${encodeURIComponent(ringoutId)}`, { auth: true });
  },

  /** End a call (updates duration, compliance score, and transcript). Violations are saved only via Save Call. */
  async endCall(
    callId: string,
    duration?: number,
    complianceScore?: number,
    transcripts?: Array<{ speaker: string; text: string; timestamp: number }>
  ): Promise<{ id: string }> {
    return request<{ id: string }>(`/calls/${callId}/end`, {
      method: "POST",
      body: JSON.stringify({ duration, complianceScore, transcripts }),
      auth: true,
    });
  },

  async disconnectCall(
    callId: string,
    duration?: number,
    transcripts?: Array<{ speaker: string; text: string; timestamp: number }>
  ): Promise<{ id: string; status: string }> {
    return request<{ id: string; status: string }>(`/calls/${callId}/disconnect`, {
      method: "POST",
      body: JSON.stringify({ duration, transcripts }),
      auth: true,
      keepalive: true,
    });
  },

  async generateAssistantReply(data: {
    query: string;
    callId?: string;
    transcripts?: Array<{ speaker: string; text: string; timestamp: number }>;
  }): Promise<{ text: string }> {
    return request<{ text: string }>("/ai/assistant/respond", {
      method: "POST",
      body: JSON.stringify(data),
      auth: true,
    });
  },

  async getDashboardInsights(): Promise<DashboardAiInsights> {
    return request<DashboardAiInsights>("/ai/dashboard-insights", {
      auth: true,
    });
  },

  /** List calls for current user. Returns paginated shape { data, total, page, limit }; for backward compatibility returns the data array. */
  async getCalls(limit?: number, page = 1): Promise<CallWithTranscripts[]> {
    const params = new URLSearchParams();
    if (limit) params.set("limit", String(limit));
    params.set("page", String(page));
    const url = `/calls?${params.toString()}`;
    const res = await request<{ data: CallWithTranscripts[]; total?: number; page?: number; limit?: number } | CallWithTranscripts[]>(url, { auth: true });
    return Array.isArray(res) ? res : (res.data ?? []);
  },

  /** Today's goals plus org-configured targets and feature toggles. */
  async getTodayGoals(): Promise<TodayGoalsResponse> {
    return request<TodayGoalsResponse>("/calls/stats/today", {
      auth: true,
    });
  },

  /** Get single call with transcripts. */
  async getCall(callId: string): Promise<CallWithTranscripts> {
    return request<CallWithTranscripts>(`/calls/${callId}`, { auth: true });
  },

  /** Get RingCentral recording stream URL for a call (requires ringcentralCallId). */
  getCallRecordingUrl(callId: string): string {
    return `${API_BASE}/calls/${callId}/recording`;
  },

  /** Update call disposition (outcome, notes). Optionally save violations for the call. */
  async updateCall(
    callId: string,
    data: {
      callOutcome?: string | null;
      callNotes?: string | null;
      violations?: Array<{ ruleId: string; violationType?: string }>;
      violationsSource?: "voice" | "simulation";
    }
  ): Promise<CallWithTranscripts> {
    return request<CallWithTranscripts>(`/calls/${callId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
      auth: true,
    });
  },

  /** Compliance rules and violations */
  async getComplianceRules(params?: {
    category?: string;
    severity?: string;
    jurisdiction?: string;
    search?: string;
    active?: boolean;
  }): Promise<{
    rules: ComplianceRule[];
    countsByCategory: { category: string; _count: { id: number } }[];
  }> {
    const sp = new URLSearchParams();
    if (params?.category) sp.set("category", params.category);
    if (params?.severity) sp.set("severity", params.severity);
    if (params?.jurisdiction) sp.set("jurisdiction", params.jurisdiction);
    if (params?.search) sp.set("search", params.search);
    if (params?.active !== undefined) sp.set("active", String(params.active));
    const q = sp.toString();
    return request(`/compliance/rules${q ? `?${q}` : ""}`, { auth: true });
  },
  async createComplianceRule(data: ComplianceRuleCreateInput): Promise<ComplianceRule> {
    return request("/compliance/rules", {
      method: "POST",
      body: JSON.stringify(data),
      auth: true,
    });
  },
  async updateComplianceRule(id: string, data: Partial<ComplianceRuleCreateInput>): Promise<ComplianceRule> {
    return request(`/compliance/rules/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
      auth: true,
    });
  },
  async deleteComplianceRule(id: string): Promise<{ id: string }> {
    return request(`/compliance/rules/${id}`, { method: "DELETE", auth: true });
  },
  async getComplianceViolations(params?: { userId?: string; limit?: number }): Promise<{
    violations: ComplianceViolation[];
    countsByRep: { userId: string; _count: { id: number } }[];
  }> {
    const sp = new URLSearchParams();
    if (params?.userId) sp.set("userId", params.userId);
    if (params?.limit) sp.set("limit", String(params.limit));
    const q = sp.toString();
    return request(`/compliance/violations${q ? `?${q}` : ""}`, { auth: true });
  },
  async verifyViolation(id: string, verified: boolean): Promise<ComplianceViolation> {
    return request(`/compliance/violations/${id}/verify`, {
      method: "PATCH",
      body: JSON.stringify({ verified }),
      auth: true,
    });
  },
  async bulkVerifyViolations(ids: string[], verified: boolean): Promise<{ count: number }> {
    return request("/compliance/violations/bulk-verify", {
      method: "PATCH",
      body: JSON.stringify({ ids, verified }),
      auth: true,
    });
  },
  async simulateComplianceTranscript(
    repTranscript: string,
    customerTranscript: string,
    aiTranscript?: string
  ): Promise<{
    satisfied: Array<{ id: string; name: string; category: string; severity: string }>;
    violated: Array<{ id: string; name: string; category: string; severity: string; matchedIn: string }>;
    score: number;
  }> {
    return request("/compliance/simulate", {
      method: "POST",
      body: JSON.stringify({ repTranscript, customerTranscript, aiTranscript }),
      auth: true,
    });
  },
};

export type ComplianceRule = {
  id: string;
  orgId: string | null;
  name: string;
  description: string | null;
  category: string;
  ruleType: string | null;
  jurisdiction: string | null;
  severity: string;
  detectionPattern: string;
  remediationSteps: string | null;
  active: boolean;
  _count?: { violations: number };
};
export type ComplianceRuleCreateInput = {
  name: string;
  description?: string;
  category: string;
  ruleType?: string;
  jurisdiction?: string;
  severity: string;
  detectionPattern: string;
  remediationSteps?: string;
  active?: boolean;
};
export type ComplianceViolation = {
  id: string;
  callId: string;
  ruleId: string;
  userId: string;
  violationType: string;
  source?: "simulation" | "voice";
  verified: boolean;
  createdAt: string;
  rule: ComplianceRule;
  call: CallWithTranscripts;
  repName?: string;
  repEmail?: string;
};

export type CallComplianceResult = {
  satisfied: Array<{ id: string; name: string; category: string; severity: string }>;
  violated: Array<{ id: string; name: string; category: string; severity: string; matchedIn: string }>;
  score: number;
};

export type TodayGoalsResponse = {
  calls: number;
  connects: number;
  qualified: number;
  booked: number;
  targets: {
    calls: number;
    connects: number;
    qualified: number;
    booked: number;
  };
  bookingsEnabled: boolean;
};

export type DashboardAiInsights = {
  leadIntelligence: {
    headline: string;
    summary: string;
    action: string;
  };
  recommendations: string[];
  skills: Array<{
    id: string;
    label: string;
    score: number;
  }>;
  metrics: {
    followUpsDue: number;
    highIntentLeads: number;
    averageCompliance: number;
  };
  analyzedCalls: number;
};

export type CallWithTranscripts = {
  id: string;
  userId: string;
  organizationId: string | null;
  ringcentralCallId: string | null;
  status: string;
  startedAt: string;
  endedAt: string | null;
  duration: number | null;
  complianceScore: number | null;
  callOutcome: string | null;
  callNotes: string | null;
  recordingUrl: string | null;
  transcripts: { id: string; speaker: string; text: string; timestamp: string }[];
  violations?: Array<{
    id: string;
    violationType: string;
    rule?: { name: string; severity: string };
  }>;
  compliance?: CallComplianceResult;
  /** Present when listing as admin/super_admin (rep info for each call). */
  user?: { id: string; fullName: string | null; email: string | null };
};

export type SettingsResponse = {
  profile: { fullName: string | null; timezone: string; currency: string; avatarUrl: string | null };
  notifications: {
    emailAlerts: boolean;
    flaggedCalls: boolean;
    dailyDigest: boolean;
    weeklyReport: boolean;
  };
  organization: {
    id: string;
    name: string;
    industry: string;
    companySize: string;
  } | null;
  compliance: {
    autoReview: boolean;
    requireDisclosure: boolean;
    autoFlagThreshold: number;
  } | null;
  quality: {
    minQaScore: number;
    autoApproveThreshold: number;
    enableEscalation: boolean;
  } | null;
  performance: {
    callsGoal: number;
    connectsGoal: number;
    qualifiedGoal: number;
    bookedGoal: number;
    bookingsEnabled: boolean;
  } | null;
  performanceScope?: "org" | "user";
  targetUserId?: string | null;
  orgId: string | null;
};

export type SaveSettingsPayload = {
  profile?: { fullName?: string; timezone?: string; currency?: string; avatarUrl?: string | null };
  notifications?: {
    emailAlerts?: boolean;
    flaggedCalls?: boolean;
    dailyDigest?: boolean;
    weeklyReport?: boolean;
  };
  organization?: { orgId: string; name?: string; industry?: string; companySize?: string };
  targetUserId?: string;
  compliance?: { autoReview?: boolean; requireDisclosure?: boolean; autoFlagThreshold?: number };
  quality?: { minQaScore?: number; autoApproveThreshold?: number; enableEscalation?: boolean };
  performance?: {
    callsGoal?: number;
    connectsGoal?: number;
    qualifiedGoal?: number;
    bookedGoal?: number;
    bookingsEnabled?: boolean;
  };
};
