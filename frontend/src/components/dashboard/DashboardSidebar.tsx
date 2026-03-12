"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BarChart2,
  Users,
  Building2,
  FileCheck,
  Megaphone,
  Phone,
  Brain,
  Bolt,
  ChevronDown,
  ChevronUp,
  LogOut,
  ShieldCheck,
  GraduationCap,
  Settings,
  ClipboardList,
  MessageCircle,
  Search,
  Briefcase,
  List,
  Monitor,
  PhoneOutgoing,
  PhoneIncoming,
  PhoneCall,
  BookOpen,
  Award,
  CheckCircle,
  TrendingUp,
  Activity,
  Share2,
  AlertTriangle,
  X,
  UserCog,
  PanelLeftClose,
  PanelLeftOpen,
  Lock,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useUser } from "@/contexts/UserContext";
import { cn } from "@/lib/utils";
import { hasPlatformRole, getPlatformRoleLabel, hasPermission, getPermissionForPath } from "@/lib/roles";
import { clearAllCaches, type PlatformRole } from "@/lib/api";

type SubNavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }> };
type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  subItems: SubNavItem[];
  minRole?: PlatformRole;
  section?: string;
};

const talentSubNav: SubNavItem[] = [
  { href: "/dashboard/talent/application", label: "Application Process", icon: ClipboardList },
  { href: "/dashboard/talent/screening", label: "AI Language Screening", icon: MessageCircle },
  { href: "/dashboard/talent/sourcing", label: "AI Candidate Sourcing", icon: Search },
  { href: "/dashboard/talent/candidates", label: "Candidates", icon: Briefcase },
  { href: "/dashboard/talent/active-reps", label: "Active Reps", icon: Users },
  { href: "/dashboard/talent/screening-list", label: "Screening", icon: Search },
];

const campaignsSubNav: SubNavItem[] = [
  { href: "/dashboard/campaigns", label: "All Campaigns", icon: List },
  { href: "/dashboard/campaigns/monitor", label: "Campaign Monitor", icon: Monitor },
  { href: "/dashboard/campaigns/surge-pricing", label: "Surge Pricing", icon: Megaphone },
  { href: "/dashboard/campaigns/ai-assignments", label: "AI Assignments", icon: Brain },
];

const callCenterSubNav: SubNavItem[] = [
  { href: "/dashboard/call-center/outbound", label: "Outbound Calls", icon: PhoneOutgoing },
  { href: "/dashboard/call-center/inbound", label: "Inbound Center", icon: PhoneIncoming },
];

const trainingSubNav: SubNavItem[] = [
  { href: "/dashboard/training/modules", label: "Training Modules", icon: BookOpen },
  { href: "/dashboard/training/onboarding", label: "Onboarding Admin", icon: ClipboardList },
  { href: "/dashboard/training/skill-development", label: "Skill Development", icon: Award },
];

const complianceSubNav: SubNavItem[] = [
  { href: "/dashboard/compliance", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/compliance/rules", label: "Rules", icon: ShieldCheck },
  { href: "/dashboard/compliance/violations", label: "Violations", icon: AlertTriangle },
  { href: "/dashboard/compliance/tpi-dnc", label: "TPI & DNC Checker", icon: CheckCircle },
];

const analyticsSubNav: SubNavItem[] = [
  { href: "/dashboard/analytics", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/analytics/sales", label: "Sales Analytics", icon: TrendingUp },
  { href: "/dashboard/analytics/rep-performance", label: "Rep Performance", icon: Activity },
];

const mainNav: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, subItems: [], minRole: "rep", section: "OPERATIONS" },
  { href: "/dashboard/rep-portal", label: "Rep Portal", icon: Phone, subItems: [], minRole: "rep", section: "OPERATIONS" },
  { href: "/dashboard/call-center", label: "Call Center", icon: PhoneCall, subItems: callCenterSubNav, minRole: "rep", section: "OPERATIONS" },
  { href: "/dashboard/compliance", label: "Compliance", icon: ShieldCheck, subItems: complianceSubNav, minRole: "admin", section: "COMPLIANCE" },
  { href: "/dashboard/campaigns", label: "Campaigns", icon: Megaphone, subItems: campaignsSubNav, minRole: "admin", section: "MANAGEMENT" },
  { href: "/dashboard/command-center", label: "Command Center", icon: Monitor, subItems: [], minRole: "admin", section: "MANAGEMENT" },
  { href: "/dashboard/metrics", label: "Business Metrics", icon: BarChart2, subItems: [], minRole: "admin", section: "MANAGEMENT" },
  { href: "/dashboard/talent", label: "Talent", icon: Users, subItems: talentSubNav, minRole: "admin", section: "MANAGEMENT" },
  { href: "/dashboard/clients", label: "Clients", icon: Building2, subItems: [], minRole: "admin", section: "MANAGEMENT" },
  { href: "/dashboard/quote-approvals", label: "Quote Approvals", icon: FileCheck, subItems: [], minRole: "admin", section: "MANAGEMENT" },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart2, subItems: analyticsSubNav, minRole: "admin", section: "ANALYTICS" },
  { href: "/dashboard/ai-coaching", label: "AI Coaching", icon: Brain, subItems: [], minRole: "admin", section: "ANALYTICS" },
  { href: "/dashboard/ai-lead", label: "AI Lead", icon: Bolt, subItems: [], minRole: "admin", section: "ANALYTICS" },
  { href: "/dashboard/quality-assurance", label: "QA", icon: ShieldCheck, subItems: [], minRole: "admin", section: "ANALYTICS" },
  { href: "/dashboard/training", label: "Training", icon: GraduationCap, subItems: trainingSubNav, minRole: "admin", section: "RESOURCES" },
  { href: "/dashboard/knowledge-base", label: "Knowledge Base", icon: BookOpen, subItems: [], minRole: "admin", section: "RESOURCES" },
  { href: "/dashboard/social-feed", label: "Social Feed", icon: Share2, subItems: [], minRole: "admin", section: "RESOURCES" },
  { href: "/dashboard/management", label: "Management", icon: UserCog, subItems: [], minRole: "admin", section: "ADMIN" },
  { href: "/dashboard/settings", label: "Settings", icon: Settings, subItems: [], minRole: "rep", section: "ADMIN" },
];

type DashboardSidebarProps = {
  mobileOpen?: boolean;
  onMobileClose?: () => void;
};

const SIDEBAR_COLLAPSED_KEY = "dashboard-sidebar-collapsed";

export function DashboardSidebar({ mobileOpen = false, onMobileClose }: DashboardSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, platformRole, permissions, orgs } = useUser();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (stored === "true") setCollapsed(true);
    } catch {}
  }, []);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    Talent: false,
    Campaigns: false,
    "Call Center": false,
    Training: false,
    Compliance: false,
    Analytics: false,
  });

  useEffect(() => {
    const parent = mainNav.find(
      (item) =>
        item.subItems.length > 0 &&
        (pathname === item.href || item.subItems.some((s) => pathname === s.href || pathname.startsWith(s.href + "/")))
    );
    if (parent) {
      setExpanded((prev) => (prev[parent.label] ? prev : { ...prev, [parent.label]: true }));
    }
  }, [pathname]);

  function handleLogout() {
    clearAllCaches();
  }

  const toggle = (e: React.MouseEvent, label: string) => {
    e.preventDefault();
    e.stopPropagation();
    setExpanded((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {}
      return next;
    });
  }

  const displayName =
    (user?.fullName?.trim() ||
      user?.email?.slice(0, user.email.indexOf("@")).replace(/[._-]/g, " ").toUpperCase()) ??
    "USER";

  const onMobileCloseRef = useRef(onMobileClose);
  onMobileCloseRef.current = onMobileClose;

  useEffect(() => {
    onMobileCloseRef.current?.();
  }, [pathname]);

  const filteredNav = mainNav.filter((item) => {
    const perm = getPermissionForPath(item.href);
    const minRole = item.minRole ?? "rep";
    const hasRole = hasPlatformRole(platformRole ?? null, minRole);
    if (perm && permissions?.length) return hasPermission(permissions, perm) || hasRole;
    return hasRole;
  });

  // Group by section
  const sections: { label: string; items: typeof filteredNav }[] = [];
  let currentSection = "";
  for (const item of filteredNav) {
    const sec = item.section ?? "";
    if (sec !== currentSection) {
      currentSection = sec;
      sections.push({ label: sec, items: [] });
    }
    sections[sections.length - 1].items.push(item);
  }

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-50 flex h-screen shrink-0 flex-col border-r border-border-default bg-sidebar-bg",
        "transition-[width,transform] duration-200 ease-out",
        "md:relative md:sticky md:top-0 md:max-w-none",
        "-translate-x-full md:translate-x-0",
        "w-[220px] max-w-[85vw] md:w-[220px]",
        collapsed && "md:w-14"
      )}
      aria-hidden={!mobileOpen}
    >
      {/* Logo area — 56px tall */}
      <div
        className={cn(
          "relative flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border-default px-3",
          collapsed && "md:justify-center md:px-0"
        )}
      >
        <div className={cn("flex min-w-0 items-center gap-2.5", collapsed && "md:flex-none")}>
          <Image
            src="/mvplogo.jpg"
            alt="SWP OS"
            width={28}
            height={28}
            className="h-7 w-7 shrink-0 rounded object-cover"
          />
          {!collapsed && (
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-semibold text-text-primary">SWP OS</span>
              <span className="rounded bg-accent-blue/20 px-1.5 py-0.5 text-[10px] font-medium text-accent-blue-light">
                Beta
              </span>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onMobileClose}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-sidebar-hover hover:text-text-secondary md:hidden"
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={toggleCollapsed}
          className={cn(
            "hidden h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-sidebar-hover hover:text-text-secondary transition-colors duration-150 md:flex",
            collapsed && "md:absolute md:left-1/2 md:-translate-x-1/2"
          )}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3">
        {sections.map((section, sectionIdx) => (
          <div key={section.label || sectionIdx}>
            {/* Section divider with label */}
            {!collapsed && section.label && sectionIdx > 0 && (
              <div className="mx-3 mb-1.5 mt-4 flex items-center gap-2">
                <div className="h-px flex-1 bg-border-default" />
                <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-text-disabled select-none">
                  {section.label}
                </span>
                <div className="h-px flex-1 bg-border-default" />
              </div>
            )}
            {collapsed && sectionIdx > 0 && (
              <div className="mx-2 my-2 h-px bg-border-default" />
            )}
            <ul className="space-y-0.5 px-2">
              {section.items.map((item) => {
                const hasSub = item.subItems.length > 0;
                const isOpen = expanded[item.label];
                const isActive = hasSub
                  ? pathname === item.href || pathname.startsWith(item.href + "/")
                  : pathname === item.href;

                return (
                  <li key={item.label + item.href}>
                    {hasSub && !collapsed ? (
                      <>
                        <button
                          type="button"
                          onClick={(e) => toggle(e, item.label)}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 rounded-lg px-3 text-xs font-medium transition-colors duration-150",
                            isActive
                              ? "border-l-2 border-accent-blue bg-sidebar-active text-text-primary"
                              : "text-text-secondary hover:bg-sidebar-hover hover:text-text-primary"
                          )}
                          style={{ height: 36, borderRadius: 8 }}
                        >
                          <span className="flex items-center gap-2.5">
                            <item.icon className="h-4 w-4 shrink-0" />
                            <span className="tracking-[0.04em]">{item.label}</span>
                          </span>
                          {isOpen ? (
                            <ChevronUp className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                          )}
                        </button>
                        {isOpen && (
                          <ul className="ml-[18px] mt-0.5 space-y-0.5 border-l border-border-default pl-2.5">
                            {item.subItems.map((sub, idx) => (
                              <li key={`${sub.href}-${sub.label}-${idx}`}>
                                <Link
                                  href={sub.href}
                                  className={cn(
                                    "flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors duration-150",
                                    pathname === sub.href
                                      ? "bg-sidebar-active text-text-primary"
                                      : "text-text-muted hover:bg-sidebar-hover hover:text-text-secondary"
                                  )}
                                >
                                  {sub.icon ? <sub.icon className="h-3.5 w-3.5 shrink-0" /> : null}
                                  {sub.label}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </>
                    ) : (
                      <Link
                        href={item.href}
                        className={cn(
                          "flex items-center gap-2.5 rounded-lg px-3 text-xs font-medium transition-colors duration-150",
                          collapsed && "md:justify-center md:px-0",
                          isActive
                            ? "border-l-2 border-accent-blue bg-sidebar-active text-text-primary"
                            : "text-text-secondary hover:bg-sidebar-hover hover:text-text-primary"
                        )}
                        style={{ height: 36, borderRadius: 8 }}
                        title={collapsed ? item.label : undefined}
                      >
                        <item.icon className="h-4 w-4 shrink-0" />
                        {!collapsed && (
                          <span className="tracking-[0.04em]">{item.label}</span>
                        )}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* User section */}
      <div className={cn("shrink-0 border-t border-border-default p-2.5", collapsed && "md:flex md:justify-center md:px-1")}>
        <div className={cn("flex items-center gap-2.5 rounded-lg px-2.5 py-2", collapsed && "md:justify-center md:px-0")}>
          <div
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-subtle text-[11px] font-semibold text-text-primary"
            )}
          >
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              (user?.fullName || user?.email)?.slice(0, 1).toUpperCase() ?? "?"
            )}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-text-primary">
                {displayName}
              </p>
              <p className="truncate text-[10px] text-text-muted">{user?.email ?? "—"}</p>
              {platformRole && (
                <span className="mt-0.5 inline-block rounded bg-subtle px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-text-muted">
                  {getPlatformRoleLabel(platformRole, true)}
                </span>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="shrink-0 rounded-md p-1.5 text-text-muted hover:bg-sidebar-hover hover:text-accent-red transition-colors duration-150"
            aria-label="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
