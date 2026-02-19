"use client";

import { type ReactNode, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useUser } from "@/contexts/UserContext";
import { canAccessPath, getDashboardRedirectForRole } from "@/lib/roles";

export function RoleRouteGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { platformRole, permissions, loading, refreshRole } = useUser();

  useEffect(() => {
    if (loading) return;
    if (!pathname?.startsWith("/dashboard")) return;

    const check = async () => {
      const { role, permissions } = await refreshRole();
      if (!canAccessPath(pathname, role, permissions)) {
        router.replace(getDashboardRedirectForRole(role));
      }
    };

    check();
  }, [pathname, loading, router, refreshRole]);

  return <>{children}</>;
}
