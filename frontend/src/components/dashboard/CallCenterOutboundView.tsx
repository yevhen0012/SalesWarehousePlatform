"use client";

import React, { useEffect, useState } from "react";
import {
  Phone,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Loader2,
  Search,
  ChevronRight,
  ChevronDown,
  X,
  User,
  Building2,
} from "lucide-react";
import { api, type CallWithTranscripts } from "@/lib/api";
import { useUser } from "@/contexts/UserContext";
import { hasPlatformRole } from "@/lib/roles";

function formatDuration(seconds: number | null): string {
  if (seconds == null) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function timeAgo(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const sec = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (sec < 60) return "just now";
  if (sec < 3600) return `${Math.floor(sec / 60)} min ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} hours ago`;
  if (sec < 2592000) return `about ${Math.floor(sec / 86400)} days ago`;
  if (sec < 31536000) return `about ${Math.floor(sec / 2592000)} months ago`;
  return `about ${Math.floor(sec / 31536000)} years ago`;
}

export function CallCenterOutboundView() {
  const [calls, setCalls] = useState<CallWithTranscripts[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Statuses");
  const [selectedCall, setSelectedCall] = useState<CallWithTranscripts | null>(null);
  const [detailsTab, setDetailsTab] = useState<"ai" | "transcript" | "compliance">("transcript");
  const { platformRole } = useUser();

  useEffect(() => {
    setLoading(true);
    api
      .getCalls(50)
      .then(setCalls)
      .catch(() => setCalls([]))
      .finally(() => setLoading(false));
  }, []);

  const showRepColumn = hasPlatformRole(platformRole ?? null, "admin");
  const activeCount = calls.filter((c) => c.status === "active").length;
  const completedToday = calls.filter((c) => {
    if (c.status !== "completed" || !c.endedAt) return false;
    const d = new Date(c.endedAt);
    const today = new Date();
    return d.toDateString() === today.toDateString();
  }).length;
  const totalDuration = calls
    .filter((c) => c.duration != null)
    .reduce((s, c) => s + (c.duration ?? 0), 0);
  const avgDurationSec = calls.filter((c) => c.duration != null).length
    ? Math.round(totalDuration / calls.filter((c) => c.duration != null).length)
    : 0;
  const flaggedCount = calls.filter(
    (c) => (c.violations?.length ?? 0) > 0 || (c.complianceScore != null && c.complianceScore < 70)
  ).length;

  const matchesStatusFilter = (c: CallWithTranscripts): boolean => {
    if (statusFilter === "All Statuses") return true;
    const outcome = (c.callOutcome ?? "").toLowerCase();
    switch (statusFilter) {
      case "Scheduled":
        return outcome.includes("scheduled");
      case "In Progress":
        return c.status === "active";
      case "Completed":
        return c.status === "completed";
      case "No Answer":
        return outcome.includes("no answer");
      case "Voicemail":
        return outcome.includes("voicemail");
      case "Callback":
        return outcome.includes("callback");
      default:
        return true;
    }
  };

  const filtered = calls.filter((c) => {
    if (!matchesStatusFilter(c)) return false;
    const repName = c.user?.fullName ?? c.user?.email ?? c.userId ?? "";
    if (search.trim() && !repName.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Call Center
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Live monitoring and call management
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">{activeCount}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Currently in progress</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400">
              <Phone className="h-5 w-5" />
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">{completedToday}</p>
              <p className="text-xs text-emerald-600 dark:text-emerald-400">Completed today</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                {formatDuration(avgDurationSec)}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Avg duration</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
              <Clock className="h-5 w-5" />
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">{flaggedCount}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Pending review</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            placeholder="Search by prospect, company, or phone."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 bg-white py-2.5 pl-9 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          aria-label="Filter by status"
        >
          <option value="All Statuses">All Statuses</option>
          <option value="Scheduled">Scheduled</option>
          <option value="In Progress">In Progress</option>
          <option value="Completed">Completed</option>
          <option value="No Answer">No Answer</option>
          <option value="Voicemail">Voicemail</option>
          <option value="Callback">Callback</option>
        </select>
      </div>

      <div className="relative">
        <div className="min-w-0 rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-16 text-zinc-500">
                <Loader2 className="h-5 w-5 animate-spin" />
                Loading…
              </div>
            ) : filtered.length === 0 ? (
              <p className="py-12 text-center text-sm text-zinc-500">No calls found.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800/50">
                    <th className="px-4 py-3 font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Prospect
                    </th>
                    <th className="px-4 py-3 font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Campaign
                    </th>
                    {showRepColumn && (
                      <th className="px-4 py-3 font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Rep
                      </th>
                    )}
                    <th className="px-4 py-3 font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Duration
                    </th>
                    <th className="px-4 py-3 font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Status
                    </th>
                    <th className="px-4 py-3 font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      QA
                    </th>
                    <th className="px-4 py-3 font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Time
                    </th>
                    <th className="w-8 px-2 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((call) => {
                    const repName = call.user?.fullName ?? call.user?.email ?? call.userId ?? "—";
                    const qa =
                      call.complianceScore != null && call.complianceScore >= 85
                        ? "Auto Approved"
                        : (call.violations?.length ?? 0) > 0
                          ? "Reviewed"
                          : "Auto Approved";
                    return (
                      <tr
                        key={call.id}
                        onClick={() => setSelectedCall(call)}
                        className="cursor-pointer border-b border-zinc-100 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50"
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium text-zinc-900 dark:text-zinc-100">—</p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">—</p>
                        </td>
                        <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">—</td>
                        {showRepColumn && (
                          <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                            {repName}
                          </td>
                        )}
                        <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                          {formatDuration(call.duration)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                              call.status === "completed"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"
                                : "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400"
                            }`}
                          >
                            {call.status === "completed" ? "Completed" : "Active"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                              qa === "Auto Approved"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"
                                : "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400"
                            }`}
                          >
                            {qa}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-500 dark:text-zinc-400">
                          {timeAgo(call.startedAt)}
                        </td>
                        <td className="px-2 py-3">
                          <ChevronRight className="h-4 w-4 text-zinc-400" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {selectedCall && (
          <>
            <div
              className="fixed inset-0 z-30 bg-black/20 dark:bg-black/40"
              aria-hidden
              onClick={() => setSelectedCall(null)}
            />
            <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[380px] flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
              <h3 className="font-semibold text-zinc-900 dark:text-zinc-50">Call Details</h3>
              <button
                type="button"
                onClick={() => setSelectedCall(null)}
                className="rounded p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-300"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold text-zinc-900 dark:text-zinc-100">—</p>
                <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">—</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <span className="rounded bg-emerald-500/90 px-2.5 py-1 text-xs font-medium text-white">
                  {selectedCall.status === "completed" ? "Completed" : "In Progress"}
                </span>
                <span className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white">
                  Auto Approved
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-b border-zinc-200 p-4 dark:border-zinc-700">
              <div className="flex flex-col gap-1 rounded-lg bg-zinc-100/80 p-3 dark:bg-zinc-800/60">
                <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                  <Phone className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-medium">Phone</span>
                </div>
                <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">—</span>
              </div>
              <div className="flex flex-col gap-1 rounded-lg bg-zinc-100/80 p-3 dark:bg-zinc-800/60">
                <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                  <Clock className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-medium">Duration</span>
                </div>
                <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {formatDuration(selectedCall.duration)}
                </span>
              </div>
              <div className="flex flex-col gap-1 rounded-lg bg-zinc-100/80 p-3 dark:bg-zinc-800/60">
                <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                  <User className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-medium">Rep</span>
                </div>
                <span className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {selectedCall.user?.fullName ?? selectedCall.user?.email ?? selectedCall.userId ?? "—"}
                </span>
              </div>
              <div className="flex flex-col gap-1 rounded-lg bg-zinc-100/80 p-3 dark:bg-zinc-800/60">
                <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                  <Building2 className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-medium">Campaign</span>
                </div>
                <span className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">—</span>
              </div>
            </div>

            <div className="border-b border-zinc-200 dark:border-zinc-700">
              <div className="flex gap-0">
                {(["ai", "transcript", "compliance"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setDetailsTab(tab)}
                    className={`px-4 py-2.5 text-sm font-medium capitalize ${
                      detailsTab === tab
                        ? "border-b-2 border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
                        : "text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-300"
                    }`}
                  >
                    {tab === "ai" ? "AI Analysis" : tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {detailsTab === "ai" && (
                <div className="flex flex-col items-center justify-center py-8 text-zinc-500">
                  <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-lg bg-zinc-100 dark:bg-zinc-800">
                    <span className="text-2xl">📊</span>
                  </div>
                  <p className="text-sm">No AI analysis available</p>
                </div>
              )}
              {detailsTab === "transcript" && (
                <ul className="space-y-2 text-sm">
                  {(selectedCall.transcripts ?? []).length === 0 ? (
                    <li className="text-zinc-500">No transcript</li>
                  ) : (
                    (selectedCall.transcripts ?? []).map((t) => (
                      <li
                        key={t.id}
                        className={
                          t.speaker === "rep"
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-zinc-600 dark:text-zinc-400"
                        }
                      >
                        <span className="font-medium">{t.speaker}:</span> {t.text}
                      </li>
                    ))
                  )}
                </ul>
              )}
              {detailsTab === "compliance" && (
                <div className="space-y-2 text-sm">
                  {selectedCall.compliance ? (
                    <>
                      <p className="font-medium text-zinc-700 dark:text-zinc-300">Satisfied</p>
                      <ul className="list-disc pl-4 text-zinc-600 dark:text-zinc-400">
                        {selectedCall.compliance.satisfied?.map((s) => (
                          <li key={s.id}>{s.name}</li>
                        ))}
                        {(!selectedCall.compliance.satisfied?.length) && "None"}
                      </ul>
                      <p className="mt-2 font-medium text-zinc-700 dark:text-zinc-300">Violated</p>
                      <ul className="list-disc pl-4 text-red-600 dark:text-red-400">
                        {selectedCall.compliance.violated?.map((v) => (
                          <li key={v.id}>{v.name}</li>
                        ))}
                        {(!selectedCall.compliance.violated?.length) && "None"}
                      </ul>
                    </>
                  ) : (
                    <p className="text-zinc-500">No compliance data. Score: {selectedCall.complianceScore ?? "—"}</p>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className="flex w-full items-center justify-between border-t border-zinc-200 px-4 py-3 text-left hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800/50"
            >
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Auto Approved</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
            </button>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
