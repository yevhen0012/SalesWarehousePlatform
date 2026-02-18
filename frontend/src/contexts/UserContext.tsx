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
  loading: boolean;
  refetch: () => Promise<void>;
  /** Fetches fresh user/role without setting loading—for per-route role checks */
  refreshRole: () => Promise<PlatformRole>;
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

  /** Fetches fresh user/role without setting loading—for per-route role checks after admin changes */
  const refreshRole = useCallback(async (): Promise<PlatformRole> => {
    try {
      const res = await api.getMe();
      setData(res);
      return res?.user?.platformRole ?? "rep";
    } catch {
      setData({ user: null, orgs: [] });
      return "rep";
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
