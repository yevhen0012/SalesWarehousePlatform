"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Check, Loader2 } from "lucide-react";
import { AuthCard } from "@/components/ui/AuthCard";
import { useUser } from "@/contexts/UserContext";
import { clearAllCaches } from "@/lib/api";

export default function AccessRequestedPage() {
  const router = useRouter();
  const { user, loading, refetch } = useUser();
  const [refetchDone, setRefetchDone] = useState(false);

  // Refetch on mount so we pick up the session (cookie set by verify-email)
  useEffect(() => {
    refetch().finally(() => setRefetchDone(true));
  }, [refetch]);

  useEffect(() => {
    if (loading && !refetchDone) return;
    if (!user && refetchDone) router.replace("/login");
  }, [user, loading, refetchDone, router]);

  if (loading || !user) {
    const waitingForRefetch = !refetchDone;
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <div className="flex flex-col items-center gap-3 text-text-muted">
          <Loader2 className="h-8 w-8 animate-spin" />
          <span className="text-sm">{waitingForRefetch ? "Loading…" : "Redirecting…"}</span>
        </div>
      </div>
    );
  }

  function handleSwitchAccount() {
    clearAllCaches();
    router.replace("/login");
  }

  return (
    <AuthCard>
      <div className="flex flex-col gap-6 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-2 border-accent-amber bg-surface">
          <Lock className="h-7 w-7 text-accent-amber" strokeWidth={1.5} />
        </div>

        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Access requested
          </h1>
          <p className="mt-2 text-base text-text-muted">
            Your access request has been submitted successfully.
          </p>
        </div>

        <div
          className="w-full rounded-lg border border-accent-green/30 bg-accent-green/10 px-4 py-4 text-left"
          role="status"
        >
          <div className="flex gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-green/20">
              <Check className="h-4 w-4 text-accent-green" strokeWidth={2.5} />
            </div>
            <div>
              <p className="font-bold text-text-primary">
                Request submitted successfully!
              </p>
              <p className="mt-0.5 text-sm text-text-secondary">
                You&apos;ll receive an email when the app admin approves your request.
              </p>
            </div>
          </div>
        </div>

        {user?.email && (
          <p className="text-sm text-text-muted">
            You&apos;re logged in as {user.email}
          </p>
        )}
        <button
          type="button"
          onClick={handleSwitchAccount}
          className="text-sm font-medium text-accent-blue underline underline-offset-2 hover:text-accent-blue-light"
        >
          Switch account
        </button>
      </div>
    </AuthCard>
  );
}
