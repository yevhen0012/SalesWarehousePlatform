"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useWebSocket } from "@/lib/websocket";
import { useMicrophoneStream } from "@/hooks/useMicrophoneStream";
import { api } from "@/lib/api";
import {
  requestMicPermission,
  getMicErrorMessage,
  requestSoundPermission,
  checkSoundPermission as checkSoundPermissionLib,
} from "@/lib/mediaPermissions";

// Extend Window interface to include webkitAudioContext for Safari compatibility
declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

import {
  Mic,
  MicOff,
  Pause,
  Phone,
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
  AlertTriangle,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { toast } from "sonner";
import { useUser } from "@/contexts/UserContext";

/** URL structure:
 *  /dashboard/rep-portal           = first screen (Rep Portal home)
 *  /dashboard/rep-portal/dialer     = demo dialer page (ready to dial)
 *  /dashboard/rep-portal/dialer/call   = call page (in progress)
 *  /dashboard/rep-portal/dialer/ended  = call ended (disposition)
 */
export const DIALER_BASE = "/dashboard/rep-portal/dialer";

/**
 * RingCentral Embeddable widget — usage and configuration
 *
 * Docs:
 * - App registration: https://ringcentral.github.io/ringcentral-embeddable/docs/app-registration/
 * - App development: https://ringcentral.github.io/ringcentral-embeddable/docs/app-development/
 * - Initialization (iframe): https://ringcentral.github.io/ringcentral-embeddable/docs/initialization/
 *
 * We embed via iframe as recommended:
 *   <iframe allow="autoplay; microphone"
 *           src="https://apps.ringcentral.com/integration/ringcentral-embeddable/latest/app.html?clientId=...&appServer=...&defaultCallWith=ringout" />
 *
 * clientId and appServer are passed from NEXT_PUBLIC env so we use a dedicated
 * Embeddable app (no shared demo client). See:
 *   - NEXT_PUBLIC_RINGCENTRAL_CLIENT_ID
 *   - NEXT_PUBLIC_RINGCENTRAL_SERVER (defaults to https://platform.ringcentral.com)
 */
const RC_EMBEDDABLE_BASE = "https://apps.ringcentral.com/integration/ringcentral-embeddable/latest/app.html";
const RC_CLIENT_ID = process.env.NEXT_PUBLIC_RINGCENTRAL_CLIENT_ID;
const RC_APP_SERVER = process.env.NEXT_PUBLIC_RINGCENTRAL_SERVER ?? "https://platform.ringcentral.com";

// WebRTC (browser) works in Safari; RingOut does not give us capturable audio in Safari. Tab-share customer audio still fails in Safari (getDisplayMedia audio unsupported); full Safari support needs Web Phone SDK with direct track capture.
const RC_WIDGET_PARAMS = new URLSearchParams({
  defaultCallWith: "browser", // WebRTC: mic + speaker in browser. Use "ringout" for phone-rings-first flow.
  enableFromNumberSetting: "1",
});

if (RC_CLIENT_ID) {
  RC_WIDGET_PARAMS.set("clientId", RC_CLIENT_ID);
}
if (RC_APP_SERVER) {
  RC_WIDGET_PARAMS.set("appServer", RC_APP_SERVER);
}

const RC_WIDGET_SRC = `${RC_EMBEDDABLE_BASE}?${RC_WIDGET_PARAMS.toString()}`;

/** When true, rep (mic) + customer (tab share) are sent to AssemblyAI for separate live transcript. */
const USE_ASSEMBLYAI_LIVE_TRANSCRIPTION = true;

const DIALER_SCENARIOS = [
  { id: "inbound", label: "Inbound Inquiry" },
  { id: "outbound", label: "Outbound Cold Call" },
  { id: "objection", label: "Objection Heavy" },
  { id: "compliance-risk", label: "Compliance Risk" },
  { id: "hostile", label: "Hostile Customer" },
];

const COMPLIANCE_RULE_IDS = ["introduced_company", "stated_purpose", "asked_consent", "recording_disclosure"] as const;

/** Map DB compliance.satisfied rules to standard checklist ids */
function mapDbSatisfiedToStandardIds(
  satisfied: Array<{ name: string; category: string }>
): string[] {
  const ids: string[] = [];
  for (const s of satisfied) {
    const n = s.name.toLowerCase();
    const c = s.category.toLowerCase();
    if ((c.includes("disclosure") && (n.includes("record") || n.includes("recording")))) ids.push("recording_disclosure");
    else if ((c.includes("disclosure") && (n.includes("intro") || n.includes("company")))) ids.push("introduced_company");
    else if (n.includes("purpose") || c.includes("purpose")) ids.push("stated_purpose");
    else if (c.includes("consent")) ids.push("asked_consent");
  }
  return [...new Set(ids)];
}
const COMPLIANCE_ITEMS: { id: (typeof COMPLIANCE_RULE_IDS)[number]; label: string }[] = [
  { id: "introduced_company", label: "Introduced yourself and company" },
  { id: "stated_purpose", label: "Stated purpose of call" },
  { id: "asked_consent", label: "Asked for consent to continue" },
  { id: "recording_disclosure", label: "Disclosed recording (if applicable)" },
];

/** Demo phrases that trigger compliance rules when sent as simulate-transcript */
const COMPLIANCE_DEMO_PHRASES: { label: string; text: string; speaker?: "rep" | "customer" }[] = [
  { label: "Opening (intro + consent)", text: "Hi, this is John from Acme Solutions. Is now a good time to talk?", speaker: "rep" },
  { label: "Stated purpose", text: "I'm calling about a solution that could help streamline your operations.", speaker: "rep" },
  { label: "Recording disclosure", text: "This call is being recorded for quality assurance.", speaker: "rep" },
  { label: "Customer objection", text: "Who is this? How did you get my number? I'm really busy right now...", speaker: "customer" },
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

const CALL_OUTCOMES = ["Conversion / Booked", "Qualified Lead", "Follow Up Required", "Not Interested", "Wrong Number", "No Decision Maker", "Other"];

/** RingCentral-style dialpad keys: digit + optional letters (2–9) */
const DIALPAD_KEYS: { digit: string; letters?: string }[] = [
  { digit: "1", letters: "" },
  { digit: "2", letters: "ABC" },
  { digit: "3", letters: "DEF" },
  { digit: "4", letters: "GHI" },
  { digit: "5", letters: "JKL" },
  { digit: "6", letters: "MNO" },
  { digit: "7", letters: "PQRS" },
  { digit: "8", letters: "TUV" },
  { digit: "9", letters: "WXYZ" },
  { digit: "*", letters: "" },
  { digit: "0", letters: "+" },
  { digit: "#", letters: "" },
];

const cardBase = "rounded-xl border border-border-default bg-surface";

function formatTimer(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export type CallState = "ready" | "in_progress" | "ended";

/** Compliance evaluation: incall = use WebSocket state; simulation = call simulate API on end */
export type ComplianceEvaluationType = "simulation" | "incall";

type Props = { callState: CallState; complianceEvaluationType?: ComplianceEvaluationType };

type TranscriptEntry = { speaker: "rep" | "customer" | "ai"; text: string; timestamp: number };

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
    return <p className="text-sm text-text-muted">Loading recording…</p>;
  }
  if (status === "error") {
    return (
      <p className="text-sm text-accent-amber">Recording not available. It may take a moment after the call ends.</p>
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

export function DemoDialerContent({ callState, complianceEvaluationType = "incall" }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, orgs, platformRole } = useUser();
  const [scenario, setScenario] = useState("outbound");
  const [satisfiedRules, setSatisfiedRules] = useState<string[]>([]);
  const [violatedRules, setViolatedRules] = useState<
    Array<{ id?: string; name: string; severity: string; matchedIn: string }>
  >([]);
  /** Compliance score 0–100 from backend (real-time); null = derive from satisfiedRules */
  const [complianceScore, setComplianceScore] = useState<number | null>(null);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [muted, setMuted] = useState(false);
  const [micRetryTrigger, setMicRetryTrigger] = useState(0);
  const [onHold, setOnHold] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [callOutcome, setCallOutcome] = useState("");
  const [callNotes, setCallNotes] = useState("");
  const [callId, setCallId] = useState<string | null>(null);
  const [callStarting, setCallStarting] = useState(false);
  const [savedCall, setSavedCall] = useState<{ ringcentralCallId?: string | null; duration?: number | null } | null>(null);
  /** Sound (playback) permission: locked until user allows via gesture. Keep one AudioContext alive so unlock persists. */
  type SoundStatus = "locked" | "unlocked" | "checking";
  const [soundStatus, setSoundStatus] = useState<SoundStatus>("locked");
  const soundContextRef = useRef<AudioContext | null>(null);
  /** Number in "To" field (dialpad + manual input) */
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const callSecondsRef = useRef(0);
  const transcriptsRef = useRef<TranscriptEntry[]>([]);
  const savedCallRef = useRef<{ ringcentralCallId?: string | null; duration?: number | null } | null>(null);
  const suppressDisconnectPersistenceRef = useRef(false);
  const disconnectPersistedForCallRef = useRef<string | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);

  /** RingCentral: required to make calls. User-specific OAuth. */
  const [rcConnected, setRcConnected] = useState<boolean | null>(null);
  const [rcConnecting, setRcConnecting] = useState(false);

  const [wsToken, setWsToken] = useState<string | null>(null);
  useEffect(() => {
    api.getWsToken().then((r) => setWsToken(r.token)).catch(() => setWsToken(null));
  }, []);

  const lastSimulateRef = useRef<{ text: string; ts: number } | null>(null);
  const alertedViolationsRef = useRef<Set<string>>(new Set());
  const recognitionRef = useRef<{ start: () => void; stop: () => void } | null>(null);
  const wsLogOnceRef = useRef(false);
  const [isListening, setIsListening] = useState(false);
  const [assistantQuery, setAssistantQuery] = useState("");
  const [assistantReplyLoading, setAssistantReplyLoading] = useState(false);
  const [assistantMessages, setAssistantMessages] = useState<Array<{ text: string; timestamp: number }>>([]);
  /** AssemblyAI STT stream for AI assistant: accumulated final + current partial */
  const [assistantTranscriptAccumulated, setAssistantTranscriptAccumulated] = useState("");
  const [assistantTranscriptPartial, setAssistantTranscriptPartial] = useState("");
  /** RAG suggestion derived from assistant transcript (backend) */
  const [assistantSuggestion, setAssistantSuggestion] = useState("");
  const [bookingsEnabled, setBookingsEnabled] = useState(true);
  const [hasReachedCallLimit, setHasReachedCallLimit] = useState(false);
  const assistantTranscript = [assistantTranscriptAccumulated, assistantTranscriptPartial].filter(Boolean).join(" ");
  const hasDialerAccess =
    platformRole === "super_admin" || !!user?.organizationId || (orgs?.length ?? 0) > 0;

  useEffect(() => {
    Promise.all([api.getSettings(), api.getTodayGoals()])
      .then(([settings, todayGoals]) => {
        setBookingsEnabled(settings.performance?.bookingsEnabled ?? true);
        setHasReachedCallLimit(
          todayGoals.targets.calls > 0 && todayGoals.calls >= todayGoals.targets.calls
        );
      })
      .catch(() => {
        setBookingsEnabled(true);
        setHasReachedCallLimit(false);
      });
  }, []);

  const handleWsMessage = useCallback((data: unknown) => {
    if (!wsLogOnceRef.current) {
      wsLogOnceRef.current = true;
      console.log("%c[Rep Portal] WS connected — [Live transcript] / [Compliance] / [RAG Assistant] logs will appear here when you're in a call.", "color: #059669; font-weight: bold;");
    }
    const msg = (data as {
      type?: string;
      speaker?: string;
      text?: string;
      timestamp?: number;
      satisfiedRules?: string[];
      violatedRules?: Array<{ id?: string; name: string; severity: string; matchedIn: string }>;
      score?: number;
      transcript?: string;
      isFinal?: boolean;
      endOfTurn?: boolean;
    }) ?? {};
    const text = typeof msg.text === "string" ? msg.text.trim() : "";
    // AssemblyAI mode: backend sends transcript events (partial then final). Replace last line for same speaker to avoid duplicates.
    if (USE_ASSEMBLYAI_LIVE_TRANSCRIPTION && msg.type === "transcript" && text) {
      const last = lastSimulateRef.current;
      if (last && last.text === text && Date.now() - last.ts < 2500) {
        lastSimulateRef.current = null;
        return;
      }
      const speaker = (msg.speaker === "rep" || msg.speaker === "customer" || msg.speaker === "ai"
        ? msg.speaker
        : "rep") as "rep" | "customer" | "ai";
      const isFinal = msg.isFinal !== false;
      const ts = typeof msg.timestamp === "number" ? msg.timestamp : Math.floor(Date.now() / 1000);
      const entry: TranscriptEntry = { speaker, text, timestamp: ts };
      setTranscripts((prev) => {
        const lastEntry = prev.length > 0 ? prev[prev.length - 1] : null;
        const sameSpeaker = lastEntry?.speaker === speaker;
        // Partial or final for same speaker: replace last line so we don't show "can" / "can you" / "can you hear" as separate rows
        if (sameSpeaker) {
          return prev.length === 0 ? [entry] : [...prev.slice(0, -1), entry];
        }
        return [...prev, entry];
      });
    }
    if (msg.type === "compliance") {
      console.log("[Compliance] step — received", { score: msg.score, satisfiedCount: msg.satisfiedRules?.length, violatedCount: msg.violatedRules?.length });
      if (Array.isArray(msg.satisfiedRules)) setSatisfiedRules(msg.satisfiedRules);
      if (typeof msg.score === "number") setComplianceScore(Math.round(msg.score));
      if (Array.isArray(msg.violatedRules)) {
        setViolatedRules(msg.violatedRules);
        if (msg.violatedRules.length > 0) {
          const newOnes = msg.violatedRules.filter((v) => !alertedViolationsRef.current.has(v.name));
          if (newOnes.length > 0) {
            newOnes.forEach((v) => alertedViolationsRef.current.add(v.name));
            const names = newOnes.map((v) => v.name).join(", ");
            toast.error(`Compliance violation detected: ${names}`, { duration: 8000 });
          }
        }
      }
    }
    if (msg.type === "assistant-transcript" && typeof msg.transcript === "string") {
      console.log("[RAG Assistant] step — received assistant-transcript", { isFinal: msg.isFinal, text: msg.transcript.slice(0, 80) });
      if (msg.isFinal) {
        setAssistantTranscriptAccumulated((prev) => (prev ? `${prev} ${msg.transcript}`.trim() : msg.transcript) ?? "");
        setAssistantTranscriptPartial("");
      } else {
        setAssistantTranscriptPartial(msg.transcript);
      }
    }
    if (msg.type === "assistant-suggestion" && typeof (msg as { text?: string }).text === "string") {
      const suggestionText = (msg as { text: string }).text;
      console.log("[RAG Assistant] step — received assistant-suggestion", { text: suggestionText.slice(0, 80) });
      setAssistantSuggestion(suggestionText);
    }
    if (msg.type === "assistant-message" && typeof (msg as { text?: string }).text === "string") {
      const assistantMessage = (msg as { text: string }).text.trim();
      if (!assistantMessage) return;
      setAssistantMessages((prev) => {
        if (prev[prev.length - 1]?.text === assistantMessage) return prev;
        return [...prev, { text: assistantMessage, timestamp: msg.timestamp ?? Math.floor(Date.now() / 1000) }].slice(-12);
      });
    }
  }, []);

  const { status: wsStatus, send } = useWebSocket({
    token: wsToken,
    path: "ws",
    connect: !!wsToken,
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
  // Handle OAuth callback: only show widget when backend confirms token is in DB (never trust URL alone)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const isOAuthCallback = params.get("rc") === "connected";
    if (isOAuthCallback && !oauthHandledRef.current) {
      oauthHandledRef.current = true;
      setRcConnecting(false);
      fetchRcStatus()
        .then((connected) => {
          setRcConnected(connected);
          if (!connected) {
            router.replace(`${DIALER_BASE}?error=ringcentral_token_not_saved`, { scroll: false });
          }
        })
        .catch(() => setRcConnected(false))
        .finally(() => {
          if (!window.location.search.includes("error=")) {
            router.replace(DIALER_BASE, { scroll: false });
          }
        });
    } else if (!isOAuthCallback) {
      fetchRcStatus();
    }
  }, [fetchRcStatus, router]);

  // Poll status every 2s when not connected — catches late OAuth callback or stale UI
  useEffect(() => {
    if (rcConnected === true) return;
    const intervalId = setInterval(() => fetchRcStatus(), 2000);
    return () => {
      clearInterval(intervalId);
    };
  }, [rcConnected, fetchRcStatus]);

  /** Check if sound is allowed. Only "unlocked" when the user has clicked Allow sound and our context is still running. */
  const checkSoundPermission = useCallback(() => {
    if (checkSoundPermissionLib() === "unsupported") {
      setSoundStatus("locked");
      return;
    }
    if (soundContextRef.current?.state === "running") {
      setSoundStatus("unlocked");
      return;
    }
    setSoundStatus("locked");
  }, []);

  /** Unlock sound on user gesture. Keep one AudioContext alive so the document stays allowed to play. */
  const allowSound = useCallback(async () => {
    setSoundStatus("checking");
    if (soundContextRef.current) {
      try {
        soundContextRef.current.close();
      } catch {
        // ignore
      }
      soundContextRef.current = null;
    }
    const { context, state, message } = await requestSoundPermission();
    if (context) soundContextRef.current = context;
    setSoundStatus(state === "unlocked" ? "unlocked" : "locked");
    if (state === "unlocked") {
      toast.success(message, { duration: 4000 });
    } else {
      toast.error(message, { duration: 8000 });
    }
  }, []);

  useEffect(() => {
    if (rcConnected !== true) return;
    checkSoundPermission();
  }, [rcConnected, checkSoundPermission]);

  useEffect(() => {
    return () => {
      if (soundContextRef.current) {
        try {
          soundContextRef.current.close();
        } catch {
          // ignore
        }
        soundContextRef.current = null;
      }
    };
  }, []);

  /** Request microphone (and optionally resume AudioContext) on user gesture before RingCentral connect. */
  const initializeWebRTC = async () => {
    const micResult = await requestMicPermission({
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      sampleRate: 16000,
    });
    if (!micResult.ok) {
      throw new Error(getMicErrorMessage(micResult));
    }
    micResult.stream.getTracks().forEach((t) => t.stop());
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      const audioContext = new Ctx();
      if (audioContext.state === "suspended") await audioContext.resume();
      try {
        audioContext.close();
      } catch {
        // ignore
      }
    }
  };

  const handleConnectRingCentral = async () => {
    setRcConnecting(true);
    try {
      await initializeWebRTC();
      const { url } = await api.getRingCentralInitUrl();
      window.location.href = url;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to connect.";
      toast.error(msg, { duration: 8000 });
      setRcConnecting(false);
    }
  };

  const rcErrorParam = searchParams.get("error");
  const rcErrorDetails = searchParams.get("details");
  const rcError = rcErrorParam?.startsWith("ringcentral")
    ? rcErrorParam.replace("ringcentral_", "").replace(/_/g, " ") + (rcErrorDetails ? `: ${rcErrorDetails}` : "")
    : null;

  const currentCallId = searchParams.get("callId") ?? callId;
  callSecondsRef.current = callSeconds;
  transcriptsRef.current = transcripts;
  savedCallRef.current = savedCall;

  /** When on call page without callId, create a call and set URL so join-call, audio, end-call, and save work. */
  const callPageMissingId = callState === "in_progress" && !currentCallId;
  useEffect(() => {
    if (!callPageMissingId) return;
    let cancelled = false;
    api
      .startCall()
      .then(({ id }) => {
        if (cancelled) return;
        setCallId(id);
        router.replace(`${DIALER_BASE}/call?callId=${id}`, { scroll: false });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [callPageMissingId, router, api]);

  useEffect(() => {
    const handleReset = () => {
      router.replace(DIALER_BASE);
      setCallId(null);
      setCallSeconds(0);
      setCallOutcome("");
      setCallNotes("");
      setSatisfiedRules([]);
      setViolatedRules([]);
      alertedViolationsRef.current.clear();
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

  /** Optional: tab/call audio stream (getDisplayMedia) so STT hears both sides of the call */
  const [callStream, setCallStream] = useState<MediaStream | null>(null);
  const [callStreamRequesting, setCallStreamRequesting] = useState(false);

  const { status: micStatus } = useMicrophoneStream({
    enabled: callState === "in_progress" && !!currentCallId && !!send,
    callId: currentCallId ?? null,
    send,
    uploadAudio: USE_ASSEMBLYAI_LIVE_TRANSCRIPTION,
    muted,
    callStream,
    retryTrigger: micRetryTrigger,
  });

  const startCallStream = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      console.log('[Call Stream] getDisplayMedia not supported');
      toast.error('Screen sharing not supported. Try Chrome or Edge.', { duration: 5000 });
      return;
    }

    setCallStreamRequesting(true);

    try {
      // Capture current tab with all audio from that tab. preferCurrentTab focuses the picker on this tab.
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'browser' } as MediaTrackConstraints,
        audio: true,
        preferCurrentTab: true,
      } as DisplayMediaStreamOptions & { preferCurrentTab?: boolean });
      
      // Debug audio tracks
      const audioTracks = stream.getAudioTracks();
      console.log('[Call Stream] Audio tracks captured:', {
        count: audioTracks.length,
        tracks: audioTracks.map(t => ({
          label: t.label,
          enabled: t.enabled,
          muted: t.muted,
          settings: t.getSettings()
        }))
      });
      
      if (audioTracks.length === 0) {
        toast.error('No tab audio captured. When sharing, check "Share tab audio" in the dialog, then try again.', { duration: 6000 });
        console.warn('[Call Stream] No audio tracks - user may have unchecked "Share tab audio"');
        setCallStream(stream);
      } else {
        setCallStream(stream);
        toast.success('All audio from this tab is now included. Both sides will be transcribed.', { duration: 4000 });
      }
      
      setCallStreamRequesting(false);
      
    } catch (err: unknown) {
      console.error('[Call Stream] Failed to capture system audio:', err);
      setCallStreamRequesting(false);
      const message =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Screen sharing denied. Use "Include call audio" again and allow when prompted.'
          : err instanceof Error && err.name === 'NotSupportedError'
            ? 'Screen sharing not supported. Try Chrome or Edge.'
            : err instanceof Error
              ? err.message
              : 'Failed to share tab for call audio.';
      toast.error(message, { duration: 6000 });
    }
  }, []);

  const stopCallStream = useCallback(() => {
    callStream?.getTracks().forEach((t) => t.stop());
    setCallStream(null);
  }, [callStream]);

  useEffect(() => {
    if (callState !== "in_progress") {
      stopCallStream();
    }
  }, [callState, stopCallStream]);

  /** Auto-start browser speech recognition when in a call. With AssemblyAI off we use browser STT only for live transcript. */
  const inCall = callState === "in_progress";
  const shouldListen =
    inCall &&
    !!currentCallId &&
    !!send &&
    wsStatus === "open" &&
    (USE_ASSEMBLYAI_LIVE_TRANSCRIPTION ? micStatus === "streaming" : true);
  useEffect(() => {
    if (!shouldListen) {
      stopListening();
      return;
    }
    startListening();
    return () => {
      stopListening();
    };
  }, [shouldListen]);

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

  // On ended page: fetch saved call, transcript, violations, and compliance (synced with DB)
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
              speaker:
                t.speaker === "rep" || t.speaker === "customer" || t.speaker === "ai"
                  ? t.speaker
                  : "customer",
              text: t.text,
              timestamp: new Date(t.timestamp).getTime() / 1000,
            }))
          );
        }
        // Sync compliance checklist, violations, and score from DB
        if (call.compliance) {
          const standardIds = mapDbSatisfiedToStandardIds(call.compliance.satisfied);
          setSatisfiedRules(standardIds);
          setViolatedRules(
            call.compliance.violated.map((v) => ({
              id: v.id,
              name: v.name,
              severity: v.severity,
              matchedIn: v.matchedIn,
            }))
          );
          if (typeof call.compliance.score === "number") setComplianceScore(Math.round(call.compliance.score));
        } else if (call.complianceScore != null) {
          setComplianceScore(Math.round(call.complianceScore));
        }
        if (!call.compliance && call.violations?.length) {
          setViolatedRules(
            call.violations.map((v) => ({
              name: v.rule?.name ?? v.violationType,
              severity: v.rule?.severity ?? "Medium",
              matchedIn: "rep",
            }))
          );
        }
      })
      .catch(() => {});
  }, [callState, currentCallId]);

  const goToCall = useCallback(async () => {
    setCallStarting(true);
    try {
      const { id } = await api.startCall();
      setCallId(id);
      router.push(`${DIALER_BASE}/call?callId=${id}`);
    } catch {
    } finally {
      setCallStarting(false);
    }
  }, [router]);

  const persistDisconnectedCall = useCallback((id: string) => {
    if (suppressDisconnectPersistenceRef.current || disconnectPersistedForCallRef.current === id) return;
    disconnectPersistedForCallRef.current = id;
    void api
      .disconnectCall(id, savedCallRef.current?.duration ?? callSecondsRef.current, transcriptsRef.current)
      .catch(() => {});
  }, []);

  const persistCompletedCall = async (id: string) => {
    try {
      suppressDisconnectPersistenceRef.current = true;
      let scoreToSave: number;
      if (complianceEvaluationType === "simulation") {
        const repTranscript = transcripts.filter((t) => t.speaker === "rep").map((t) => t.text).join(" ");
        const customerTranscript = transcripts.filter((t) => t.speaker === "customer").map((t) => t.text).join(" ");
        const aiTranscript = transcripts.filter((t) => t.speaker === "ai").map((t) => t.text).join(" ");
        const res = await api.simulateComplianceTranscript(repTranscript, customerTranscript, aiTranscript);
        scoreToSave = res?.score ?? compliancePercentage;
      } else {
        scoreToSave = compliancePercentage;
      }
      await api.endCall(id, savedCall?.duration ?? callSeconds, scoreToSave, transcripts);
    } catch {
      // Ignore completion persistence errors
    }
  };

  const endCall = async () => {
    suppressDisconnectPersistenceRef.current = true;
    if (timerRef.current) clearInterval(timerRef.current);
    const id = currentCallId;
    if (id && send) {
      send({ event: "end-call", data: { callId: id } });
      await persistCompletedCall(id);
    }
    setCallNotes(
      "The customer was initially confused and frustrated, questioning the identity of the caller and expressing that they were busy."
    );
    router.push(id ? `${DIALER_BASE}/ended?callId=${id}` : `${DIALER_BASE}/ended`);
  };

  /** When user hangs up in the RC widget (red button), show Call Disposition by navigating to ended. */
  const endCallTriggeredForCallRef = useRef<string | null>(null);
  useEffect(() => {
    if (callState !== "in_progress" || !currentCallId) return;
    const handleMessage = (e: MessageEvent) => {
      const data = e.data;
      if (!data || typeof data.type !== "string") return;
      if (data.type === "rc-call-end-notify") {
        if (endCallTriggeredForCallRef.current === currentCallId) return;
        endCallTriggeredForCallRef.current = currentCallId;
        endCall();
      }
      const noActiveCall = data.call == null || (Array.isArray(data.call) && data.call.length === 0);
      if (data.type === "rc-active-call-notify" && noActiveCall && callSecondsRef.current > 0) {
        if (endCallTriggeredForCallRef.current === currentCallId) return;
        endCallTriggeredForCallRef.current = currentCallId;
        endCall();
      }
    };
    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, [callState, currentCallId, endCall]);

  useEffect(() => {
    if (callState !== "in_progress" || !currentCallId) return;
    suppressDisconnectPersistenceRef.current = false;
    disconnectPersistedForCallRef.current = null;
  }, [callState, currentCallId]);

  useEffect(() => {
    if (callState !== "in_progress" || !currentCallId) return;
    return () => {
      persistDisconnectedCall(currentCallId);
    };
  }, [callState, currentCallId, persistDisconnectedCall]);

  useEffect(() => {
    if (callState !== "in_progress" || !currentCallId) return;
    const handlePageHide = () => {
      persistDisconnectedCall(currentCallId);
    };
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [callState, currentCallId, persistDisconnectedCall]);

  /** When user starts a call from the RC widget (green dial button), auto-create our call and go to call page so live transcript runs. */
  const rcCallStartedHandledRef = useRef(false);
  useEffect(() => {
    if (callState !== "ready" && callState !== "ended") return;
    const handleMessage = (e: MessageEvent) => {
      const data = e.data;
      if (!data || typeof data.type !== "string") return;
      if (data.type !== "rc-active-call-notify") return;
      const hasActiveCall = data.call != null && !(Array.isArray(data.call) && data.call.length === 0);
      if (!hasActiveCall || rcCallStartedHandledRef.current) return;
      rcCallStartedHandledRef.current = true;
      goToCall();
    };
    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, [callState, goToCall]);

  /** Reset so next widget call (including calling the same person again) can trigger auto goToCall again. */
  useEffect(() => {
    if (callState === "ready" || callState === "ended") rcCallStartedHandledRef.current = false;
  }, [callState]);

  /** Show friendly toast when RingCentral widget reports call errors (e.g. firstLegConnectFailed). */
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      const data = e.data;
      if (!data || typeof data !== "object") return;
      const msg = (data.message ?? data.error ?? (data.type && String(data.type).includes("error") ? data.type : "")).toString();
      if (!msg) return;
      const lower = msg.toLowerCase();
      if (lower.includes("firstlegconnectfailed") || lower.includes("first leg") || lower.includes("ringouterrors")) {
        toast.error(
          "Your phone didn't connect. Answer when your RingCentral number rings, or check that your number is correct in RingCentral.",
          { duration: 10000 }
        );
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const resetToDialer = () => {
    endCallTriggeredForCallRef.current = null;
    router.replace(DIALER_BASE);
    setCallId(null);
    setCallSeconds(0);
    setCallOutcome("");
    setCallNotes("");
    setSatisfiedRules([]);
    setViolatedRules([]);
    setComplianceScore(null);
    setTranscripts([]);
    setAssistantTranscriptAccumulated("");
    setAssistantTranscriptPartial("");
    setAssistantSuggestion("");
    setAssistantMessages([]);
    setSavedCall(null);
    requestAnimationFrame(() => document.querySelector("main")?.scrollTo({ top: 0, behavior: "auto" }));
  };

  const startListening = () => {
    if (recognitionRef.current) return; // already running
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

  const speakAssistantReply = useCallback((text: string) => {
    if (typeof window === "undefined" || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== "function") {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    window.speechSynthesis.speak(utterance);
  }, []);

  const submitAssistantReply = useCallback(
    async (query: string) => {
      if (callState !== "in_progress" || !currentCallId) {
        toast.error("Start a live call before using the AI assistant.");
        return;
      }
      if (!send || wsStatus !== "open") {
        toast.error("The AI assistant is temporarily unavailable while the call reconnects.");
        return;
      }
      const trimmedQuery = query.trim();
      if (!trimmedQuery) return;

      setAssistantReplyLoading(true);
      let responseText = "";
      try {
        const response = await api.generateAssistantReply({
          query: trimmedQuery,
          callId: currentCallId,
          transcripts,
        });
        responseText = response.text?.trim() ?? "";
      } catch {
        toast.error("Failed to generate an AI reply.");
        setAssistantReplyLoading(false);
        return;
      }
      setAssistantReplyLoading(false);
      if (!responseText) return;

      // Send the raw AI text first so the backend can append it to the shared transcript
      // and evaluate compliance/prompts before the browser speaks it aloud.
      send({
        event: "assistant-response",
        data: { callId: currentCallId, text: responseText },
      });
      speakAssistantReply(responseText);
      setAssistantQuery("");
    },
    [callState, currentCallId, send, speakAssistantReply, transcripts, wsStatus]
  );

  /** Real-time compliance check: when transcript updates, run simulate API (debounced) and update compliance UI. Violations are saved only on Save Call. */
  useEffect(() => {
    if (USE_ASSEMBLYAI_LIVE_TRANSCRIPTION && callState === "in_progress") return;
    if (transcripts.length === 0) return;
    const repTranscript = transcripts.filter((t) => t.speaker === "rep").map((t) => t.text).join(" ");
    const customerTranscript = transcripts.filter((t) => t.speaker === "customer").map((t) => t.text).join(" ");
    const aiTranscript = transcripts.filter((t) => t.speaker === "ai").map((t) => t.text).join(" ");
    if (!repTranscript.trim() && !customerTranscript.trim() && !aiTranscript.trim()) return;
    const timer = setTimeout(() => {
      api
        .simulateComplianceTranscript(repTranscript, customerTranscript, aiTranscript)
        .then((res) => {
          const standardIds = mapDbSatisfiedToStandardIds(res.satisfied);
          setSatisfiedRules(standardIds);
          setComplianceScore(Math.round(res.score));
          setViolatedRules(
            res.violated.map((v) => ({
              id: v.id,
              name: v.name,
              severity: v.severity,
              matchedIn: v.matchedIn,
            }))
          );
        })
        .catch(() => {});
    }, 150);
    return () => clearTimeout(timer);
  }, [callState, transcripts]);

  const isActive = callState === "in_progress";
  const isEnded = callState === "ended";

  const showDialer = rcConnected === true;

  /** Compliance percentage 0–100: backend score when available, else derived from satisfied rules */
  const compliancePercentage =
    complianceScore ?? Math.round((satisfiedRules.length / COMPLIANCE_RULE_IDS.length) * 100);

  /** Show alert when backend reports violations or when transcript text contains "violation" (live keyword match) */
  const transcriptText = transcripts.map((t) => t.text).join(" ");
  const callOutcomeOptions = bookingsEnabled
    ? CALL_OUTCOMES
    : CALL_OUTCOMES.filter((option) => !option.toLowerCase().includes("booked"));
  const transcriptContainsViolation = /\bviolation\b/i.test(transcriptText);
  const showViolationAlert = isActive && (violatedRules.length > 0 || transcriptContainsViolation);
  const liveTranscriptStatus = !isActive
    ? "Transcript activates when a live call starts."
    : transcripts.length > 0
      ? "Live transcript is updating during the call."
      : USE_ASSEMBLYAI_LIVE_TRANSCRIPTION
        ? callStream
          ? "Listening for rep and customer audio now."
          : "Listening for rep audio now. Include tab audio to capture the customer too."
        : isListening
          ? "Browser speech recognition is listening now."
          : "Start live transcript to begin capturing speech.";

  if (!hasDialerAccess) {
    return (
      <div className="min-h-full bg-canvas">
        <div className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">
          <section className="rounded-xl border border-accent-red/20 bg-accent-red/10 p-6">
            <h1 className="text-xl font-semibold text-text-primary">Dialer unavailable</h1>
            <p className="mt-2 text-sm text-text-secondary">
              You must belong to an organization before you can access the dialer.
            </p>
            <p className="mt-2 text-sm text-text-muted">
              Ask an admin or super admin to add you to an organization, then refresh this page.
            </p>
          </section>
          <div>
            <Button variant="outline" onClick={() => router.push("/dashboard")}>
              Back to Dashboard
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (hasReachedCallLimit) {
    return (
      <div className="min-h-full bg-canvas">
        <div className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">
          <section className="rounded-xl border border-accent-red/20 bg-accent-red/10 p-6">
            <h1 className="text-xl font-semibold text-text-primary">Dialer unavailable</h1>
            <p className="mt-2 text-sm text-text-secondary">
              You&apos;ve reached today&apos;s calls target, so the dialer is disabled for the rest of the day.
            </p>
            <p className="mt-2 text-sm text-text-muted">
              An admin can increase the daily calls goal in management if more calls are needed today.
            </p>
          </section>
          <div>
            <Button variant="outline" onClick={() => router.push("/dashboard")}>
              Back to Dashboard
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-canvas pb-20">
      {/* Violation alert banner — during live transcripting when compliance finds violations or transcript mentions violation; save on Save Call */}
      {showViolationAlert && (
        <div
          className="sticky top-0 z-40 border-b-2 border-accent-red/30 bg-accent-red/10 px-4 py-3"
          role="alert"
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 shrink-0 text-accent-red" />
              <div>
                <p className="font-semibold text-accent-red">
                  Compliance violation{violatedRules.length > 1 ? "s" : ""} detected
                </p>
                <p className="text-sm text-accent-red">
                  {violatedRules.length > 0
                    ? violatedRules.map((v) => v.name).join(", ")
                    : "Violation mentioned in transcript"}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">Phone</h1>
          <p className="mt-1 text-sm text-text-muted">Use the dialer below to make and receive calls via the browser (WebRTC). Works in Chrome, Safari, and Firefox.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[380px_1fr] lg:items-start">
          {/* Left column: dialer — 380px wide, height = header + 600px iframe, no extra space */}
          <div className="flex w-full flex-col">
            <section className={`${cardBase} flex w-full flex-col overflow-hidden lg:self-start`} aria-label="Dialer">
              {!showDialer && (
                <div className="flex flex-col items-center justify-center gap-4 p-8 text-center">
                  <p className="text-sm font-medium text-text-secondary">Connect RingCentral to make and receive calls</p>
                  <p className="text-xs text-text-muted">Your token is stored securely. The dialer appears after the backend confirms your connection.</p>
                  {rcError && (
                    <p className="rounded bg-accent-red/10 px-3 py-2 text-xs text-accent-red">{rcError}</p>
                  )}
                  <Button
                    type="button"
                    onClick={handleConnectRingCentral}
                    disabled={rcConnecting}
                    className="inline-flex items-center gap-2 bg-accent-blue text-white hover:bg-accent-blue/90"
                  >
                    {rcConnecting ? (
                      <>Connecting…</>
                    ) : (
                      <>
                        <Link2 className="h-4 w-4" />
                        Connect RingCentral
                      </>
                    )}
                  </Button>
                </div>
              )}
              {showDialer && (
                <>
                  <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border-default px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-blue/10 text-accent-blue">
                        <Phone className="h-4 w-4" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-sm font-semibold text-text-primary">Dialer</h2>
                        <p className="text-xs text-text-muted">RingCentral · Dialpad, calls, voicemail</p>
                      </div>
                    </div>
                    {/* {!isActive && (
                      <Button
                        type="button"
                        onClick={goToCall}
                        disabled={callStarting}
                        className="shrink-0 bg-accent-green text-white hover:bg-accent-green/90"
                      >
                        {callStarting ? "Starting…" : "Start call (live transcript)"}
                      </Button>
                    )} */}
                  </div>
                  <div className="h-[600px] shrink-0 overflow-hidden">
                    {/* {isActive && soundStatus === "locked" && (
                      <div className="mb-2 rounded-lg border border-accent-amber/30 bg-accent-amber/10 px-4 py-3 text-sm text-accent-amber">
                        <p className="font-medium">Can&apos;t hear the customer?</p>
                        <p className="mt-1 text-accent-amber">
                          Click <strong>&quot;Allow sound for call audio&quot;</strong> in the Live Transcript section (to the right). If you still don&apos;t hear them, <strong>click once inside the RingCentral call area</strong> below so the browser allows call audio.
                        </p>
                      </div>
                    )} */}
                    <iframe
                      id="rc-widget"
                      title="RingCentral dialer"
                      src={RC_WIDGET_SRC}
                      allow="autoplay; microphone; camera; display-capture"
                      className="h-full w-full border-0 bg-surface"
                      onLoad={() => {
                        const iframe = document.getElementById('rc-widget') as HTMLIFrameElement;
                        if (iframe?.contentWindow) {
                          iframe.contentWindow.postMessage({ type: 'initialize', userGesture: true }, '*');
                        }
                      }}
                    />
                  </div>
                  {/* <p className="border-t border-border-default px-4 py-2 text-center text-[11px] text-text-muted">
                    Calls use the browser (WebRTC). Safari cannot capture tab audio for customer transcript—use Chrome or Edge for rep + customer transcript.
                  </p> */}
                </>
              )}
            </section>
          </div>

          <div className="flex flex-col gap-6">
            <section className={cardBase}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default px-5 py-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-subtle text-text-secondary">
                    <FileText className="h-5 w-5" />
                  </span>
                  <h2 className="text-base font-semibold text-text-primary">
                    {isEnded ? "Transcript saved for review" : "Live Transcript"}
                    {!USE_ASSEMBLYAI_LIVE_TRANSCRIPTION && isActive && (
                      <span className="ml-2 text-xs font-normal text-text-muted">(browser speech-to-text)</span>
                    )}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {isActive && USE_ASSEMBLYAI_LIVE_TRANSCRIPTION && (
                    <div className="flex items-center gap-1 rounded-lg border border-border-default bg-surface p-1 text-xs" role="group" aria-label="Transcription mode">
                      <span className="px-2 py-1 text-text-muted">Mode:</span>
                      <button
                        type="button"
                        onClick={callStream ? stopCallStream : undefined}
                        disabled={!!callStream}
                        className={`rounded-md px-2 py-1 font-medium transition-colors ${!callStream ? "bg-elevated text-text-primary ring-1 ring-border-default" : "text-text-muted hover:text-text-secondary"}`}
                        title="Rep only (mic). Live transcript + RAG for your speech."
                      >
                        1 Rep only
                      </button>
                      <button
                        type="button"
                        onClick={!callStream ? startCallStream : undefined}
                        disabled={callStreamRequesting || !!callStream}
                        className={`rounded-md px-2 py-1 font-medium transition-colors ${callStream ? "bg-elevated text-text-primary ring-1 ring-border-default" : "text-text-muted hover:text-text-secondary"}`}
                        title="Rep + Customer (share tab with audio). Transcribe both sides."
                      >
                        2 Rep+Customer
                      </button>
                      <span
                        className="rounded-md px-2 py-1 text-text-disabled"
                        title="Direct rep+customer streams require RingCentral Web Phone SDK or Media Streaming. This app uses the Embeddable widget (browser or RingOut), so this option is not available here."
                      >
                        3 WebRTC (not in app)
                      </span>
                    </div>
                  )}
                  {isActive && micStatus === "denied" && (
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await requestMicPermission();
                        if (r.ok) {
                          r.stream.getTracks().forEach((t) => t.stop());
                          setMicRetryTrigger((c) => c + 1);
                          toast.success("Microphone allowed. Live transcription can start.");
                        } else {
                          toast.error(getMicErrorMessage(r), { duration: 8000 });
                        }
                      }}
                      className="flex items-center gap-1 rounded-full bg-accent-amber/10 px-2 py-0.5 text-xs font-medium text-accent-amber hover:bg-accent-amber/20"
                    >
                      <MicOff className="h-3.5 w-3.5" /> Allow mic for live transcription
                    </button>
                  )}
                  {(isActive || (rcConnected && soundStatus !== "unlocked")) && (
                    <>
                      {soundStatus === "unlocked" && (
                        <span className="flex items-center gap-1 rounded-full bg-accent-green/10 px-2 py-0.5 text-xs font-medium text-accent-green">
                          <Volume2 className="h-3.5 w-3.5" /> Sound on
                        </span>
                      )}
                      {/* {(soundStatus === "locked" || soundStatus === "checking") && (
                        <button
                          type="button"
                          onClick={allowSound}
                          disabled={soundStatus === "checking"}
                          className="flex items-center gap-1 rounded-full bg-accent-amber/10 px-2 py-0.5 text-xs font-medium text-accent-amber hover:bg-accent-amber/20 disabled:opacity-50"
                          title="Required to hear the customer (call audio)"
                        >
                          <VolumeX className="h-3.5 w-3.5" />
                          {soundStatus === "checking" ? "Checking…" : "Allow sound for call audio"}
                        </button>
                      )} */}
                    </>
                  )}
                  {isActive && micStatus === "streaming" && (
                    <span className="flex items-center gap-1 rounded-full bg-accent-green/10 px-2 py-0.5 text-xs font-medium text-accent-green">
                      <Mic className="h-3.5 w-3.5" /> Mic active
                    </span>
                  )}
                  {isActive && !callStream && (
                    <button
                      type="button"
                      onClick={startCallStream}
                      disabled={callStreamRequesting}
                      className="ml-auto rounded-full bg-accent-blue/10 px-2 py-0.5 text-xs font-medium text-accent-blue-light hover:bg-accent-blue/20 disabled:opacity-50"
                      title="Share this tab and check Share tab audio to include all tab audio"
                    >
                      {callStreamRequesting ? "Sharing…" : "Include all tab audio"}
                    </button>
                  )}
                  {isActive && callStreamRequesting && (
                    <p className="w-full text-center text-xs text-accent-amber">
                      In the dialog: choose the <strong>current tab</strong>, then check <strong>☑ Share tab audio</strong> to include all audio.
                    </p>
                  )}
                  {isActive && callStream && (
                    <button
                      type="button"
                      onClick={stopCallStream}
                      className="ml-auto rounded-full bg-accent-green/10 px-2 py-0.5 text-xs font-medium text-accent-green hover:bg-accent-green/20"
                    >
                      Call audio included ✓
                    </button>
                  )}
                  {transcripts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTranscripts([])}
                      className="rounded-lg px-3 py-1.5 text-sm font-medium text-text-secondary hover:bg-subtle hover:text-text-primary"
                    >
                      Clear history
                    </button>
                  )}
                </div>
              </div>
              {isActive && (
                <div className="flex flex-wrap items-center gap-3 border-b border-border-default bg-surface px-5 py-2 text-xs" role="status" aria-label="Audio pipeline status">
                  <span className={micStatus === "streaming" ? "text-accent-green font-medium" : "text-text-muted"}>
                    Rep mic: {micStatus === "streaming" ? "ACTIVE" : micStatus === "denied" || micStatus === "error" ? "OFF" : micStatus === "requesting" ? "…" : "—"}
                  </span>
                  {USE_ASSEMBLYAI_LIVE_TRANSCRIPTION && (
                    <span className={callStream?.getAudioTracks().length ? "text-accent-green font-medium" : "text-text-muted"}>
                      Customer audio: {callStream?.getAudioTracks().length ? "ACTIVE" : "OFF"}
                    </span>
                  )}
                  <span className={transcripts.length > 0 ? "text-accent-green font-medium" : "text-text-muted"}>
                    Transcript: {transcripts.length > 0 ? (USE_ASSEMBLYAI_LIVE_TRANSCRIPTION ? "RECEIVING" : "Browser STT") : "—"}
                  </span>
                </div>
              )}
              {(isActive || transcripts.length > 0 || assistantSuggestion || violatedRules.length > 0) && (
                <div className="border-b border-border-default bg-muted-bg/30 px-5 py-4">
                  <div className="grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
                    <div className="rounded-lg border border-accent-blue/20 bg-accent-blue/5 p-3">
                      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-accent-blue-light">
                        <MessageCircle className="h-3.5 w-3.5" />
                        Live Transcription
                      </p>
                      <p className="mt-1 text-sm text-text-primary">{liveTranscriptStatus}</p>
                      {USE_ASSEMBLYAI_LIVE_TRANSCRIPTION && isActive && (
                        <p className="mt-2 text-xs text-text-muted">
                          Agent audio uses AssemblyAI continuously. Customer audio appears too when tab audio sharing is enabled.
                        </p>
                      )}
                    </div>
                    <div className="rounded-lg border border-accent-amber/20 bg-accent-amber/5 p-3">
                      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-accent-amber">
                        <Sparkles className="h-3.5 w-3.5" />
                        Live AI Signals
                      </p>
                      {violatedRules.length > 0 ? (
                        <ul className="mt-2 space-y-1 text-sm text-accent-red">
                          {violatedRules.slice(0, 3).map((violation, index) => (
                            <li key={`${violation.name}-${index}`}>
                              Compliance issue: {violation.name}
                              {violation.matchedIn ? ` (${violation.matchedIn})` : ""}
                            </li>
                          ))}
                        </ul>
                      ) : assistantSuggestion ? (
                        <p className="mt-1 text-sm text-text-primary">{assistantSuggestion}</p>
                      ) : (
                        <p className="mt-1 text-sm text-text-secondary">
                          AI prompts and compliance flags will appear here while the call is live.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
              {/* Include all tab audio — Rep + Customer transcribed separately */}
              {showDialer && USE_ASSEMBLYAI_LIVE_TRANSCRIPTION && (
                <div
                  className={callStream ? "border-b border-accent-green/20 bg-accent-green/5 px-5 py-4" : "border-b border-accent-blue/20 bg-accent-blue/5 px-5 py-4"}
                  aria-label="Include call audio for customer transcript"
                >
                  {callStream ? (
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-green/10 text-accent-green">
                          <Volume2 className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-accent-green">Customer audio included</p>
                          <p className="text-xs text-accent-green">Rep and Customer are transcribed separately.</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={stopCallStream}
                        className="shrink-0 rounded-lg bg-elevated px-3 py-1.5 text-sm font-medium text-text-secondary ring-1 ring-border-default hover:bg-subtle"
                      >
                        Stop sharing tab
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center space-y-3 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-blue/10 text-accent-blue-light">
                          <Volume2 className="h-4 w-4" />
                        </span>
                        <h3 className="text-sm font-semibold text-text-primary">Include all audio from the current tab</h3>
                        <p className="max-w-sm text-xs text-text-secondary">
                          {isActive
                            ? "Share this tab to capture all audio from it (you and the customer). In the dialog: choose this tab and check ☑ Share tab audio."
                            : "When you’re on a call, click below to share this tab. We'll capture all audio from the tab. In the dialog: select this tab and check ☑ Share tab audio."}
                        </p>
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <button
                          type="button"
                          onClick={isActive ? startCallStream : undefined}
                          disabled={callStreamRequesting || !isActive}
                          title={isActive ? "Share tab with audio to transcribe customer" : "Start a call first to enable"}
                          className="flex items-center justify-center gap-2 rounded-lg bg-accent-blue px-4 py-2 text-sm font-medium text-white hover:bg-accent-blue/90 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {callStreamRequesting ? "Sharing…" : "Include all tab audio"}
                        </button>
                        {!isActive && (
                          <p className="text-xs text-text-muted">Button activates when you’re on a call</p>
                        )}
                      </div>
                      {callStreamRequesting && (
                        <p className="text-xs text-accent-amber">
                          In the dialog: select the <strong>current tab</strong>, then enable <strong>☑ Share tab audio</strong> to include all audio from that tab.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
              <div className="max-h-80 min-h-[140px] overflow-y-auto px-5 py-6">
                {(isActive || isEnded || transcripts.length > 0) ? (
                  <div className="space-y-3">
                    {transcripts.length === 0 ? (
                      <div className="space-y-3 text-center">
                        <p className="text-sm text-text-secondary">Live transcript will appear here when you speak.</p>
                        {!USE_ASSEMBLYAI_LIVE_TRANSCRIPTION && isActive && !isListening && (
                          <>
                            <p className="text-xs text-text-secondary">In Safari and some browsers, click below to allow the microphone and start transcript.</p>
                            <Button type="button" onClick={() => startListening()} className="bg-accent-blue text-white hover:bg-accent-blue/90">
                              Start live transcript
                            </Button>
                          </>
                        )}
                        {isActive && isListening && <p className="text-xs text-accent-green font-medium">Listening… Speak to see transcript.</p>}
                        {/* {isActive && (
                          <p className="text-xs text-text-muted">
                            {micStatus === "requesting"
                              ? "Requesting microphone… Allow when prompted."
                              : micStatus === "streaming"
                                ? muted
                                  ? "Speak clearly — you’re muted but your speech is still captured for this transcript."
                                  : callStream
                                  ? "Rep and customer are both being transcribed."
                                  : "Speak clearly — your mic is on. To transcribe the customer too, click “Include all tab audio” above."
                                : micStatus === "denied" || micStatus === "error"
                                  ? "Allow microphone (click “Allow mic for live transcription” above or in the address bar) so speech can be transcribed and compliance checked."
                                  : "Allow microphone so your speech can be transcribed and compliance can be calculated."}
                            {soundStatus === "locked" && " Click \"Allow sound for call audio\" above to hear the customer. If that doesn't work, click once inside the RingCentral dialer (the call window)."}
                          </p>
                        )} */}
                      </div>
                    ) : (
                      transcripts.map((t, i) => (
                        <div
                          key={`${i}-${t.timestamp}`}
                          className={t.speaker === "rep" ? "text-right" : "text-left"}
                        >
                          <span className="text-xs font-medium text-text-muted">
                            {t.speaker === "rep" ? "Rep" : t.speaker === "ai" ? "AI" : "Customer"}
                          </span>
                          <p
                            className={`mt-0.5 inline-block rounded-lg px-3 py-2 text-sm ${
                              t.speaker === "rep"
                                ? "bg-accent-green/10 text-accent-green"
                                : t.speaker === "ai"
                                  ? "bg-accent-blue/10 text-accent-blue-light"
                                  : "bg-subtle text-text-secondary"
                            }`}
                          >
                            {t.text || ""}
                          </p>
                        </div>
                      ))
                    )}
                    <div ref={transcriptEndRef} aria-hidden="true" />
                  </div>
                ) : (
                  <div className="space-y-2 text-center py-4">
                    <p className="text-sm text-text-secondary">Live transcript appears here during a call.</p>
                    {/* <p className="text-xs text-text-muted">Click <strong>Start call (live transcript)</strong> above the dialer, then make your call in the widget.</p> */}
                  </div>
                )}
              </div>
            </section>

            {isActive && (
              <div className="grid gap-6 sm:grid-cols-2">
                <section className="rounded-xl border border-accent-blue/20 bg-accent-blue/5">
                  <div className="flex items-center gap-2 border-b border-accent-blue/20 px-5 py-4">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-blue/10 text-accent-blue">
                      <Info className="h-5 w-5" />
                    </span>
                    <h2 className="text-base font-semibold text-text-primary">Real-Time Compliance Monitor</h2>
                    <span className="ml-auto flex items-center gap-1 rounded-full bg-accent-green/10 px-2.5 py-0.5 text-xs font-medium text-accent-green">
                      <Activity className="h-3.5 w-3.5" /> Active
                    </span>
                  </div>
                  <div className="space-y-4 px-5 py-6">
                    <div>
                      <p className="text-sm font-medium text-text-secondary">Compliance Score</p>
                      <p className="text-2xl font-bold text-text-primary">{compliancePercentage}%</p>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(0, compliancePercentage))}%`,
                            backgroundColor: compliancePercentage >= 100 ? "rgb(16 185 129)" : compliancePercentage > 0 ? "rgb(234 179 8)" : "rgb(239 68 68)",
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 pt-2">
                      {COMPLIANCE_ITEMS.map((item) => (
                        <div key={item.id} className="flex items-center gap-2">
                          {satisfiedRules.includes(item.id) ? (
                            <Check className="h-5 w-5 shrink-0 text-accent-green" />
                          ) : (
                            <span className="h-5 w-5 shrink-0 rounded-full border-2 border-border-default" />
                          )}
                          <span className={`text-sm ${satisfiedRules.includes(item.id) ? "font-medium text-text-primary" : "text-text-secondary"}`}>{item.label}</span>
                        </div>
                      ))}
                    </div>
                    {violatedRules.length > 0 && (
                      <div className="mt-4 rounded-lg border border-accent-red/20 bg-accent-red/10 p-3">
                        <p className="flex items-center gap-2 text-sm font-semibold text-accent-red">
                          <AlertTriangle className="h-4 w-4" />
                          Prohibited language detected
                        </p>
                        <ul className="mt-2 space-y-1 text-sm text-accent-red">
                          {violatedRules.map((v, i) => (
                            <li key={i}>
                              {v.name}
                              {v.matchedIn && (
                                <span className="ml-1 text-xs text-accent-red">(in {v.matchedIn})</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </section>

                <section className={cardBase}>
                  <div className="flex items-center gap-2 border-b border-border-default px-5 py-4">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-blue/10 text-accent-blue">
                      <Sparkles className="h-5 w-5" />
                    </span>
                    <h2 className="text-base font-semibold text-text-primary">AI Call Assistant</h2>
                  </div>
                  <div className="space-y-4 px-5 py-6">
                    {assistantMessages.length > 0 && (
                      <div className="rounded-lg border border-accent-cyan/20 bg-accent-cyan/5 p-3">
                        <p className="text-xs font-medium uppercase tracking-wide text-accent-cyan">AI Responses This Call</p>
                        <div className="mt-2 space-y-2">
                          {assistantMessages.slice().reverse().map((message, index) => (
                            <div key={`${message.timestamp}-${index}`} className="rounded-md bg-surface/70 px-3 py-2 text-sm text-text-primary">
                              {message.text}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {assistantTranscript && (
                      <div className="rounded-lg border border-accent-blue/20 bg-accent-blue/5 p-3">
                        <p className="text-xs font-medium uppercase tracking-wide text-accent-blue-light">STT (AssemblyAI)</p>
                        <p className="mt-1 text-sm text-text-primary">{assistantTranscript}</p>
                      </div>
                    )}
                    {assistantSuggestion && (
                      <div className="rounded-lg border border-accent-green/20 bg-accent-green/10 p-3">
                        <p className="text-xs font-medium uppercase tracking-wide text-accent-green">RAG suggestion</p>
                        <p className="mt-1 text-sm text-text-primary">{assistantSuggestion}</p>
                      </div>
                    )}
                    <p className="text-sm font-medium text-text-secondary">Quick Answers:</p>
                    <div className="flex flex-wrap gap-2">
                      {QUICK_ANSWERS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => submitAssistantReply(q)}
                          disabled={!isActive || !currentCallId || assistantReplyLoading}
                          className="rounded-lg border border-border-default bg-surface px-3 py-2 text-left text-sm font-medium text-text-secondary hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={assistantQuery}
                        onChange={(e) => setAssistantQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void submitAssistantReply(assistantQuery);
                          }
                        }}
                        disabled={!isActive || !currentCallId || assistantReplyLoading}
                        placeholder="Ask anything about your product"
                        className="min-w-0 flex-1 rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-blue focus:outline-none focus:ring-1 focus:ring-border-focus"
                      />
                      <button
                        type="button"
                        onClick={() => void submitAssistantReply(assistantQuery)}
                        disabled={!isActive || !currentCallId || !assistantQuery.trim() || assistantReplyLoading}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-blue text-white hover:bg-accent-blue/90 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <Search className="h-5 w-5" />
                      </button>
                    </div>
                    <p className="flex items-center justify-center gap-1.5 text-xs text-text-muted">
                      <Sparkles className="h-3.5 w-3.5" /> Human speech uses AssemblyAI, and AI coaching responses refresh from the running transcript about every 10 seconds
                    </p>
                    {assistantReplyLoading && (
                      <p className="text-center text-xs text-text-muted">Generating AI reply…</p>
                    )}
                  </div>
                </section>
              </div>
            )}

            <section className={cardBase}>
              <div className="flex items-center gap-2 border-b border-border-default px-5 py-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-amber/10 text-accent-amber">
                  <Lightbulb className="h-5 w-5" />
                </span>
                <h2 className="text-base font-semibold text-text-primary">AI Coach</h2>
              </div>
              <div className="space-y-3 px-5 py-6">
                {isEnded ? (
                  <div className="rounded-lg border border-accent-green/20 bg-accent-green/10 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-accent-green">Next Action</p>
                    <p className="mt-1 text-sm font-medium text-text-primary">
                      Attempt a follow-up call at a later time with a clear introduction and purpose to engage the customer.
                    </p>
                  </div>
                ) : (
                  AI_COACH_PROMPTS.map((prompt, i) => (
                    <div
                      key={i}
                      className={`rounded-lg border p-4 text-sm font-medium text-text-primary ${i === 0 ? "border-accent-blue/20 bg-accent-blue/10" : "border-accent-blue/20 bg-accent-blue/5"}`}
                    >
                      {prompt}
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className={cardBase}>
              <div className="flex items-center gap-2 border-b border-border-default px-5 py-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-green/10 text-accent-green">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <h2 className="text-base font-semibold text-text-primary">Compliance</h2>
                <span className="ml-auto text-sm font-medium text-text-muted">
                  {compliancePercentage}%
                </span>
              </div>
              <ul className="space-y-3 px-5 py-6">
                {COMPLIANCE_ITEMS.map((item) => (
                  <li key={item.id} className="flex items-center gap-3">
                    {satisfiedRules.includes(item.id) ? (
                      <Check className="h-5 w-5 shrink-0 text-accent-green" />
                    ) : (
                      <span className="h-5 w-5 shrink-0 rounded-full border-2 border-border-default" />
                    )}
                    <span className={`text-sm font-medium ${satisfiedRules.includes(item.id) ? "text-text-primary" : "text-text-muted"}`}>
                      {item.label}
                    </span>
                  </li>
                ))}
                {violatedRules.length > 0 && (
                  <li className="rounded-lg border border-accent-red/20 bg-accent-red/10 p-3">
                    <p className="flex items-center gap-2 text-sm font-semibold text-accent-red">
                      <AlertTriangle className="h-4 w-4" />
                      Prohibited language
                    </p>
                    <ul className="mt-1 space-y-0.5 text-xs text-accent-red">
                      {violatedRules.map((v, i) => (
                        <li key={i}>{v.name}</li>
                      ))}
                    </ul>
                  </li>
                )}
              </ul>
            </section>

            {isEnded && savedCall?.ringcentralCallId && currentCallId && (
              <section className={cardBase}>
                <h2 className="border-b border-border-default px-5 py-4 text-base font-semibold text-text-primary">RingCentral Recording</h2>
                <div className="p-5">
                  <RcRecordingPlayer callId={currentCallId} />
                </div>
              </section>
            )}

            {isEnded && (
              <section className={cardBase}>
                <h2 className="border-b border-border-default px-5 py-4 text-base font-semibold text-text-primary">Call Disposition</h2>
                <div className="grid gap-6 p-5 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-text-secondary">Call Outcome *</label>
                    <div className="relative mt-1">
                      <select
                        value={callOutcome}
                        onChange={(e) => setCallOutcome(e.target.value)}
                        className="w-full appearance-none rounded-lg border border-border-strong bg-surface py-2.5 pl-3 pr-10 text-sm text-text-primary focus:border-accent-blue focus:outline-none focus:ring-1 focus:ring-border-focus"
                      >
                        <option value="">Select outcome</option>
                        {callOutcomeOptions.map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-text-muted" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-secondary">Call Notes</label>
                    <textarea
                      value={callNotes}
                      onChange={(e) => setCallNotes(e.target.value)}
                      rows={4}
                      className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary focus:border-accent-blue focus:outline-none focus:ring-1 focus:ring-border-focus"
                      placeholder="Summarize the call..."
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-3 border-t border-border-default px-5 py-4">
                  <Button
                    variant="outline"
                    className="border-border-strong text-text-secondary hover:bg-subtle"
                    onClick={async () => {
                      if (currentCallId) {
                        await persistCompletedCall(currentCallId);
                      }
                      resetToDialer();
                    }}
                  >
                    Discard
                  </Button>
                  <Button
                    className="bg-accent-green text-white hover:bg-accent-green/90 focus-visible:ring-border-focus"
                    leftIcon={<Check className="h-5 w-5" />}
                    onClick={async () => {
                      if (currentCallId) {
                        try {
                          const violationsPayload =
                            violatedRules.length > 0 && violatedRules.some((v) => v.id)
                              ? violatedRules
                                  .filter((v): v is typeof v & { id: string } => !!v.id)
                                  .map((v) => ({ ruleId: v.id, violationType: v.name }))
                              : undefined;
                          const violationsSource = complianceEvaluationType === "incall" ? "voice" : "simulation";
                          await api.updateCall(currentCallId, {
                            callOutcome: callOutcome || null,
                            callNotes: callNotes || null,
                            violations: violationsPayload,
                            violationsSource,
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
        className="fixed bottom-6 right-6 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-accent-blue text-white hover:bg-accent-blue/90 md:right-auto md:left-[17rem]"
        aria-label="Open chat"
      >
        <MessageCircle className="h-6 w-6" />
      </a>
    </div>
  );
}
