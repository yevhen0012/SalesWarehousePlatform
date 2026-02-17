"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useWebSocket } from "@/lib/websocket";
import { useMicrophoneStream } from "@/hooks/useMicrophoneStream";
import { api } from "@/lib/api";

const MEDIA_ACCESS_SHOWN_KEY = "dialer_media_access_shown";
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Pause,
  FileText,
  Lightbulb,
  ShieldCheck,
  ChevronDown,
  Info,
  Sparkles,
  Search,
  MessageCircle,
  Check,
  Activity,
  Link2,
  Link2Off,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

/** URL structure:
 *  /dashboard/rep-portal           = first screen (Rep Portal home)
 *  /dashboard/rep-portal/dialer     = demo dialer page (ready to dial)
 *  /dashboard/rep-portal/dialer/call   = call page (in progress)
 *  /dashboard/rep-portal/dialer/ended  = call ended (disposition)
 */
export const DIALER_BASE = "/dashboard/rep-portal/dialer";

const DIALER_SCENARIOS = [
  { id: "inbound", label: "Inbound Inquiry" },
  { id: "outbound", label: "Outbound Cold Call" },
  { id: "objection", label: "Objection Heavy" },
  { id: "compliance-risk", label: "Compliance Risk" },
  { id: "hostile", label: "Hostile Customer" },
];

const COMPLIANCE_RULE_IDS = ["introduced_company", "stated_purpose", "asked_consent", "recording_disclosure"] as const;
const COMPLIANCE_ITEMS: { id: (typeof COMPLIANCE_RULE_IDS)[number]; label: string }[] = [
  { id: "introduced_company", label: "Introduced yourself and company" },
  { id: "stated_purpose", label: "Stated purpose of call" },
  { id: "asked_consent", label: "Asked for consent to continue" },
  { id: "recording_disclosure", label: "Disclosed recording (if applicable)" },
];

const QUICK_RESPONSES = ["Opening greeting", "Handle objection", "Close"];

const QUICK_ANSWERS = [
  "What's our pricing?",
  "How does implementation work?",
  "What integrations do we support?",
  "What's our competitive advantage?",
  "Tell me about security features",
];

const AI_COACH_PROMPTS = [
  "Start with a warm greeting and confirm you're speaking with the right person",
  "Ask an open-ended discovery question to understand their current situation",
];

const DEMO_TRANSCRIPT_PHRASES = [
  { speaker: "rep" as const, text: "Hi, this is John from Acme Solutions. Is now a good time to talk?" },
  { speaker: "customer" as const, text: "Who is this? How did you get my number? I'm really busy right now..." },
  { speaker: "rep" as const, text: "I'm calling about a solution that could help streamline your operations." },
  { speaker: "rep" as const, text: "This call is being recorded for quality assurance." },
];

const CALL_OUTCOMES = ["Connected - Interested", "Connected - Not interested", "No answer", "Wrong number", "Callback scheduled", "Other"];

const cardBase = "rounded-xl border border-gray-200 bg-white shadow-sm";

function formatTimer(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export type CallState = "ready" | "in_progress" | "ended";

type Props = { callState: CallState };

type TranscriptEntry = { speaker: "rep" | "customer"; text: string; timestamp: number };

function RcRecordingPlayer({ callId }: { callId: string }) {
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const url = api.getCallRecordingUrl(callId);
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load recording");
      const blob = await res.blob();
      const url2 = URL.createObjectURL(blob);
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = url2;
      setAudioUrl(url2);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [callId]);

  useEffect(
    () => () => {
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    },
    []
  );

  if (status === "idle") {
    return (
      <Button variant="outline" size="sm" onClick={load} disabled={false}>
        Load RingCentral recording
      </Button>
    );
  }
  if (status === "loading") {
    return <p className="text-sm text-gray-500">Loading recording…</p>;
  }
  if (status === "error") {
    return (
      <p className="text-sm text-amber-600">Recording not available. It may take a moment after the call ends.</p>
    );
  }
  return (
    <audio
      src={audioUrl ?? undefined}
      controls
      className="w-full max-w-md"
    />
  );
}

export function DemoDialerContent({ callState }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [scenario, setScenario] = useState("outbound");
  const [satisfiedRules, setSatisfiedRules] = useState<string[]>([]);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [muted, setMuted] = useState(false);
  const [onHold, setOnHold] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [callOutcome, setCallOutcome] = useState("");
  const [callNotes, setCallNotes] = useState("");
  const [callId, setCallId] = useState<string | null>(null);
  const [callStarting, setCallStarting] = useState(false);
  const [savedCall, setSavedCall] = useState<{ ringcentralCallId?: string | null } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);

  /** RingCentral: required to make calls. User-specific OAuth. */
  const [rcConnected, setRcConnected] = useState<boolean | null>(null);
  const [rcConnecting, setRcConnecting] = useState(false);

  /** Microphone and sound access (requested on user click). Warning shown only once per session. */
  const [mediaAccess, setMediaAccess] = useState<"idle" | "requesting" | "granted" | "denied">("idle");
  const [mediaAccessWarningShown, setMediaAccessWarningShown] = useState(() => {
    if (typeof window === "undefined") return false;
    return sessionStorage.getItem(MEDIA_ACCESS_SHOWN_KEY) === "true";
  });

  const [wsToken, setWsToken] = useState<string | null>(null);
  useEffect(() => {
    api.getWsToken().then((r) => setWsToken(r.token)).catch(() => setWsToken(null));
  }, []);

  const lastSimulateRef = useRef<{ text: string; ts: number } | null>(null);
  const recognitionRef = useRef<{ start: () => void; stop: () => void } | null>(null);
  const [isListening, setIsListening] = useState(false);

  const handleWsMessage = useCallback((data: unknown) => {
    const msg = (data as { type?: string; speaker?: string; text?: string; timestamp?: number; satisfiedRules?: string[] }) ?? {};
    const text = typeof msg.text === "string" ? msg.text.trim() : "";
    if (msg.type === "transcript" && text) {
      const last = lastSimulateRef.current;
      if (last && last.text === text && Date.now() - last.ts < 2500) {
        lastSimulateRef.current = null;
        return;
      }
      setTranscripts((prev) => [
        ...prev,
        {
          speaker: (msg.speaker === "rep" || msg.speaker === "customer" ? msg.speaker : "rep") as "rep" | "customer",
          text,
          timestamp: typeof msg.timestamp === "number" ? msg.timestamp : Math.floor(Date.now() / 1000),
        },
      ]);
    }
    if (msg.type === "compliance" && Array.isArray(msg.satisfiedRules)) {
      setSatisfiedRules(msg.satisfiedRules);
    }
  }, []);

  const { status: wsStatus, send } = useWebSocket({
    token: wsToken,
    path: "ws",
    onMessage: handleWsMessage,
  });

  const fetchRcStatus = useCallback(() => {
    return api
      .getRingCentralStatus()
      .then((res) => {
        const connected = res?.connected === true;
        setRcConnected(connected);
        return connected;
      })
      .catch(() => {
        setRcConnected(false);
        return false;
      });
  }, []);

  const oauthHandledRef = useRef(false);
  // Handle OAuth callback and initial status — run once; avoid re-running on re-renders
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const isOAuthCallback = params.get("rc") === "connected";
    if (isOAuthCallback && !oauthHandledRef.current) {
      oauthHandledRef.current = true;
      setRcConnected(true);
      setRcConnecting(false);
      fetchRcStatus().finally(() => {
        router.replace(DIALER_BASE, { scroll: false });
      });
    } else if (!isOAuthCallback) {
      fetchRcStatus();
    }
  }, [fetchRcStatus, router]);

  // Poll status every 2s when not connected — catches late OAuth callback or stale UI
  useEffect(() => {
    if (rcConnected === true) return;
    const id = setInterval(() => fetchRcStatus(), 2000);
      return () => {
        clearInterval(id);
    };
  }, [rcConnected, fetchRcStatus]);

  const handleConnectRingCentral = async () => {
    setRcConnecting(true);
    try {
      const { url } = await api.getRingCentralInitUrl();
      window.location.href = url;
    } catch {
      setRcConnecting(false);
    }
  };

  const handleGrantMediaAccess = async () => {
    if (typeof window !== "undefined") sessionStorage.setItem(MEDIA_ACCESS_SHOWN_KEY, "true");
    setMediaAccessWarningShown(true);
    setMediaAccess("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") await ctx.resume();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
      buf.getChannelData(0).fill(0);
      const source = ctx.createBufferSource();
      source.buffer = buf;
      source.connect(ctx.destination);
      source.start(0);
      await new Promise((r) => setTimeout(r, 150));
      ctx.close();
      setMediaAccess("granted");
    } catch (err) {
      setMediaAccess((err as Error)?.name === "NotAllowedError" ? "denied" : "denied");
    }
  };

  const rcErrorParam = searchParams.get("error");
  const rcErrorDetails = searchParams.get("details");
  const rcError = rcErrorParam?.startsWith("ringcentral")
    ? rcErrorParam.replace("ringcentral_", "").replace(/_/g, " ") + (rcErrorDetails ? `: ${rcErrorDetails}` : "")
    : null;

  const currentCallId = searchParams.get("callId") ?? callId;

  useEffect(() => {
    const handleReset = () => {
      router.replace(DIALER_BASE);
      setCallId(null);
      setCallSeconds(0);
      setCallOutcome("");
      setCallNotes("");
      setSatisfiedRules([]);
      setTranscripts([]);
      requestAnimationFrame(() => document.querySelector("main")?.scrollTo({ top: 0, behavior: "auto" }));
    };
    window.addEventListener("dialer-reset-to-first", handleReset);
    return () => window.removeEventListener("dialer-reset-to-first", handleReset);
  }, [router]);

  useEffect(() => {
    if (callState === "in_progress" && currentCallId && send && wsStatus === "open") {
      send({ event: "join-call", data: { callId: currentCallId } });
      return () => {
        send({ event: "leave-call", data: {} });
      };
    }
  }, [callState, currentCallId, send, wsStatus]);

  const { status: micStatus } = useMicrophoneStream({
    enabled: callState === "in_progress" && !!currentCallId && !!send && !muted,
    callId: currentCallId ?? null,
    send,
  });

  useEffect(() => {
    if (callState === "in_progress") {
      timerRef.current = setInterval(() => setCallSeconds((s) => s + 1), 1000);
      return () => {
        if (timerRef.current) clearInterval(timerRef.current);
      };
    }
  }, [callState]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [transcripts]);

  // On ended page: fetch saved call and transcript
  useEffect(() => {
    if (callState !== "ended" || !currentCallId) return;
    api
      .getCall(currentCallId)
      .then((call) => {
        setSavedCall(call);
        if (call.callOutcome) setCallOutcome(call.callOutcome);
        if (call.callNotes) setCallNotes(call.callNotes);
        if (call.transcripts?.length) {
          setTranscripts(
            call.transcripts.map((t) => ({
              speaker: (t.speaker === "rep" ? "rep" : "customer") as "rep" | "customer",
              text: t.text,
              timestamp: new Date(t.timestamp).getTime() / 1000,
            }))
          );
        }
      })
      .catch(() => {});
  }, [callState, currentCallId]);

  const goToCall = async () => {
    setCallStarting(true);
    try {
      const { id } = await api.startCall();
      setCallId(id);
      router.push(`${DIALER_BASE}/call?callId=${id}`);
    } catch {
    } finally {
      setCallStarting(false);
    }
  };

  const endCall = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    const id = currentCallId;
    if (id && send) {
      send({ event: "end-call", data: { callId: id } });
      try {
        const complianceScore = Math.round((satisfiedRules.length / COMPLIANCE_RULE_IDS.length) * 100);
        await api.endCall(id, callSeconds, complianceScore, transcripts);
      } catch {
        // Ignore end call errors
      }
    }
    setCallNotes(
      "The customer was initially confused and frustrated, questioning the identity of the caller and expressing that they were busy."
    );
    router.push(id ? `${DIALER_BASE}/ended?callId=${id}` : `${DIALER_BASE}/ended`);
  };

  const resetToDialer = () => {
    router.replace(DIALER_BASE);
    setCallId(null);
    setCallSeconds(0);
    setCallOutcome("");
    setCallNotes("");
    setSatisfiedRules([]);
    setTranscripts([]);
    setSavedCall(null);
    requestAnimationFrame(() => document.querySelector("main")?.scrollTo({ top: 0, behavior: "auto" }));
  };

  const startListening = () => {
    const SR = typeof window !== "undefined" && ((window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition);
    if (!SR) return;
    const recognition = new (SR as new () => { start: () => void; stop: () => void; continuous: boolean; interimResults: boolean; lang: string; onresult: (e: { results: Array<{ isFinal: boolean; 0?: { transcript?: string } }> }) => void; onend: () => void; onerror: () => void })();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognition.onresult = (event: { results: Array<{ isFinal: boolean; 0?: { transcript?: string } }> }) => {
      const last = event.results[event.results.length - 1];
      if (!last?.isFinal) return;
      const text = (last[0]?.transcript ?? "").trim();
      if (!text) return;
      const entry = { speaker: "rep" as const, text, timestamp: Math.floor(Date.now() / 1000) };
      setTranscripts((prev) => [...prev, entry]);
      lastSimulateRef.current = { text, ts: Date.now() };
      if (currentCallId && send && wsStatus === "open") {
        send({ event: "simulate-transcript", data: { callId: currentCallId, speaker: "rep", text } });
      }
    };
    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognition.onerror = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsListening(false);
  };

  const simulateTranscript = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const isActive = callState === "in_progress";
  const isEnded = callState === "ended";

  const showDialer = rcConnected === true;

  return (
    <div className="min-h-full bg-gray-100/80 pb-20">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">Dialer</h1>
            <p className="mt-1 text-sm text-gray-500">Practice calls with AI scenarios</p>
          </div>
          {/* RingCentral Status — top right, visible but not intrusive */}
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 shadow-sm">
              <span className="text-sm font-medium text-gray-700">RingCentral:</span>
              {rcConnected === null ? (
                <span className="text-sm text-gray-500">Checking…</span>
              ) : rcConnected ? (
                <>
                  <span className="flex items-center gap-1 text-sm text-emerald-600">
                    <Link2 className="h-4 w-4" /> Connected
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="border-gray-300"
                    onClick={handleConnectRingCentral}
                    disabled={rcConnecting}
                  >
                    Reconnect
                  </Button>
                </>
              ) : (
                <>
                  <span className="flex items-center gap-1 text-sm text-red-600">
                    <Link2Off className="h-4 w-4" /> Not Connected
                  </span>
                  <Button
                    size="sm"
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                    onClick={handleConnectRingCentral}
                    disabled={rcConnecting}
                  >
                    {rcConnecting ? "Connecting…" : "Connect"}
                  </Button>
                </>
              )}
            </div>
            {rcError && (
              <div className="max-w-xs text-left">
                <p className="text-xs text-red-600" role="alert">
                  Connection failed: {rcError}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Common fix: In RingCentral Developer Portal, ensure Redirect URI exactly matches{" "}
                  <code className="rounded bg-gray-100 px-1">RINGCENTRAL_CALLBACK_URL</code> in backend .env (e.g.{" "}
                  <code className="rounded bg-gray-100 px-1">http://localhost:3001/auth/ringcentral/callback</code>).
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Case 1 — Not Connected: Show connect CTA, but allow demo */}
        {rcConnected === false && (
          <div
            className="rounded-xl border-2 border-dashed border-amber-200 bg-amber-50 p-8 text-center"
            role="region"
            aria-label="Connect RingCentral"
          >
            <Link2Off className="mx-auto h-12 w-12 text-amber-500" />
            <h2 className="mt-3 text-lg font-semibold text-gray-900">Connect RingCentral to Start Calling</h2>
            <p className="mt-1 text-sm text-gray-600">
              Link your RingCentral account to use the dialer and real calls. Or try a demo below.
            </p>
            <p className="mt-2 text-xs text-gray-500">
              Microphone and speakers (sound) are required for live transcription.
            </p>
            {!mediaAccessWarningShown && mediaAccess !== "granted" && (
              <Button
                variant="outline"
                size="sm"
                className="mt-3 border-amber-300 text-amber-800 hover:bg-amber-50"
                leftIcon={<Mic className="h-4 w-4" />}
                onClick={handleGrantMediaAccess}
                disabled={mediaAccess === "requesting"}
              >
                {mediaAccess === "requesting" ? "Requesting…" : mediaAccess === "denied" ? "Retry access" : "Grant microphone & sound access"}
              </Button>
            )}
            {mediaAccess === "granted" && (
              <p className="mt-3 text-sm text-emerald-600">Microphone & sound enabled</p>
            )}
            {mediaAccessWarningShown && mediaAccess === "denied" && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-3 text-amber-700 hover:bg-amber-50"
                onClick={handleGrantMediaAccess}
              >
                Retry access
              </Button>
            )}
            <Button
              className="mt-4 bg-emerald-600 text-white hover:bg-emerald-700"
              leftIcon={<Link2 className="h-5 w-5" />}
              onClick={handleConnectRingCentral}
              disabled={rcConnecting}
            >
              {rcConnecting ? "Redirecting…" : "Connect RingCentral"}
            </Button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,320px)_1fr]">
          <section className={cardBase}>
            <div className="flex flex-col items-center gap-4 p-6">
              <div className="flex flex-col items-center gap-2">
                <span
                  className={`flex h-16 w-16 items-center justify-center rounded-full ${
                    isActive ? "bg-emerald-100 text-emerald-600" : "bg-gray-100 text-gray-600"
                  }`}
                >
                  <Phone className="h-8 w-8" />
                </span>
                <p className="text-sm font-medium text-gray-700">
                  {isActive ? "Call in progress" : isEnded ? "Call ended" : "Ready to dial"}
                </p>
                {isActive && <p className="text-2xl font-bold tabular-nums text-gray-900">{formatTimer(callSeconds)}</p>}
              </div>

              {callState === "ready" && (
                <>
                  {!mediaAccessWarningShown && mediaAccess !== "granted" && (
                    <div className="w-full rounded-lg border border-amber-200 bg-amber-50 p-3">
                      <p className="text-sm font-medium text-amber-800">Microphone & sound required</p>
                      <p className="mt-0.5 text-xs text-amber-700">Allow access to use live transcription and hear calls</p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-2 w-full border-amber-300 text-amber-800 hover:bg-amber-100"
                        leftIcon={<Mic className="h-4 w-4" />}
                        onClick={handleGrantMediaAccess}
                        disabled={mediaAccess === "requesting"}
                      >
                        {mediaAccess === "requesting" ? "Requesting…" : mediaAccess === "denied" ? "Retry microphone & sound" : "Grant microphone & sound access"}
                      </Button>
                      {mediaAccess === "denied" && (
                        <p className="mt-2 text-xs text-amber-600">Access was denied. Use your browser settings to allow microphone, then retry.</p>
                      )}
                    </div>
                  )}
                  {mediaAccess === "granted" && (
                    <p className="flex items-center gap-1.5 text-sm text-emerald-600">
                      <Mic className="h-4 w-4" /> Microphone & sound enabled
                    </p>
                  )}
                  <div className="w-full space-y-2">
                    <label className="block text-sm font-medium text-gray-700">Select Scenario</label>
                    <div className="relative">
                      <select
                        value={scenario}
                        onChange={(e) => setScenario(e.target.value)}
                        className="w-full appearance-none rounded-lg border border-gray-300 bg-white py-2.5 pl-3 pr-10 text-sm text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      >
                        {DIALER_SCENARIOS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500" />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={simulateTranscript}
                    className={`w-full rounded-lg border border-dashed py-2 text-sm font-medium ${isListening ? "border-red-300 bg-red-50 text-red-700" : "border-gray-300 text-gray-600 hover:bg-gray-50"}`}
                  >
                    {isListening ? "Stop listening" : "Simulate transcript (speak)"}
                  </button>
                  <Button
                    className="w-full bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:ring-emerald-500 disabled:opacity-60"
                    leftIcon={<Phone className="h-5 w-5" />}
                    onClick={goToCall}
                    disabled={callStarting || rcConnected !== true}
                  >
                    {callStarting ? "Starting…" : rcConnected !== true ? "Connect RingCentral to start" : "Start Call"}
                  </Button>
                </>
              )}

              {isActive && (
                <>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      className="flex h-10 w-10 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                    >
                      {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnHold((h) => !h)}
                      className="flex h-10 w-10 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                    >
                      <Pause className="h-5 w-5" />
                    </button>
                  </div>
                  <Button
                    className="w-full bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500"
                    leftIcon={<PhoneOff className="h-5 w-5" />}
                    onClick={endCall}
                  >
                    End Call
                  </Button>
                  <div className="w-full pt-2">
                    <h3 className="mb-2 text-sm font-semibold text-gray-900">Quick Responses</h3>
                    <div className="space-y-2">
                      {QUICK_RESPONSES.map((r) => (
                        <button key={r} type="button" className="w-full rounded-lg border border-gray-200 bg-white py-2.5 px-3 text-left text-sm font-medium text-gray-700 hover:bg-gray-50">
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {isEnded && (
                <div className="w-full pt-2">
                  <h3 className="mb-2 text-sm font-semibold text-gray-900">Quick Responses</h3>
                  <div className="space-y-2">
                    {QUICK_RESPONSES.map((r) => (
                      <button key={r} type="button" className="w-full rounded-lg border border-gray-200 bg-white py-2.5 px-3 text-left text-sm font-medium text-gray-700 hover:bg-gray-50">
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          <div className="flex flex-col gap-6">
            <section className={cardBase}>
              <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-5 py-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-gray-600">
                    <FileText className="h-5 w-5" />
                  </span>
                  <h2 className="text-base font-semibold text-gray-900">
                    {isEnded ? "Transcript saved for review" : "Live Transcript"}
                  </h2>
                </div>
                {isActive && micStatus === "streaming" && (
                  <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                    <Mic className="h-3.5 w-3.5" /> Mic active
                  </span>
                )}
                {isActive && micStatus === "denied" && (
                  <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                    <MicOff className="h-3.5 w-3.5" /> Allow mic for live transcription
                  </span>
                )}
                {transcripts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTranscripts([])}
                    className="ml-auto rounded-lg px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                  >
                    Clear history
                  </button>
                )}
              </div>
              <div className="max-h-80 min-h-[140px] overflow-y-auto px-5 py-6">
                {(isActive || isEnded || transcripts.length > 0) ? (
                  <div className="space-y-3">
                    {transcripts.length === 0 ? (
                      <p className="text-sm text-gray-500">Transcript will appear here during the call. Speak or click &quot;Simulate transcript phrase&quot; to add text.</p>
                    ) : (
                      transcripts.map((t, i) => (
                        <div key={`${i}-${t.timestamp}`} className={t.speaker === "rep" ? "text-right" : "text-left"}>
                          <span className="text-xs font-medium text-gray-500">{t.speaker === "rep" ? "Rep" : "Customer"}</span>
                          <p className={`mt-0.5 text-sm ${t.speaker === "rep" ? "text-emerald-700 bg-emerald-50 rounded-lg px-3 py-2 inline-block" : "text-gray-700 bg-gray-100 rounded-lg px-3 py-2 inline-block"}`}>
                            {t.text || ""}
                          </p>
                        </div>
                      ))
                    )}
                    <div ref={transcriptEndRef} aria-hidden="true" />
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">Transcript will appear here. Click &quot;Simulate transcript phrase&quot; to try.</p>
                )}
              </div>
            </section>

            {isActive && (
              <div className="grid gap-6 sm:grid-cols-2">
                <section className="rounded-xl border border-violet-200 bg-violet-50/50 shadow-sm">
                  <div className="flex items-center gap-2 border-b border-violet-100 px-5 py-4">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-100 text-violet-600">
                      <Info className="h-5 w-5" />
                    </span>
                    <h2 className="text-base font-semibold text-gray-900">Real-Time Compliance Monitor</h2>
                    <span className="ml-auto flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                      <Activity className="h-3.5 w-3.5" /> Active
                    </span>
                  </div>
                  <div className="space-y-4 px-5 py-6">
                    <div>
                      <p className="text-sm font-medium text-gray-700">Compliance Score</p>
                      <p className="text-2xl font-bold text-gray-900">{Math.round((satisfiedRules.length / COMPLIANCE_RULE_IDS.length) * 100)}%</p>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-200">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${(satisfiedRules.length / COMPLIANCE_RULE_IDS.length) * 100}%`,
                            backgroundColor: satisfiedRules.length === COMPLIANCE_RULE_IDS.length ? "rgb(16 185 129)" : satisfiedRules.length > 0 ? "rgb(234 179 8)" : "rgb(239 68 68)",
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 pt-2">
                      {COMPLIANCE_ITEMS.map((item) => (
                        <div key={item.id} className="flex items-center gap-2">
                          {satisfiedRules.includes(item.id) ? (
                            <Check className="h-5 w-5 shrink-0 text-emerald-600" />
                          ) : (
                            <span className="h-5 w-5 shrink-0 rounded-full border-2 border-gray-300" />
                          )}
                          <span className={`text-sm ${satisfiedRules.includes(item.id) ? "font-medium text-gray-900" : "text-gray-600"}`}>{item.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                <section className={cardBase}>
                  <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-4">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-100 text-violet-600">
                      <Sparkles className="h-5 w-5" />
                    </span>
                    <h2 className="text-base font-semibold text-gray-900">AI Call Assistant</h2>
                  </div>
                  <div className="space-y-4 px-5 py-6">
                    <p className="text-sm font-medium text-gray-700">Quick Answers:</p>
                    <div className="flex flex-wrap gap-2">
                      {QUICK_ANSWERS.map((q) => (
                        <button key={q} type="button" className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-left text-sm font-medium text-gray-700 hover:bg-gray-100">
                          {q}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Ask anything about your prod"
                        className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-500 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                      />
                      <button type="button" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white hover:bg-violet-700">
                        <Search className="h-5 w-5" />
                      </button>
                    </div>
                    <p className="flex items-center justify-center gap-1.5 text-xs text-gray-500">
                      <Sparkles className="h-3.5 w-3.5" /> Ask a question to get instant answers
                    </p>
                  </div>
                </section>
              </div>
            )}

            <section className={cardBase}>
              <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-amber-600">
                  <Lightbulb className="h-5 w-5" />
                </span>
                <h2 className="text-base font-semibold text-gray-900">AI Coach</h2>
              </div>
              <div className="space-y-3 px-5 py-6">
                {isEnded ? (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Next Action</p>
                    <p className="mt-1 text-sm font-medium text-gray-800">
                      Attempt a follow-up call at a later time with a clear introduction and purpose to engage the customer.
                    </p>
                  </div>
                ) : (
                  AI_COACH_PROMPTS.map((prompt, i) => (
                    <div
                      key={i}
                      className={`rounded-lg border p-4 text-sm font-medium text-gray-800 ${i === 0 ? "border-sky-200 bg-sky-50/80" : "border-violet-200 bg-violet-50/50"}`}
                    >
                      {prompt}
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className={cardBase}>
              <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <h2 className="text-base font-semibold text-gray-900">Compliance</h2>
                <span className="ml-auto text-sm font-medium text-gray-500">
                  {Math.round((satisfiedRules.length / COMPLIANCE_RULE_IDS.length) * 100)}%
                </span>
              </div>
              <ul className="space-y-3 px-5 py-6">
                {COMPLIANCE_ITEMS.map((item) => (
                  <li key={item.id} className="flex items-center gap-3">
                    {satisfiedRules.includes(item.id) ? (
                      <Check className="h-5 w-5 shrink-0 text-emerald-600" />
                    ) : (
                      <span className="h-5 w-5 shrink-0 rounded-full border-2 border-gray-300" />
                    )}
                    <span className={`text-sm font-medium ${satisfiedRules.includes(item.id) ? "text-gray-900" : "text-gray-500"}`}>
                      {item.label}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {isEnded && savedCall?.ringcentralCallId && currentCallId && (
              <section className={cardBase}>
                <h2 className="border-b border-gray-100 px-5 py-4 text-base font-semibold text-gray-900">RingCentral Recording</h2>
                <div className="p-5">
                  <RcRecordingPlayer callId={currentCallId} />
                </div>
              </section>
            )}

            {isEnded && (
              <section className={cardBase}>
                <h2 className="border-b border-gray-100 px-5 py-4 text-base font-semibold text-gray-900">Call Disposition</h2>
                <div className="grid gap-6 p-5 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Call Outcome *</label>
                    <div className="relative mt-1">
                      <select
                        value={callOutcome}
                        onChange={(e) => setCallOutcome(e.target.value)}
                        className="w-full appearance-none rounded-lg border border-gray-300 bg-white py-2.5 pl-3 pr-10 text-sm text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      >
                        <option value="">Select outcome</option>
                        {CALL_OUTCOMES.map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Call Notes</label>
                    <textarea
                      value={callNotes}
                      onChange={(e) => setCallNotes(e.target.value)}
                      rows={4}
                      className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      placeholder="Summarize the call..."
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-3 border-t border-gray-100 px-5 py-4">
                  <Button variant="outline" className="border-gray-300 text-gray-700 hover:bg-gray-50" onClick={resetToDialer}>
                    Discard
                  </Button>
                  <Button
                    className="bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:ring-emerald-500"
                    leftIcon={<Check className="h-5 w-5" />}
                    onClick={async () => {
                      if (currentCallId) {
                        try {
                          await api.updateCall(currentCallId, {
                            callOutcome: callOutcome || null,
                            callNotes: callNotes || null,
                          });
                        } catch {
                          // Ignore save errors
                        }
                      }
                      resetToDialer();
                    }}
                  >
                    Save Call
                  </Button>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      <a
        href="#"
        className="fixed bottom-6 right-6 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg hover:from-violet-600 hover:to-indigo-700"
        aria-label="Open chat"
      >
        <MessageCircle className="h-6 w-6" />
      </a>
    </div>
  );
}
