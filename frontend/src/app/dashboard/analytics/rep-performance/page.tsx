"use client";

import { useState } from "react";
import {
  Phone,
  Target,
  Award,
  Zap,
  Trophy,
  Crown,
  User,
  BarChart3,
  MessageCircle,
} from "lucide-react";

const kpiCards = [
  { label: "Total Calls", value: "20", icon: Phone, iconBg: "bg-accent-blue/10", iconColor: "text-accent-blue" },
  { label: "Avg Conv. Rate", value: "8.6%", icon: Target, iconBg: "bg-accent-green/10", iconColor: "text-accent-green" },
  { label: "Avg QA Score", value: "3", icon: Award, iconBg: "bg-accent-blue/10", iconColor: "text-accent-blue-light" },
  { label: "Active Reps", value: "27", icon: Zap, iconBg: "bg-accent-amber/10", iconColor: "text-accent-amber" },
];

const tabs = [
  { id: "leaderboard", label: "Leaderboard", icon: Trophy },
  { id: "achievements", label: "Achievements & Goals", icon: Target },
  { id: "trend", label: "Trend Analysis", icon: BarChart3 },
  { id: "coaching", label: "AI Coaching", icon: MessageCircle },
];

const topPerformers = [
  { name: "Priya Sharma", exp: "2 years exp", calls: 1, convRate: "100.0%", score: 68, rank: 1, email: "priya.sharma@email.com", qaScore: 0 },
  { name: "Alexandra Torres", exp: "6 years exp", calls: 3, convRate: "33.3%", score: 68, rank: 2, email: "atorres@email.com", qaScore: 94 },
  { name: "Elena Rodriguez", exp: "6 years exp", calls: 2, convRate: "50.0%", score: 50, rank: 3, email: "elena.r@email.com", qaScore: 0 },
];

const leaderboardRows = [
  ...topPerformers,
  { name: "Sofia Martinez", exp: "", calls: 2, convRate: "50.0%", score: 48, rank: 4, email: "smartinez@email.com", qaScore: 0 },
  { name: "Marcus Johnson", exp: "", calls: 1, convRate: "0.0%", score: 30, rank: 5, email: "mjohnson@email.com", qaScore: 0 },
];

const chartReps = [
  { name: "Priya Sharma", convRate: 100, qaScore: 0 },
  { name: "Alexandra Torres", convRate: 33, qaScore: 94 },
  { name: "Elena Rodriguez", convRate: 50, qaScore: 0 },
  { name: "Sofia Martinez", convRate: 50, qaScore: 0 },
  { name: "Marcus Johnson", convRate: 0, qaScore: 0 },
  { name: "David Kim", convRate: 45, qaScore: 72 },
  { name: "Jessica Palmer", convRate: 38, qaScore: 65 },
  { name: "Aisha Patel", convRate: 42, qaScore: 58 },
];

function scoreColor(score: number) {
  if (score >= 65) return "bg-accent-amber";
  if (score >= 48) return "bg-accent-red";
  return "bg-accent-blue";
}

export default function RepPerformancePage() {
  const [activeTab, setActiveTab] = useState("leaderboard");

  return (
    <div className="min-h-full bg-canvas p-6">
      <div className="mx-auto max-w-[1400px]">
        <h1 className="text-page-title">Rep Performance</h1>
        <p className="mt-2 text-sm text-text-muted">Placeholder — content coming soon.</p>
      </div>
    </div>
  );
}
