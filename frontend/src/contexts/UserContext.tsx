"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, type MeResponse, type PlatformRole } from "@/lib/api";

type UserContextValue = {
  user: MeResponse["user"];
  orgs: MeResponse["orgs"];
  platformRole: PlatformRole;
  /** Permission keys for this user's role (expandable RBAC). */
  permissions: string[];
  loading: boolean;
  refetch: () => Promise<void>;
  /** Fetches fresh user/role/permissions without setting loading—for per-route checks */
  refreshRole: () => Promise<{ role: PlatformRole; permissions: string[] }>;
};

const UserContext = createContext<UserContextValue | null>(null);

export function UserProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<MeResponse>({
    user: null,
    orgs: [],
  });
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getMe();
      setData(res);
    } catch {
      // 401 / session invalid (e.g. DB reset) — clearAuthState already ran in api.request
      setData({ user: null, orgs: [] });
    } finally {
      setLoading(false);
    }
  }, []);

  /** Fetches fresh user/role/permissions without setting loading—for per-route checks after admin changes */
  const refreshRole = useCallback(async (): Promise<{ role: PlatformRole; permissions: string[] }> => {
    try {
      const res = await api.getMe();
      setData(res);
      return {
        role: res?.user?.platformRole ?? "rep",
        permissions: res?.user?.permissions ?? [],
      };
    } catch {
      setData({ user: null, orgs: [] });
      return { role: "rep", permissions: [] };
    }
  }, []);

  // React to auth:session-lost (logout, 401) so UI clears immediately
  useEffect(() => {
    function onSessionLost() {
      setData({ user: null, orgs: [] });
      setLoading(false);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("auth:session-lost", onSessionLost);
      return () => window.removeEventListener("auth:session-lost", onSessionLost);
    }
  }, []);

  // React to auth:login-success so UserContext refetches with new token (fixes stale role after logout→login)
  useEffect(() => {
    function onLoginSuccess() {
      refetch();
    }
    if (typeof window !== "undefined") {
      window.addEventListener("auth:login-success", onLoginSuccess);
      return () => window.removeEventListener("auth:login-success", onLoginSuccess);
    }
  }, [refetch]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const value = useMemo<UserContextValue>(
    () => ({
      user: data.user,
      orgs: data.orgs,
      platformRole: data.user?.platformRole ?? "rep",
      permissions: data.user?.permissions ?? [],
      loading,
      refetch,
      refreshRole,
    }),
    [data, loading, refetch, refreshRole]
  );

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser() {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error("useUser must be used within UserProvider");
  return ctx;
}
