"use client";

import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";

/** GitHub OAuth is not implemented in this backend. Redirect to login with message. */
function GithubCallbackContent() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/login?error=GitHub+sign-in+is+not+configured");
  }, [router]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas">
      <p className="text-text-muted">GitHub sign-in is not configured. Redirecting to login…</p>
    </div>
  );
}

export default function GithubCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas">
          <p className="text-text-muted">Signing you in…</p>
        </div>
      }
    >
      <GithubCallbackContent />
    </Suspense>
  );
}
