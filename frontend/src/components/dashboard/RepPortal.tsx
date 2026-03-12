"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Mic,
  CheckCircle2,
  Circle,
  Loader2,
  Wifi,
  WifiOff,
  Play,
  Square,
  ClipboardCheck,
  MessageSquare,
  AlertTriangle,
  Phone,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { useWebSocket } from "@/lib/websocket";
import { speakAndTranscribe } from "@/lib/speakAndTranscribe";
import { api, type CallWithTranscripts } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { useUser } from "@/contexts/UserContext";
import { hasPlatformRole } from "@/lib/roles";

export type TranscriptEntry = {
  id: string;
  speaker: "agent" | "customer" | "ai";
  text: string;
  timestamp: number;
};

const COMPLIANCE_ITEMS = [
  { id: "introduced_company", label: "Introduced yourself and company" },
  { id: "stated_purpose", label: "Stated purpose of call" },
  { id: "asked_consent", label: "Asked for consent to continue" },
  { id: "recording_disclosure", label: "Disclosed recording (if applicable)" },
];

const DEMO_PHRASES = [
  { speaker: "rep" as const, text: "Hi, this is John from Acme Solutions. Is now a good time to talk?" },
  { speaker: "customer" as const, text: "Who is this? How did you get my number? I'm really busy right now..." },
  { speaker: "rep" as const, text: "I'm calling about a solution that could help streamline your operations." },
  { speaker: "rep" as const, text: "This call is being recorded for quality assurance." },
];

export function RepPortal() {
  const [wsToken, setWsToken] = useState<string | null>(null);
  const [callId, setCallId] = useState<string | null>(null);
  const callIdRef = useRef<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [satisfiedRules, setSatisfiedRules] = useState<string[]>([]);
  const [violatedRules, setViolatedRules] = useState<Array<{ name: string; severity: string; matchedIn: string }>>([]);
  const [simulateRunning, setSimulateRunning] = useState(false);
  const [simulateError, setSimulateError] = useState<string | null>(null);
  const simulateIndexRef = useRef(0);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const sendRef = useRef<(d: string | object) => void>(() => {});
  const [callLogs, setCallLogs] = useState<CallWithTranscripts[]>([]);
  const [callLogsLoading, setCallLogsLoading] = useState(true);
  const [expandedCallId, setExpandedCallId] = useState<string | null>(null);
  const { platformRole } = useUser();

  useEffect(() => {
    api.getWsToken().then((r) => setWsToken(r.token)).catch(() => setWsToken(null));
  }, []);

  useEffect(() => {
    setCallLogsLoading(true);
    api
      .getCalls(50)
      .then(setCallLogs)
      .catch(() => setCallLogs([]))
      .finally(() => setCallLogsLoading(false));
  }, []);

  const handleMessage = useCallback((data: unknown) => {
    const msg = (data as {
      type?: string;
      speaker?: string;
      text?: string;
      satisfiedRules?: string[];
      violatedRules?: Array<{ name: string; severity: string; matchedIn: string }>;
    }) ?? {};
    const text = typeof msg.text === "string" ? msg.text.trim() : "";
    if (msg.type === "transcript" && text) {
      const speaker: "agent" | "customer" | "ai" =
        msg.speaker === "rep" ? "agent" : msg.speaker === "ai" ? "ai" : "customer";
      setTranscript((prev) => [
        ...prev,
        { id: `ws-${Date.now()}-${prev.length}`, speaker, text, timestamp: Date.now() },
      ]);
    }
    if (msg.type === "compliance") {
      if (Array.isArray(msg.satisfiedRules)) setSatisfiedRules(msg.satisfiedRules);
      if (Array.isArray(msg.violatedRules)) setViolatedRules(msg.violatedRules);
    }
  }, []);

  const { status, send } = useWebSocket({
    token: wsToken,
    onMessage: handleMessage,
    reconnect: true,
    path: "ws",
  });
  sendRef.current = send;

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [transcript]);

  const startSimulate = useCallback(async () => {
    setSimulateError(null);
    let cid = callIdRef.current;
    if (!cid) {
      try {
        const { id } = await api.startCall();
        cid = id;
        callIdRef.current = id;
        setCallId(id);
        sendRef.current({ event: "join-call", data: { callId: id } });
      } catch {
        setSimulateError("Failed to start demo");
        return;
      }
    }
    simulateIndexRef.current = 0;
    setSimulateRunning(true);
  }, []);

  useEffect(() => {
    if (!simulateRunning || !callIdRef.current || status !== "open") return;
    let cancelled = false;
    const run = async () => {
      for (let i = 0; i < DEMO_PHRASES.length && !cancelled; i++) {
        simulateIndexRef.current = i;
        const phrase = DEMO_PHRASES[i];
        const text = await speakAndTranscribe(phrase);
        if (cancelled) return;
        if (text.trim()) {
          sendRef.current({
            event: "simulate-transcript",
            data: { callId: callIdRef.current, speaker: phrase.speaker, text: text.trim() },
          });
        }
        if (i < DEMO_PHRASES.length - 1 && !cancelled) {
          await new Promise((r) => setTimeout(r, 800));
        }
      }
      if (!cancelled) setSimulateRunning(false);
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [simulateRunning, status]);

  const stopSimulate = () => setSimulateRunning(false);

  const clearTranscript = () => {
    setTranscript([]);
    setSatisfiedRules([]);
    setViolatedRules([]);
    stopSimulate();
    if (callIdRef.current) {
      sendRef.current({ event: "leave-call", data: {} });
      callIdRef.current = null;
      setCallId(null);
    }
  };

  const completedCount = COMPLIANCE_ITEMS.filter((c) => satisfiedRules.includes(c.id)).length;
  const totalChecklist = COMPLIANCE_ITEMS.length;
  const transcriptLabel = (speaker: string) => (speaker === "rep" ? "REP" : speaker === "ai" ? "AI" : "CUST");
  const transcriptClass = (speaker: string) =>
    speaker === "rep" ? "text-accent-blue-light" : speaker === "ai" ? "text-accent-green" : "text-text-muted";

  return (
    <div className="flex min-h-full flex-col bg-canvas">
      {/* Header */}
      <section className="border-b border-border-default bg-surface px-6 py-5">
        <div className="mx-auto max-w-[1400px]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-elevated text-accent-cyan">
                <Mic className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-page-title">Rep Portal</h1>
                <p className="text-sm text-text-muted">
                  Live transcript & compliance checklist
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {/* Status indicator */}
              <span className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium ${
                status === "open"
                  ? "bg-accent-cyan/10 text-accent-cyan"
                  : status === "connecting"
                    ? "bg-accent-amber/10 text-accent-amber"
                    : "bg-subtle text-text-muted"
              }`}>
                {status === "open" ? (
                  <>
                    <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan animate-pulse-dot" />
                    <Wifi className="h-3.5 w-3.5" />
                    Live
                  </>
                ) : status === "connecting" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Connecting…
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3.5 w-3.5" />
                    Offline
                  </>
                )}
              </span>
              {simulateRunning ? (
                <Button variant="outline" size="sm" leftIcon={<Square className="h-4 w-4" />} onClick={stopSimulate}>
                  Stop simulation
                </Button>
              ) : (
                <Button variant="outline" size="sm" leftIcon={<Play className="h-4 w-4" />} onClick={startSimulate} disabled={status !== "open"}>
                  Simulate transcript
                </Button>
              )}
              {simulateError && <span className="text-xs text-accent-red">{simulateError}</span>}
              <Button variant="ghost" size="sm" onClick={clearTranscript}>
                Clear
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Main content — two-column */}
      <section className="flex-1 px-6 py-6">
        <div className="mx-auto max-w-[1400px]">
          <div className="grid gap-6 lg:grid-cols-5">
            {/* Live Transcript — left panel */}
            <div className="lg:col-span-3">
              <div className="rounded-lg border border-border-default bg-surface">
                <div className="flex items-center justify-between border-b border-border-default px-4 py-3">
                  <h2 className="flex items-center gap-2 text-section-header">
                    <MessageSquare className="h-4 w-4 text-accent-blue-light" />
                    Live Transcript
                  </h2>
                  <span className="text-[11px] text-text-muted">
                    {transcript.length} line{transcript.length !== 1 ? "s" : ""}
                  </span>
                </div>
                <div className="max-h-[420px] overflow-y-auto p-4">
                  {transcript.length === 0 ? (
                    <p className="py-8 text-center text-sm text-text-muted">
                      Transcribed text will appear here.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {transcript.map((entry) => (
                        <li
                          key={entry.id}
                          className={`rounded-md px-3 py-2 font-mono text-[12px] ${
                            entry.speaker === "agent"
                              ? "ml-0 mr-8 border-l-2 border-accent-blue bg-accent-blue/5"
                              : "ml-8 mr-0 border-l-2 border-border-strong bg-subtle"
                          }`}
                        >
                          <span className={`text-[10px] font-medium ${
                            entry.speaker === "agent" ? "text-accent-blue-light" : "text-text-muted"
                          }`}>
                            [{entry.speaker === "agent" ? "REP" : "CUST"}]
                          </span>
                          <span className="ml-2 text-text-secondary">{new Date(entry.timestamp).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
                          <p className="mt-0.5 text-[13px] text-text-primary">{entry.text || ""}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div ref={transcriptEndRef} aria-hidden="true" />
                </div>
              </div>
            </div>

            {/* Compliance Panel — right */}
            <div className="lg:col-span-2">
              <div className="rounded-lg border border-border-default bg-surface">
                <div className="flex items-center justify-between border-b border-border-default px-4 py-3">
                  <h2 className="flex items-center gap-2 text-section-header">
                    <ClipboardCheck className="h-4 w-4 text-accent-green" />
                    Compliance Checklist
                  </h2>
                  <span className="font-mono text-[11px] text-text-muted">
                    {completedCount}/{totalChecklist}
                  </span>
                </div>
                <div className="p-4">
                  <p className="mb-3 text-[11px] text-text-muted">
                    Auto-updates from transcript (keyword-based)
                  </p>
                  <ul className="space-y-1.5">
                    {COMPLIANCE_ITEMS.map((item) => {
                      const satisfied = satisfiedRules.includes(item.id);
                      return (
                        <li key={item.id} className="flex items-start gap-2.5 rounded-md p-2 transition-colors duration-300">
                          <span className="mt-0.5 shrink-0">
                            {satisfied ? (
                              <CheckCircle2 className="h-4 w-4 text-accent-green" />
                            ) : (
                              <Circle className="h-4 w-4 text-text-disabled" />
                            )}
                          </span>
                          <span className={`text-[13px] transition-colors duration-300 ${
                            satisfied ? "text-text-muted line-through" : "text-text-secondary"
                          }`}>
                            {item.label}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {violatedRules.length > 0 && (
                    <div className="mt-4 border-t border-border-default pt-3">
                      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-accent-red">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Violations
                      </p>
                      <ul className="space-y-1">
                        {violatedRules.map((v, i) => (
                          <li key={`${v.name}-${i}`} className="text-xs text-accent-red">
                            {v.name} <span className="text-text-muted">({v.severity})</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Call logs table */}
          <div className="mt-8">
            <div className="rounded-lg border border-border-default bg-surface">
              <div className="flex items-center justify-between border-b border-border-default px-4 py-3">
                <h2 className="flex items-center gap-2 text-section-header">
                  <Phone className="h-4 w-4 text-accent-cyan" />
                  Call Logs
                </h2>
                <span className="text-[11px] text-text-muted">
                  {hasPlatformRole(platformRole ?? null, "admin") ? "Your org's calls" : "Your calls"}
                </span>
              </div>
              <div className="overflow-x-auto">
                {callLogsLoading ? (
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
                        {hasPlatformRole(platformRole ?? null, "admin") && (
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
                        const colCount = hasPlatformRole(platformRole ?? null, "admin") ? 5 : 4;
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
                              {hasPlatformRole(platformRole ?? null, "admin") && (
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
                                      <li key={t.id} className={transcriptClass(t.speaker)}>
                                        <span className="font-medium">[{transcriptLabel(t.speaker)}]</span> {t.text}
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
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
