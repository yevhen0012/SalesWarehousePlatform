"use client";

import React, { useEffect, useState } from "react";
import { Phone, Loader2, ChevronDown, ChevronRight } from "lucide-react";
import { api, type CallWithTranscripts } from "@/lib/api";
import { useUser } from "@/contexts/UserContext";
import { hasPlatformRole } from "@/lib/roles";

export function CallLogsSection() {
  const [callLogs, setCallLogs] = useState<CallWithTranscripts[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedCallId, setExpandedCallId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const { platformRole } = useUser();

  useEffect(() => {
    setLoading(true);
    api
      .getCalls(50)
      .then(setCallLogs)
      .catch(() => setCallLogs([]))
      .finally(() => setLoading(false));
  }, []);

  const showRepColumn = hasPlatformRole(platformRole ?? null, "admin");
  const colCount = showRepColumn ? 5 : 4;

  const getTranscriptTone = (speaker: string) => {
    if (speaker === "rep") return "text-accent-blue-light";
    if (speaker === "ai") return "text-accent-green";
    return "text-text-muted";
  };

  const getTranscriptLabel = (speaker: string) => {
    if (speaker === "rep") return "REP";
    if (speaker === "ai") return "AI";
    return "CUST";
  };

  return (
    <section className="rounded-lg border border-border-default bg-surface">
      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        className="flex w-full items-center justify-between px-5 py-3 text-left"
        aria-expanded={!collapsed}
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-elevated text-accent-cyan">
            <Phone className="h-4 w-4" />
          </span>
          <h2 className="text-section-header">Recent Calls</h2>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[11px] text-text-muted">
            {showRepColumn ? "Your org's calls" : "Your calls"}
          </span>
          {collapsed ? (
            <ChevronRight className="h-4 w-4 text-text-muted" />
          ) : (
            <ChevronDown className="h-4 w-4 text-text-muted" />
          )}
        </div>
      </button>
      {!collapsed && (
        <div className="overflow-x-auto border-t border-border-default">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-text-muted">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading…
            </div>
          ) : callLogs.length === 0 ? (
            <p className="py-8 text-center text-sm text-text-muted">No call logs yet.</p>
          ) : (
            <table className="w-full table-fixed text-left text-[13px]">
              <thead>
                <tr className="h-9 border-b border-border-default bg-canvas">
                  <th className="w-8 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-text-disabled" />
                  <th className="px-4 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-text-disabled">Started</th>
                  <th className="px-4 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-text-disabled">Duration</th>
                  <th className="px-4 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-text-disabled">Status</th>
                  {showRepColumn && (
                    <th className="px-4 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-text-disabled">Rep</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {callLogs.map((call, rowIdx) => {
                  const started = call.startedAt
                    ? new Date(call.startedAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })
                    : "—";
                  const duration =
                    call.duration != null
                      ? `${Math.floor(call.duration / 60)}m ${call.duration % 60}s`
                      : "—";
                  const isExpanded = expandedCallId === call.id;
                  return (
                    <React.Fragment key={call.id}>
                      <tr className={`h-11 border-b border-border-default transition-colors duration-100 hover:bg-subtle ${rowIdx % 2 === 1 ? "bg-muted-bg/50" : ""}`}>
                        <td className="px-4 py-2">
                          {call.transcripts?.length ? (
                            <button
                              type="button"
                              onClick={() => setExpandedCallId(isExpanded ? null : call.id)}
                              className="text-text-muted hover:text-text-secondary"
                              aria-label={isExpanded ? "Collapse" : "Expand transcript"}
                            >
                              {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                            </button>
                          ) : null}
                        </td>
                        <td className="px-4 py-2.5 text-text-secondary">{started}</td>
                        <td className="px-4 py-2.5 font-mono text-text-muted">{duration}</td>
                        <td className="px-4 py-2.5">
                          <span className={`inline-flex h-5 items-center rounded px-2 text-[11px] font-medium ${
                            call.status === "completed" ? "bg-accent-green/10 text-accent-green" : "bg-accent-amber/10 text-accent-amber"
                          }`}>
                            {call.status}
                          </span>
                        </td>
                        {showRepColumn && (
                          <td className="px-4 py-2.5 text-text-muted">
                            {call.user ? call.user.fullName || call.user.email || call.user.id : call.userId}
                          </td>
                        )}
                      </tr>
                      {isExpanded && (call.transcripts?.length ?? 0) > 0 && (
                        <tr className="border-b border-border-default bg-elevated">
                          <td colSpan={colCount} className="px-4 py-3">
                            <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-text-disabled">Transcript</p>
                            <ul className="max-h-40 space-y-1 overflow-y-auto font-mono text-[12px]">
                              {(call.transcripts ?? []).map((t) => (
                                <li key={t.id} className={getTranscriptTone(t.speaker)}>
                                  <span className="font-medium">[{getTranscriptLabel(t.speaker)}]</span> {t.text}
                                </li>
                              ))}
                            </ul>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}
