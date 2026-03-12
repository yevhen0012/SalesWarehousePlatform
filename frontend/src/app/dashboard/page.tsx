"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  Phone,
  Target,
  Brain,
  User,
  Rocket,
  Search,
  Shield,
  CheckSquare,
  Scale,
  BookOpen,
  MessageSquare,
  Lightbulb,
  Clock,
  TrendingUp,
  Award,
  Sparkles,
  PhoneCall,
  Users,
  Calendar,
  AlertTriangle,
} from "lucide-react";
import { useUser } from "@/contexts/UserContext";
import { Button } from "@/components/ui/Button";
import { CallLogsSection } from "@/components/dashboard/CallLogsSection";
import { api, type DashboardAiInsights, type TodayGoalsResponse } from "@/lib/api";
import { toast } from "sonner";

const SKILLS = [
  { id: "opening", label: "Opening", icon: Rocket, color: "text-accent-red" },
  { id: "discovery", label: "Discovery", icon: Search, color: "text-text-muted" },
  { id: "objection", label: "Objection Handling", icon: Shield, color: "text-accent-red" },
  { id: "closing", label: "Closing", icon: CheckSquare, color: "text-accent-green" },
  { id: "compliance", label: "Compliance", icon: Scale, color: "text-text-muted" },
  { id: "product", label: "Product Knowledge", icon: BookOpen, color: "text-accent-green" },
  { id: "communication", label: "Communication", icon: MessageSquare, color: "text-text-muted" },
  { id: "listening", label: "Active Listening", icon: Lightbulb, color: "text-accent-amber" },
];

const DEFAULT_DASHBOARD_INSIGHTS: DashboardAiInsights = {
  leadIntelligence: {
    headline: "No AI insights yet",
    summary: "Complete a few calls and the dashboard will start surfacing conversation intelligence, coaching, and next-step prompts.",
    action: "Use the dialer to generate your first live AI signals.",
  },
  recommendations: [
    "Start a live call to generate transcript-driven coaching.",
    "Use the AI assistant during calls so responses also enter the shared transcript.",
    "Return here after a few calls to see skill scores and high-intent signals.",
  ],
  skills: SKILLS.map((skill) => ({ id: skill.id, label: skill.label, score: 0 })),
  metrics: {
    followUpsDue: 0,
    highIntentLeads: 0,
    averageCompliance: 0,
  },
  analyzedCalls: 0,
};

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good Morning";
  if (h < 17) return "Good Afternoon";
  return "Good Evening";
}

function displayName(fullName: string | null | undefined, email: string | undefined): string {
  if (fullName?.trim()) return fullName.trim().toUpperCase();
  if (email) return email.slice(0, email.indexOf("@")).replace(/[._-]/g, " ").toUpperCase() || "REP";
  return "REP";
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, orgs, platformRole } = useUser();
  const name = displayName(user?.fullName ?? null, user?.email);
  const greeting = getGreeting();
  const hasDialerAccess =
    platformRole === "super_admin" || !!user?.organizationId || (orgs?.length ?? 0) > 0;

  const [goals, setGoals] = useState<TodayGoalsResponse | null>(null);
  const [goalsLoading, setGoalsLoading] = useState(true);
  const [dashboardInsights, setDashboardInsights] = useState<DashboardAiInsights>(DEFAULT_DASHBOARD_INSIGHTS);
  const [insightsLoading, setInsightsLoading] = useState(true);
  const [callLogsKey, setCallLogsKey] = useState(0);
  const seenGoalAlertsRef = useRef<Set<string>>(new Set());

  const fetchGoals = useCallback(() => {
    setGoalsLoading(true);
    api
      .getTodayGoals()
      .then(setGoals)
      .catch(() =>
        setGoals({
          calls: 0,
          connects: 0,
          qualified: 0,
          booked: 0,
          targets: { calls: 50, connects: 20, qualified: 5, booked: 2 },
          bookingsEnabled: true,
        })
      )
      .finally(() => setGoalsLoading(false));
  }, []);

  const fetchDashboardInsights = useCallback(() => {
    setInsightsLoading(true);
    api
      .getDashboardInsights()
      .then(setDashboardInsights)
      .catch(() => setDashboardInsights(DEFAULT_DASHBOARD_INSIGHTS))
      .finally(() => setInsightsLoading(false));
  }, []);

  useEffect(() => {
    fetchGoals();
    fetchDashboardInsights();
  }, [fetchDashboardInsights, fetchGoals]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      fetchGoals();
      fetchDashboardInsights();
      setCallLogsKey((k) => k + 1);
    }, 15000);
    return () => window.clearInterval(intervalId);
  }, [fetchDashboardInsights, fetchGoals]);

  useEffect(() => {
    const onFocus = () => {
      fetchGoals();
      fetchDashboardInsights();
      setCallLogsKey((k) => k + 1);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [fetchDashboardInsights, fetchGoals]);

  const goalItems = useMemo(
    () => [
      {
        id: "calls",
        current: goals?.calls ?? 0,
        target: goals?.targets.calls ?? 50,
        value: goals ? `${goals.calls}/${goals.targets.calls}` : "—/50",
        label: "Calls Today",
        icon: PhoneCall,
        color: "text-accent-blue-light",
      },
      {
        id: "connects",
        current: goals?.connects ?? 0,
        target: goals?.targets.connects ?? 20,
        value: goals ? `${goals.connects}/${goals.targets.connects}` : "—/20",
        label: "Connected",
        icon: Users,
        color: "text-accent-cyan",
      },
      {
        id: "qualified",
        current: goals?.qualified ?? 0,
        target: goals?.targets.qualified ?? 5,
        value: goals ? `${goals.qualified}/${goals.targets.qualified}` : "—/5",
        label: "Qualified",
        icon: Target,
        color: "text-accent-green",
      },
      ...(goals?.bookingsEnabled === false
        ? []
        : [
            {
              id: "booked",
              current: goals?.booked ?? 0,
              target: goals?.targets.booked ?? 2,
              value: goals ? `${goals.booked}/${goals.targets.booked}` : "—/2",
              label: "Booked",
              icon: Calendar,
              color: "text-accent-amber",
            },
          ]),
    ],
    [goals]
  );

  const reachedGoalItems = useMemo(
    () => goalItems.filter((item) => item.target > 0 && item.current >= item.target),
    [goalItems]
  );
  const hasReachedCallLimit = (goals?.targets.calls ?? 0) > 0 && (goals?.calls ?? 0) >= (goals?.targets.calls ?? 0);
  const dialerDisabled = !hasDialerAccess || hasReachedCallLimit;
  const skillScores = useMemo(
    () =>
      SKILLS.map((skill) => ({
        ...skill,
        score: dashboardInsights.skills.find((item) => item.id === skill.id)?.score ?? 0,
      })),
    [dashboardInsights.skills]
  );
  const insightMetricCards = useMemo(
    () => [
      {
        icon: Clock,
        label: "Follow Ups Due",
        count: String(dashboardInsights.metrics.followUpsDue),
        desc:
          dashboardInsights.metrics.followUpsDue > 0
            ? "Recent conversations need a callback or next step"
            : "No callback-heavy conversations detected",
        color: "text-accent-red",
        btn: "Refresh AI",
      },
      {
        icon: TrendingUp,
        label: "High Intent",
        count: String(dashboardInsights.metrics.highIntentLeads),
        desc:
          dashboardInsights.metrics.highIntentLeads > 0
            ? "Strong buying signals found in recent conversations"
            : "AI has not flagged any high-intent calls yet",
        color: "text-accent-green",
        btn: "Refresh AI",
      },
      {
        icon: Award,
        label: "Avg Compliance",
        count: `${dashboardInsights.metrics.averageCompliance}%`,
        desc:
          dashboardInsights.analyzedCalls > 0
            ? `Based on ${dashboardInsights.analyzedCalls} recent AI-analyzed calls`
            : "Average updates after your first completed calls",
        color: "text-accent-amber",
        btn: "Refresh AI",
      },
    ],
    [dashboardInsights]
  );

  useEffect(() => {
    reachedGoalItems.forEach((item) => {
      const alertKey = `${item.id}:${item.target}`;
      if (seenGoalAlertsRef.current.has(alertKey)) return;
      seenGoalAlertsRef.current.add(alertKey);
      toast.success(`Daily goal reached: ${item.label}`, {
        description: `${item.current}/${item.target}`,
        duration: 5000,
      });
    });
  }, [reachedGoalItems]);

  return (
    <div className="min-h-full bg-canvas">
      <div className="mx-auto max-w-[1400px] space-y-6 px-6 py-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-page-title">
              {greeting}, {name}
            </h1>
            <p className="mt-1 text-sm text-text-muted">Let&apos;s make today count</p>
          </div>
          <Button
            leftIcon={<Phone className="h-4 w-4" />}
            onClick={() => router.push("/dashboard/rep-portal/dialer")}
            disabled={dialerDisabled}
            title={
              !hasDialerAccess
                ? "Join an organization to access the dialer"
                : hasReachedCallLimit
                  ? "Daily calls limit reached"
                  : undefined
            }
          >
            {!hasDialerAccess ? "Organization Required" : hasReachedCallLimit ? "Calls Limit Reached" : "Open Dialer"}
          </Button>
        </div>
        {!hasDialerAccess && (
          <div className="rounded-lg border border-accent-amber/30 bg-accent-amber/10 px-4 py-3 text-sm text-accent-amber">
            You must belong to an organization before you can use the dialer.
          </div>
        )}
        {hasDialerAccess && hasReachedCallLimit && (
          <div className="rounded-lg border border-accent-red/30 bg-accent-red/10 px-4 py-3 text-sm text-accent-red">
            You&apos;ve reached today&apos;s calls limit. The dialer is disabled until the daily count resets or an admin updates the goal.
          </div>
        )}
        {reachedGoalItems.length > 0 && (
          <div className="rounded-lg border border-accent-green/30 bg-accent-green/10 px-4 py-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-accent-green" />
              <div>
                <p className="text-sm font-semibold text-accent-green">Daily goals reached</p>
                <p className="mt-1 text-sm text-text-secondary">
                  {reachedGoalItems.map((item) => `${item.label} (${item.current}/${item.target})`).join(", ")}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* KPI Cards — 4-column grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {goalItems.map(({ id, value, label, icon: Icon, color, current, target }, i) => {
            const reached = target > 0 && current >= target;
            return (
            <div
              key={id}
              className={`animate-card-enter rounded-lg border bg-surface p-5 ${
                reached ? "border-accent-green/40 bg-accent-green/5" : "border-border-default"
              }`}
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <span className={`flex h-8 w-8 items-center justify-center rounded-md bg-elevated ${color}`}>
                <Icon className="h-4 w-4" />
              </span>
              <p className="mt-3 font-mono text-[28px] font-medium leading-none text-text-primary">
                {goalsLoading && value.startsWith("—") ? "…" : value}
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-text-muted">{label}</p>
                {reached && (
                  <span className="rounded bg-accent-green/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent-green">
                    Reached
                  </span>
                )}
              </div>
            </div>
            );
          })}
        </div>

        {/* Call History */}
        <div className="animate-card-enter" style={{ animationDelay: "200ms" }}>
          <CallLogsSection key={callLogsKey} />
        </div>

        {/* AI Lead Intelligence */}
        <div className="animate-card-enter rounded-lg border border-border-default bg-surface" style={{ animationDelay: "250ms" }}>
          <div className="flex flex-col items-center px-5 py-10 text-center">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg bg-elevated text-accent-blue-light">
              <Brain className="h-6 w-6" />
            </span>
            <h2 className="font-display text-base font-semibold text-text-primary">
              {dashboardInsights.leadIntelligence.headline}
            </h2>
            <p className="mt-1 max-w-xl text-sm text-text-muted">
              {insightsLoading ? "Refreshing AI conversation insights…" : dashboardInsights.leadIntelligence.summary}
            </p>
            <p className="mt-3 max-w-lg text-sm text-text-secondary">
              {dashboardInsights.leadIntelligence.action}
            </p>
            <Button
              className="mt-4"
              variant="secondary"
              size="sm"
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={fetchDashboardInsights}
              disabled={insightsLoading}
            >
              {insightsLoading ? "Refreshing…" : "Refresh AI Insight"}
            </Button>
          </div>
        </div>

        {/* Skills Section */}
        <div className="animate-card-enter rounded-lg border border-border-default bg-surface" style={{ animationDelay: "300ms" }}>
          <div className="flex flex-col gap-4 border-b border-border-default px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-elevated text-accent-blue-light">
                <User className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-text-primary">My Skills</h2>
                <p className="text-xs text-text-muted">AI-analyzed proficiencies from your calls</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={fetchDashboardInsights}
              disabled={insightsLoading}
            >
              {insightsLoading ? "Refreshing…" : "Get AI Recommendations"}
            </Button>
          </div>
          <div className="px-5 py-4">
            <p className="text-section-header">Current Skill Levels</p>
            <p className="mt-1 text-xs text-text-muted">
              Based on {dashboardInsights.analyzedCalls} recent AI-analyzed calls
            </p>
            <ul className="mt-4 space-y-0 divide-y divide-border-default">
              {skillScores.map(({ id, label, icon: Icon, color, score }) => (
                <li key={id} className="flex items-center gap-3 py-3 first:pt-0">
                  <span className={`shrink-0 ${color}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-[13px] font-medium text-text-secondary">{label}</span>
                  <div className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-elevated">
                    <div className="h-full rounded-full bg-border-strong" style={{ width: `${score}%` }} />
                  </div>
                  <span className="w-8 shrink-0 text-right font-mono text-xs font-medium text-accent-red">{score}%</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 rounded-lg border border-border-default bg-muted-bg/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">AI Recommendations</p>
              <ul className="mt-3 space-y-2 text-sm text-text-secondary">
                {dashboardInsights.recommendations.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Three metric cards row */}
        <div className="grid gap-4 sm:grid-cols-3">
          {insightMetricCards.map(({ icon: Icon, label, count, desc, color, btn }, i) => (
            <div key={label} className="animate-card-enter rounded-lg border border-border-default bg-surface" style={{ animationDelay: `${350 + i * 50}ms` }}>
              <div className="p-5">
                <div className="flex items-center gap-3">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-elevated ${color}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[13px] font-semibold text-text-primary">{label}</h3>
                      <span className={`rounded ${color.replace("text-", "bg-")}/10 px-1.5 py-0.5 text-[11px] font-medium ${color}`}>{count}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-text-muted">{desc}</p>
                  </div>
                </div>
              </div>
              <div className="border-t border-border-default px-5 py-3">
                <Button variant="outline" size="sm" className="w-full" onClick={fetchDashboardInsights} disabled={insightsLoading}>
                  {insightsLoading ? "Refreshing…" : btn}
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* My Active Campaigns */}
        <div className="animate-card-enter rounded-lg border border-border-default bg-surface" style={{ animationDelay: "500ms" }}>
          <div className="px-5 py-4">
            <p className="text-section-header">My Active Campaigns</p>
            <p className="mt-4 py-8 text-center text-sm text-text-muted">No active campaigns assigned</p>
          </div>
        </div>
      </div>
    </div>
  );
}
