"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Rep Portal home is now the main Dashboard. Redirect so old links still work. */
export default function RepPortalPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/dashboard");
  }, [router]);
  return (
    <div className="flex min-h-[200px] items-center justify-center">
      <p className="text-sm text-text-muted">Redirecting to Dashboard…</p>
    </div>
  );
}
