"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { getDashboardRedirectForRole } from "@/lib/roles";
import { api, notifyLoginSuccess, setToken } from "@/lib/api";

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");

  useEffect(() => {
    const userParam = searchParams.get("user");
    const tokenParam = searchParams.get("token");

    // Google (or other) callback: backend sets cookie, redirects with ?user= (and optionally ?token= for legacy)
    if (userParam) {
      try {
        const user = JSON.parse(decodeURIComponent(userParam)) as { id: string; email?: string; platformRole?: "rep" | "admin" | "super_admin" };
        if (tokenParam) {
          try {
            setToken(decodeURIComponent(tokenParam));
          } catch {
            // ignore malformed token param
          }
        }
        notifyLoginSuccess();
        queueMicrotask(() => setStatus("success"));
        router.replace(user.platformRole ? getDashboardRedirectForRole(user.platformRole) : "/dashboard");
      } catch {
        queueMicrotask(() => setStatus("error"));
        toast.error("Invalid callback data");
      }
      return;
    }

    // Supabase: magic link (signup via signInWithOtp) or password recovery
    if (typeof window !== "undefined" && window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = hashParams.get("access_token");
      const type = hashParams.get("type");
      if (type === "recovery") {
        router.replace("/auth/reset-password" + window.location.hash);
        return;
      }
      if (accessToken && (type === "magiclink" || type === "email")) {
        api
          .exchangeSupabaseSession(accessToken)
          .then((res) => {
            if (res.token) {
              setToken(res.token);
            }
            if (res.user) notifyLoginSuccess();
            setStatus("success");
            router.replace(getDashboardRedirectForRole(res.user.platformRole));
          })
          .catch(() => {
            setStatus("error");
            toast.error("Sign-up link invalid or expired");
          });
        return;
      }
    }

    queueMicrotask(() => setStatus("error"));
    toast.error("Missing callback data");
  }, [searchParams, router]);

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <p className="text-text-muted">Signing you in…</p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas p-4">
        <p className="text-center text-accent-red">Something went wrong.</p>
        <a
          href="/login"
          className="rounded-lg bg-elevated px-4 py-2 text-sm font-medium text-text-primary hover:bg-subtle"
        >
          Back to sign in
        </a>
      </div>
    );
  }

  return null;
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas">
          <p className="text-text-muted">Signing you in…</p>
        </div>
      }
    >
      <AuthCallbackContent />
    </Suspense>
  );
}
