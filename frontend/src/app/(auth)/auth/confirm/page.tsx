"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Loader2 } from "lucide-react";
import { AuthCard } from "@/components/ui/AuthCard";
import { LogoBadge } from "@/components/auth/LogoBadge";
import { api, notifyLoginSuccess } from "@/lib/api";

export default function ConfirmEmailPage() {
  const router = useRouter();
  const [status, setStatus] = useState<"loading" | "verified" | "error">("loading");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = hashParams.get("access_token");
    const type = hashParams.get("type");
    const isValidMagicLink = accessToken && (type === "magiclink" || type === "email");

    if (isValidMagicLink) {
      api
        .exchangeSupabaseSession(accessToken)
        .then((res) => {
          if (res.user) notifyLoginSuccess();
          setStatus("verified");
          window.history.replaceState(null, "", window.location.pathname);
          setTimeout(() => router.replace("/dashboard"), 2000);
        })
        .catch(() => queueMicrotask(() => setStatus("error")));
    } else {
      queueMicrotask(() => setStatus("error"));
    }
  }, [router]);

  if (status === "verified") {
    return (
      <AuthCard>
        <div className="flex flex-col gap-6 text-center">
          <LogoBadge title="MVP" />
          <div className="flex justify-center">
            <CheckCircle2 className="h-16 w-16 text-accent-green" />
          </div>
          <h1 className="text-2xl font-bold text-text-primary">Email verified</h1>
          <p className="text-text-muted">Redirecting you to the dashboard…</p>
          <div className="flex justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-text-disabled" />
          </div>
        </div>
      </AuthCard>
    );
  }

  if (status === "error") {
    return (
      <AuthCard>
        <div className="flex flex-col gap-6 text-center">
          <LogoBadge title="MVP" />
          <h1 className="text-2xl font-bold text-text-primary">Link invalid or expired</h1>
          <p className="text-text-muted">
            This confirmation link may have expired. Try signing in or request a new link.
          </p>
          <Link
            href="/login"
            className="rounded-lg bg-elevated px-4 py-3 text-center text-sm font-medium text-text-primary hover:bg-subtle"
          >
            Go to sign in
          </Link>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <div className="flex flex-col gap-6 text-center">
        <LogoBadge title="MVP" />
        <div className="flex justify-center">
          <Loader2 className="h-10 w-10 animate-spin text-text-disabled" />
        </div>
        <p className="text-text-muted">Verifying your email…</p>
      </div>
    </AuthCard>
  );
}
