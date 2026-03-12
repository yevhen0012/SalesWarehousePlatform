"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { getDashboardRedirectForRole } from "@/lib/roles";
import { api, notifyLoginSuccess, type ApiError } from "@/lib/api";

function GoogleCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get("code");
    if (!code) {
      const msg = "Missing authorization code";
      queueMicrotask(() => {
        setStatus("error");
        setError(msg);
      });
      toast.error(msg);
      return;
    }
    const redirectUri =
      typeof window !== "undefined" ? `${window.location.origin}/auth/google/callback` : undefined;
    api
      .exchangeGoogleCode(code, redirectUri)
      .then((res) => {
        if (res.user) {
          notifyLoginSuccess();
        }
        setStatus("success");
        router.replace(getDashboardRedirectForRole(res.user.platformRole));
      })
      .catch((err: ApiError) => {
        setStatus("error");
        const msg = err.message ?? "Google sign in failed";
        setError(msg);
        toast.error(msg);
      });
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
        <p className="text-center text-accent-red">{error}</p>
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

export default function GoogleCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas">
          <p className="text-text-muted">Signing you in…</p>
        </div>
      }
    >
      <GoogleCallbackContent />
    </Suspense>
  );
}
