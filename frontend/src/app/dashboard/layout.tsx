"use client";

import { type ReactNode, useState, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { Menu, Bell, ChevronRight } from "lucide-react";
import { DashboardSidebar } from "@/components/dashboard/DashboardSidebar";
import { DashboardAuthGuard } from "@/components/dashboard/DashboardAuthGuard";
import { RoleRouteGuard } from "@/components/dashboard/RoleRouteGuard";
import { useUser } from "@/contexts/UserContext";

function getBreadcrumbs(pathname: string): { label: string; href?: string }[] {
  const segments = pathname.replace("/dashboard", "").split("/").filter(Boolean);
  if (segments.length === 0) return [{ label: "Dashboard" }];

  const labels: Record<string, string> = {
    "rep-portal": "Rep Portal",
    "call-center": "Call Center",
    compliance: "Compliance",
    campaigns: "Campaigns",
    analytics: "Analytics",
    training: "Training",
    settings: "Settings",
    management: "Management",
    "knowledge-base": "Knowledge Base",
    "command-center": "Command Center",
    metrics: "Metrics",
    talent: "Talent",
    clients: "Clients",
    "quote-approvals": "Quote Approvals",
    "ai-coaching": "AI Coaching",
    "ai-lead": "AI Lead",
    "quality-assurance": "Quality Assurance",
    "social-feed": "Social Feed",
    dialer: "Dialer",
    rules: "Rules",
    violations: "Violations",
    "tpi-dnc": "TPI & DNC",
    live: "Live",
    outbound: "Outbound",
    inbound: "Inbound",
    sales: "Sales",
    "rep-performance": "Rep Performance",
    modules: "Modules",
    onboarding: "Onboarding",
    "skill-development": "Skill Development",
    monitor: "Monitor",
    "surge-pricing": "Surge Pricing",
    "ai-assignments": "AI Assignments",
    admin: "Admin",
    users: "Users",
    orgs: "Organisations",
  };

  return segments.map((seg, i) => ({
    label: labels[seg] || seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, " "),
    href: i < segments.length - 1 ? `/dashboard/${segments.slice(0, i + 1).join("/")}` : undefined,
  }));
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const { user, orgs } = useUser();
  const breadcrumbs = getBreadcrumbs(pathname);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [pathname]);

  const orgName = orgs?.[0]?.name;

  return (
    <DashboardAuthGuard>
      <RoleRouteGuard>
      <div className="flex h-screen min-h-0 overflow-hidden bg-canvas">
        {/* Mobile header */}
        <header className="fixed left-0 right-0 top-0 z-40 flex h-[52px] shrink-0 items-center gap-3 border-b border-border-default bg-surface px-4 md:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-subtle hover:text-text-secondary"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Image
            src="/mvplogo.jpg"
            alt="SWP OS"
            width={28}
            height={28}
            className="h-7 w-7 shrink-0 rounded object-cover"
          />
          <span className="truncate font-display text-sm font-semibold text-text-primary">SWP OS</span>
        </header>

        {/* Mobile backdrop */}
        {mobileMenuOpen && (
          <button
            type="button"
            aria-label="Close menu"
            className="fixed inset-0 z-40 bg-black/60 md:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        <DashboardSidebar
          mobileOpen={mobileMenuOpen}
          onMobileClose={() => setMobileMenuOpen(false)}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden pt-[52px] md:pt-0">
          {/* Top Header Bar — 52px */}
          <header className="hidden h-[52px] shrink-0 items-center justify-between border-b border-border-default bg-surface px-6 md:flex">
            {/* Breadcrumbs */}
            <nav className="flex items-center gap-1.5 text-sm" aria-label="Breadcrumb">
              {breadcrumbs.map((crumb, i) => (
                <span key={i} className="flex items-center gap-1.5">
                  {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-text-disabled" />}
                  {crumb.href ? (
                    <a href={crumb.href} className="font-medium text-text-muted hover:text-text-secondary transition-colors duration-150">
                      {crumb.label}
                    </a>
                  ) : (
                    <span className="font-medium text-text-primary">{crumb.label}</span>
                  )}
                </span>
              ))}
            </nav>

            {/* Right side */}
            <div className="flex items-center gap-3">
              {orgName && (
                <span className="rounded-md border border-border-default bg-canvas px-2.5 py-1 text-[11px] font-medium text-text-muted">
                  {orgName}
                </span>
              )}
              <button
                type="button"
                className="relative flex h-8 w-8 items-center justify-center rounded-md text-text-muted hover:bg-subtle hover:text-text-secondary transition-colors duration-150"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
              </button>
              <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-md bg-subtle text-[11px] font-semibold text-text-primary">
                {user?.avatarUrl ? (
                  <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  (user?.fullName || user?.email)?.slice(0, 1).toUpperCase() ?? "?"
                )}
              </div>
            </div>
          </header>

          <main ref={mainRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
            {children}
          </main>
        </div>
      </div>
      </RoleRouteGuard>
    </DashboardAuthGuard>
  );
}
