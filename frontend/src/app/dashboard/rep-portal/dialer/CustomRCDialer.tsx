"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Phone, PhoneOff, Loader2 } from "lucide-react";
import { api } from "@/lib/api";

type CallSessionLike = {
  state: string;
  direction: string;
  remoteNumber?: string;
  answer?: () => Promise<unknown>;
  hangup: () => Promise<unknown>;
  mute: () => void;
  unmute: () => void;
  rtcPeerConnection?: RTCPeerConnection;
};

const DIALPAD_KEYS: [string, string][] = [
  ["+", "country"],
  ["1", ""],
  ["2", "ABC"],
  ["3", "DEF"],
  ["4", "GHI"],
  ["5", "JKL"],
  ["6", "MNO"],
  ["7", "PQRS"],
  ["8", "TUV"],
  ["9", "WXYZ"],
  ["*", ""],
  ["0", ""],
  ["#", ""],
];

export type CustomRCDialerProps = {
  callId: string | null;
  send: ((data: string | object) => void) | null;
  /** Called when an active call exists (so parent can sync UI). */
  onCallActive?: (active: boolean) => void;
  /** When true, stream rep + customer audio to backend (no tab share needed). */
  uploadAudio?: boolean;
};

function sendPcm(
  input: Float32Array,
  speaker: "rep" | "customer",
  callId: string,
  send: (data: string | object) => void,
  targetRate = 16000,
  sourceRate: number
) {
  const ratio = sourceRate / targetRate;
  const outLength = Math.floor(input.length / ratio);
  const pcm16 = new Int16Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const idx = Math.floor(i * ratio);
    const s = Math.max(-1, Math.min(1, input[idx]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  const base64 = btoa(binary);
  send({
    event: "audio",
    data: {
      callId,
      data: base64,
      speaker,
      metadata: { sampleRate: targetRate, channels: 1, codec: "PCM16", timestamp: Date.now(), speaker },
    },
  });
}

export function CustomRCDialer({ callId, send, onCallActive, uploadAudio = true }: CustomRCDialerProps) {
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dialValue, setDialValue] = useState("");
  const [session, setSession] = useState<CallSessionLike | null>(null);
  const webPhoneRef = useRef<{
    call: (callee: string, callerId?: string) => Promise<CallSessionLike>;
    on: (ev: string, cb: (s: CallSessionLike) => void) => void;
    callSessions: CallSessionLike[];
  } | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const repProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const customerProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const repSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const customerSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  const cleanupStreamPipeline = useCallback(() => {
    repProcessorRef.current?.disconnect();
    repProcessorRef.current = null;
    repSourceRef.current?.disconnect();
    repSourceRef.current = null;
    customerProcessorRef.current?.disconnect();
    customerProcessorRef.current = null;
    customerSourceRef.current?.disconnect();
    customerSourceRef.current = null;
    if (audioContextRef.current?.state !== "closed") {
      audioContextRef.current?.close();
    }
    audioContextRef.current = null;
  }, []);

  useEffect(() => {
    if (!callId || !send || !uploadAudio || !session?.rtcPeerConnection) {
      cleanupStreamPipeline();
      return;
    }
    const pc = session.rtcPeerConnection;
    const repTrack = pc.getSenders().find((s) => s.track?.kind === "audio")?.track;
    const customerTrack = pc.getReceivers().find((r) => r.track?.kind === "audio")?.track;
    if (!repTrack && !customerTrack) return;

    const ctx = new AudioContext();
    audioContextRef.current = ctx;
    const targetRate = 16000;
    const sourceRate = ctx.sampleRate;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);

    if (repTrack) {
      const stream = new MediaStream([repTrack]);
      const source = ctx.createMediaStreamSource(stream);
      repSourceRef.current = source;
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      repProcessorRef.current = processor;
      processor.onaudioprocess = (e) => {
        if (!callId || !send) return;
        const input = e.inputBuffer.getChannelData(0);
        sendPcm(input, "rep", callId, send, targetRate, sourceRate);
      };
      source.connect(processor);
      processor.connect(gain);
    }
    if (customerTrack) {
      const stream = new MediaStream([customerTrack]);
      const source = ctx.createMediaStreamSource(stream);
      customerSourceRef.current = source;
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      customerProcessorRef.current = processor;
      processor.onaudioprocess = (e) => {
        if (!callId || !send) return;
        const input = e.inputBuffer.getChannelData(0);
        sendPcm(input, "customer", callId, send, targetRate, sourceRate);
      };
      source.connect(processor);
      processor.connect(gain);
    }
    return () => {
      cleanupStreamPipeline();
    };
  }, [callId, send, uploadAudio, session?.rtcPeerConnection, cleanupStreamPipeline]);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setErrorMessage(null);
    api
      .getRingCentralSipProvision()
      .then((res) => {
        if (cancelled) return;
        const sipInfo = res?.sipInfo;
        if (!sipInfo || typeof sipInfo !== "object") {
          setStatus("error");
          setErrorMessage(
            "RingCentral SIP provision failed. Your app may need VoIP Calling permission. Disconnect and reconnect RingCentral, or use the default dialer."
          );
          return;
        }
        return import("ringcentral-web-phone").then((mod) => {
          const WebPhone = mod.default;
          const webPhone = new WebPhone({
            sipInfo: sipInfo as { authorizationId: string; domain: string; outboundProxy: string; outboundProxyBackup: string; username: string; password: string; stunServers: string[] },
            autoAnswer: false,
          });
          webPhoneRef.current = webPhone as unknown as typeof webPhoneRef.current;
          return webPhone.start();
        });
      })
      .then(() => {
        if (cancelled) return;
        setStatus("ready");
        const wp = webPhoneRef.current!;
        wp.on("inboundCall", (inboundSession: CallSessionLike) => {
          if (cancelled) return;
          setSession({
            state: inboundSession.state,
            direction: "inbound",
            remoteNumber: inboundSession.remoteNumber,
            answer: inboundSession.answer,
            hangup: inboundSession.hangup,
            mute: inboundSession.mute,
            unmute: inboundSession.unmute,
            rtcPeerConnection: inboundSession.rtcPeerConnection,
          });
          window.postMessage({ type: "rc-active-call-notify", call: [{}] }, "*");
          onCallActive?.(true);
        });
        wp.on("outboundCall", (s: CallSessionLike) => {
          if (cancelled) return;
          setSession({ state: s.state, direction: "outbound", remoteNumber: s.remoteNumber, answer: s.answer, hangup: s.hangup, mute: s.mute, unmute: s.unmute, rtcPeerConnection: s.rtcPeerConnection });
          window.postMessage({ type: "rc-active-call-notify", call: [{}] }, "*");
          onCallActive?.(true);
        });
        const checkSessions = () => {
          const sessions = wp.callSessions ?? [];
          const active = sessions.find((s: CallSessionLike) => s.state === "answered" || s.state === "ringing");
          if (!active) {
            setSession(null);
            onCallActive?.(false);
            window.postMessage({ type: "rc-call-end-notify" }, "*");
            return;
          }
          onCallActive?.(true);
          setSession({
            state: active.state,
            direction: active.direction,
            remoteNumber: active.remoteNumber,
            answer: active.answer,
            hangup: active.hangup,
            mute: active.mute,
            unmute: active.unmute,
            rtcPeerConnection: active.rtcPeerConnection,
          });
        };
        const interval = setInterval(checkSessions, 500);
        return () => clearInterval(interval);
      })
      .catch((err) => {
        if (!cancelled) {
          setStatus("error");
          setErrorMessage(err?.message ?? "Failed to start Web Phone");
        }
      });
    return () => {
      cancelled = true;
      cleanupStreamPipeline();
      webPhoneRef.current = null;
      setStatus("idle");
    };
  }, [onCallActive, cleanupStreamPipeline]);

  const handleDial = useCallback((key: string) => {
    setDialValue((v) => v + key);
  }, []);

  const handleCall = useCallback(async () => {
    const wp = webPhoneRef.current;
    if (!wp || !dialValue.trim()) return;
    const digits = dialValue.trim().replace(/\D/g, "");
    if (digits.length < 10) return;
    const callee = dialValue.trim().startsWith("+")
      ? `+${digits}`
      : digits.length === 10
        ? `+1${digits}`
        : `+${digits}`;
    try {
      await wp.call(callee);
    } catch (e) {
      setErrorMessage((e as Error)?.message ?? "Call failed");
    }
  }, [dialValue]);

  const handleHangup = useCallback(async () => {
    if (!session?.hangup) return;
    try {
      await session.hangup();
    } catch (_) {
      // SDK may throw if session already disposed or internal state missing (e.g. sipInfo)
    }
    setSession(null);
    onCallActive?.(false);
    window.postMessage({ type: "rc-call-end-notify" }, "*");
  }, [session, onCallActive]);

  const handleAnswer = useCallback(async () => {
    if (session?.answer) {
      await session.answer();
    }
  }, [session]);

  if (status === "loading" || status === "idle") {
    return (
      <div className="flex h-[600px] flex-col items-center justify-center gap-4 bg-surface p-6">
        <Loader2 className="h-8 w-8 animate-spin text-accent-blue" />
        <p className="text-sm text-text-secondary">Starting Web Phone…</p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex h-[600px] flex-col items-center justify-center gap-4 bg-accent-red/10 p-6 text-center">
        <PhoneOff className="h-10 w-10 text-accent-red" />
        <p className="text-sm font-medium text-accent-red">Web Phone failed</p>
        <p className="text-xs text-accent-red">{errorMessage}</p>
      </div>
    );
  }

  return (
    <div className="flex h-[600px] flex-col bg-canvas">
      <div className="border-b border-border-default p-4">
        <input
          type="tel"
          placeholder="+1 234 567 8900 or +44 20 7123 4567"
          value={dialValue}
          onChange={(e) => setDialValue(e.target.value)}
          className="w-full rounded-lg border border-border-default px-4 py-2 text-lg focus:border-accent-blue focus:outline-none focus:ring-1 focus:ring-border-focus"
        />
        {session ? (
          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm text-text-secondary">
              {session.state === "ringing" && session.direction === "inbound" ? "Incoming…" : "On call"}
              {session.remoteNumber ? ` · ${session.remoteNumber}` : ""}
            </span>
            <div className="flex gap-2">
              {session.state === "ringing" && session.direction === "inbound" && session.answer && (
                <button
                  type="button"
                  onClick={handleAnswer}
                  className="inline-flex items-center gap-1 rounded-lg bg-accent-green px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-green/90"
                >
                  <Phone className="h-4 w-4" /> Answer
                </button>
              )}
              <button
                type="button"
                onClick={handleHangup}
                className="inline-flex items-center gap-1 rounded-lg bg-accent-red px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-red/90"
              >
                <PhoneOff className="h-4 w-4" /> Hang up
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleCall}
            disabled={dialValue.replace(/\D/g, "").length < 10}
            title="You can also type + and country code (e.g. +44 for UK)"
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-accent-blue py-2.5 text-sm font-medium text-white hover:bg-accent-blue/90 disabled:opacity-50"
          >
            <Phone className="h-4 w-4" /> Call
          </button>
        )}
      </div>
      <div className="grid flex-1 grid-cols-3 gap-2 p-4">
        {DIALPAD_KEYS.map(([digit, letters]) => (
          <button
            key={digit}
            type="button"
            onClick={() => handleDial(digit)}
            className="flex flex-col items-center justify-center rounded-xl border border-border-default bg-surface py-4 text-xl font-medium text-text-primary hover:bg-subtle active:bg-muted"
          >
            {digit}
            {letters && <span className="text-[10px] text-text-muted">{letters}</span>}
          </button>
        ))}
      </div>
      <p className="border-t border-border-default px-4 py-2 text-center text-[11px] text-text-muted">
        Tap <strong>+</strong> for country code (e.g. +44 UK, +1 US) · Rep + customer audio to transcript
      </p>
    </div>
  );
}

export default dynamic(() => Promise.resolve(CustomRCDialer), { ssr: false });
