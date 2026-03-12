"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useCallback } from "react";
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
} from "lucide-react";
import { useUser } from "@/contexts/UserContext";
import { Button } from "@/components/ui/Button";
import { CallLogsSection } from "@/components/dashboard/CallLogsSection";
import { api } from "@/lib/api";

const GOAL_TARGETS = { calls: 50, connects: 20, qualified: 5, booked: 2 };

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
  const { user } = useUser();
  const name = displayName(user?.fullName ?? null, user?.email);
  const greeting = getGreeting();

  const [goals, setGoals] = useState<{ calls: number; connects: number; qualified: number; booked: number } | null>(null);
  const [goalsLoading, setGoalsLoading] = useState(true);
  const [callLogsKey, setCallLogsKey] = useState(0);

  const fetchGoals = useCallback(() => {
    api
      .getTodayGoals()
      .then(setGoals)
      .catch(() => setGoals({ calls: 0, connects: 0, qualified: 0, booked: 0 }))
      .finally(() => setGoalsLoading(false));
  }, []);

  useEffect(() => {
    fetchGoals();
  }, [fetchGoals]);

  useEffect(() => {
    const onFocus = () => {
      fetchGoals();
      setCallLogsKey((k) => k + 1);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [fetchGoals]);

  const goalItems = [
    { value: goals ? `${goals.calls}/${GOAL_TARGETS.calls}` : "—/50", label: "Calls Today", icon: PhoneCall, color: "text-accent-blue-light" },
    { value: goals ? `${goals.connects}/${GOAL_TARGETS.connects}` : "—/20", label: "Connected", icon: Users, color: "text-accent-cyan" },
    { value: goals ? `${goals.qualified}/${GOAL_TARGETS.qualified}` : "—/5", label: "Qualified", icon: Target, color: "text-accent-green" },
    { value: goals ? `${goals.booked}/${GOAL_TARGETS.booked}` : "—/2", label: "Booked", icon: Calendar, color: "text-accent-amber" },
  ];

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
          >
            Open Dialer
          </Button>
        </div>

        {/* KPI Cards — 4-column grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {goalItems.map(({ value, label, icon: Icon, color }, i) => (
            <div
              key={label}
              className="animate-card-enter rounded-lg border border-border-default bg-surface p-5"
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <span className={`flex h-8 w-8 items-center justify-center rounded-md bg-elevated ${color}`}>
                <Icon className="h-4 w-4" />
              </span>
              <p className="mt-3 font-mono text-[28px] font-medium leading-none text-text-primary">
                {goalsLoading && value.startsWith("—") ? "…" : value}
              </p>
              <p className="mt-1.5 text-xs font-medium text-text-muted">{label}</p>
            </div>
          ))}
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
            <h2 className="font-display text-base font-semibold text-text-primary">AI Lead Intelligence</h2>
            <p className="mt-1 max-w-sm text-sm text-text-muted">
              Get personalized outreach strategies and engagement predictions
            </p>
            <Button className="mt-4" variant="secondary" size="sm" leftIcon={<Sparkles className="h-4 w-4" />}>
              Analyze Lead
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
            <Button variant="outline" size="sm" leftIcon={<Sparkles className="h-4 w-4" />}>
              Get AI Recommendations
            </Button>
          </div>
          <div className="px-5 py-4">
            <p className="text-section-header">Current Skill Levels</p>
            <p className="mt-1 text-xs text-text-muted">
              Based on your recent {goals?.calls ?? 0} calls
            </p>
            <ul className="mt-4 space-y-0 divide-y divide-border-default">
              {SKILLS.map(({ id, label, icon: Icon, color }) => (
                <li key={id} className="flex items-center gap-3 py-3 first:pt-0">
                  <span className={`shrink-0 ${color}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-[13px] font-medium text-text-secondary">{label}</span>
                  <div className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-elevated">
                    <div className="h-full w-0 rounded-full bg-border-strong" style={{ width: "0%" }} />
                  </div>
                  <span className="w-8 shrink-0 text-right font-mono text-xs font-medium text-accent-red">0%</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Three metric cards row */}
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { icon: Clock, label: "Callbacks Due", count: "4", desc: "4 callbacks scheduled for today", color: "text-accent-red", btn: "View Queue" },
            { icon: TrendingUp, label: "High Intent", count: "7", desc: "Hot leads ready to convert", color: "text-accent-green", btn: "Call Now" },
            { icon: Award, label: "Active Campaigns", count: "0", desc: "Campaigns you're certified for", color: "text-accent-amber", btn: "View Details" },
          ].map(({ icon: Icon, label, count, desc, color, btn }, i) => (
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
                <Button variant="outline" size="sm" className="w-full">{btn}</Button>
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
