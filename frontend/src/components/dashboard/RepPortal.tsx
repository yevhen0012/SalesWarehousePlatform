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
  speaker: "agent" | "customer";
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
      console.log("[Live transcript] step — received transcript", { speaker: msg.speaker, text: text.slice(0, 80) });
      const speaker: "agent" | "customer" = msg.speaker === "rep" ? "agent" : msg.speaker === "customer" ? "customer" : "customer";
      setTranscript((prev) => [
        ...prev,
        { id: `ws-${Date.now()}-${prev.length}`, speaker, text, timestamp: Date.now() },
      ]);
    }
    if (msg.type === "compliance") {
      console.log("[Compliance] step — received", { satisfiedCount: msg.satisfiedRules?.length, violatedCount: msg.violatedRules?.length });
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

  return (
    <div className="flex min-h-full flex-col">
      <section className="border-b border-zinc-200 bg-zinc-800/50 px-6 py-6 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-emerald-600/20 text-emerald-400">
                <Mic className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 sm:text-3xl">
                  Rep Portal
                </h1>
                <p className="text-zinc-600 dark:text-zinc-400">
                  Live transcript & compliance checklist. Microphone and sound (speakers) required for real-time transcription.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                  status === "open"
                    ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                    : status === "connecting"
                      ? "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                      : "bg-zinc-500/20 text-zinc-600 dark:text-zinc-400"
                }`}
              >
                {status === "open" ? (
                  <Wifi className="h-3.5 w-3.5" />
                ) : status === "connecting" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5" />
                )}
                {status === "open" ? "Live" : status === "connecting" ? "Connecting…" : "Offline"}
              </span>
              {simulateRunning ? (
                <Button variant="outline" size="sm" leftIcon={<Square className="h-4 w-4" />} onClick={stopSimulate}>
                  Stop simulation
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Play className="h-4 w-4" />}
                  onClick={startSimulate}
                  disabled={status !== "open"}
                >
                  Simulate transcript
                </Button>
              )}
              {simulateError && <span className="text-sm text-red-600">{simulateError}</span>}
              <Button variant="ghost" size="sm" onClick={clearTranscript}>
                Clear transcript
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="flex-1 px-6 py-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-6 lg:grid-cols-5">
            <div className="lg:col-span-3">
              <div className="rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                    <MessageSquare className="h-4 w-4 text-emerald-500" />
                    Live transcript
                  </h2>
                  <span className="text-xs text-zinc-500">
                    {transcript.length} line{transcript.length !== 1 ? "s" : ""}
                  </span>
                </div>
                <div className="max-h-[420px] overflow-y-auto p-4">
                  {transcript.length === 0 ? (
                    <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                      Transcribed text will appear here.
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {transcript.map((entry) => (
                        <li
                          key={entry.id}
                          className={`rounded-lg px-3 py-2 ${
                            entry.speaker === "agent"
                              ? "ml-0 mr-8 bg-emerald-500/10 text-zinc-800 dark:text-zinc-200"
                              : "ml-8 mr-0 bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
                          }`}
                        >
                          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            {entry.speaker === "agent" ? "You" : "Customer"}
                          </span>
                          <p className="mt-0.5 text-sm">{entry.text || ""}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div ref={transcriptEndRef} aria-hidden="true" />
                </div>
              </div>
            </div>

            <div className="lg:col-span-2">
              <div className="rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                    <ClipboardCheck className="h-4 w-4 text-emerald-500" />
                    Compliance checklist
                  </h2>
                  <span className="text-xs text-zinc-500">
                    {completedCount}/{totalChecklist}
                  </span>
                </div>
                <div className="p-4">
                  <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">
                    Auto-updates from transcript (keyword-based)
                  </p>
                  <ul className="space-y-2">
                    {COMPLIANCE_ITEMS.map((item) => {
                      const satisfied = satisfiedRules.includes(item.id);
                      return (
                        <li key={item.id} className="flex items-start gap-3 rounded-lg p-2">
                          <span className="mt-0.5 shrink-0">
                            {satisfied ? (
                              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                            ) : (
                              <Circle className="h-5 w-5 text-zinc-400 dark:text-zinc-500" />
                            )}
                          </span>
                          <span
                            className={`text-sm ${satisfied ? "text-zinc-500 line-through dark:text-zinc-400" : "text-zinc-800 dark:text-zinc-200"}`}
                          >
                            {item.label}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {violatedRules.length > 0 && (
                    <div className="mt-4 border-t border-zinc-200 pt-3 dark:border-zinc-700">
                      <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Violations
                      </p>
                      <ul className="space-y-1">
                        {violatedRules.map((v, i) => (
                          <li key={`${v.name}-${i}`} className="text-xs text-red-600 dark:text-red-400">
                            {v.name} ({v.severity})
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8">
            <div className="rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                  <Phone className="h-4 w-4 text-emerald-500" />
                  Call logs
                </h2>
                <span className="text-xs text-zinc-500">
                  {hasPlatformRole(platformRole ?? null, "admin")
                    ? "Your org’s calls"
                    : "Your calls"}
                </span>
              </div>
              <div className="overflow-x-auto">
                {callLogsLoading ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading…
                  </div>
                ) : callLogs.length === 0 ? (
                  <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    No call logs yet.
                  </p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-zinc-200 bg-zinc-50/80 dark:border-zinc-800 dark:bg-zinc-800/50">
                        <th className="w-8 px-4 py-2.5 font-medium text-zinc-600 dark:text-zinc-400" />
                        <th className="px-4 py-2.5 font-medium text-zinc-600 dark:text-zinc-400">
                          Started
                        </th>
                        <th className="px-4 py-2.5 font-medium text-zinc-600 dark:text-zinc-400">
                          Duration
                        </th>
                        <th className="px-4 py-2.5 font-medium text-zinc-600 dark:text-zinc-400">
                          Status
                        </th>
                        {hasPlatformRole(platformRole ?? null, "admin") && (
                          <th className="px-4 py-2.5 font-medium text-zinc-600 dark:text-zinc-400">
                            Rep
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {callLogs.map((call) => {
                        const started = call.startedAt
                          ? new Date(call.startedAt).toLocaleString(undefined, {
                              dateStyle: "short",
                              timeStyle: "short",
                            })
                          : "—";
                        const duration =
                          call.duration != null
                            ? `${Math.floor(call.duration / 60)}m ${call.duration % 60}s`
                            : "—";
                        const isExpanded = expandedCallId === call.id;
                        const colCount = hasPlatformRole(platformRole ?? null, "admin") ? 5 : 4;
                        return (
                          <React.Fragment key={call.id}>
                            <tr
                              className="border-b border-zinc-100 transition-colors hover:bg-zinc-50/50 dark:border-zinc-800 dark:hover:bg-zinc-800/30"
                            >
                              <td className="px-4 py-2">
                                {call.transcripts?.length ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedCallId(isExpanded ? null : call.id)
                                    }
                                    className="text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
                                    aria-label={isExpanded ? "Collapse" : "Expand transcript"}
                                  >
                                    {isExpanded ? (
                                      <ChevronDown className="h-4 w-4" />
                                    ) : (
                                      <ChevronRight className="h-4 w-4" />
                                    )}
                                  </button>
                                ) : null}
                              </td>
                              <td className="px-4 py-2.5 text-zinc-800 dark:text-zinc-200">
                                {started}
                              </td>
                              <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">
                                {duration}
                              </td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                                    call.status === "completed"
                                      ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                                      : "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                                  }`}
                                >
                                  {call.status}
                                </span>
                              </td>
                              {hasPlatformRole(platformRole ?? null, "admin") && (
                                <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">
                                  {call.user
                                    ? call.user.fullName || call.user.email || call.user.id
                                    : call.userId}
                                </td>
                              )}
                            </tr>
                            {isExpanded && (call.transcripts?.length ?? 0) > 0 && (
                              <tr className="border-b border-zinc-200 bg-zinc-50/80 dark:border-zinc-800 dark:bg-zinc-800/30">
                                <td colSpan={colCount} className="px-4 py-3">
                                  <p className="mb-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                                    Transcript
                                  </p>
                                  <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
                                    {(call.transcripts ?? []).map((t) => (
                                      <li
                                        key={t.id}
                                        className={
                                          t.speaker === "rep"
                                            ? "text-emerald-700 dark:text-emerald-300"
                                            : "text-zinc-600 dark:text-zinc-400"
                                        }
                                      >
                                        <span className="font-medium">{t.speaker}:</span>{" "}
                                        {t.text}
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
