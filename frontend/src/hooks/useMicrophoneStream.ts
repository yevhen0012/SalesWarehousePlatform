"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type MicStatus = "idle" | "requesting" | "streaming" | "denied" | "error";

/**
 * Captures microphone audio (and optionally call/speaker audio) and streams mixed PCM.
 * When callStream is provided, mixes mic + callStream so the backend gets the full call (both sides).
 * Outputs linear16 PCM at 16kHz mono for AssemblyAI.
 */
export function useMicrophoneStream(options: {
  enabled: boolean;
  callId: string | null;
  send: ((data: string | object) => void) | null;
  /** Optional stream from getDisplayMedia (tab with system audio) to include the other side of the call */
  callStream?: MediaStream | null;
  onStatusChange?: (status: MicStatus) => void;
  /** Increment to retry requesting the microphone (e.g. after user clicks "Allow mic") */
  retryTrigger?: number;
}) {
  const { enabled, callId, send, callStream = null, onStatusChange, retryTrigger = 0 } = options;
  const [status, setStatus] = useState<MicStatus>("idle");
  const streamRef = useRef<MediaStream | null>(null);
  const callStreamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);

  const updateStatus = useCallback(
    (s: MicStatus) => {
      setStatus(s);
      onStatusChange?.(s);
    },
    [onStatusChange]
  );

  useEffect(() => {
    if (!enabled || !callId || !send) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (callStreamRef.current) {
        callStreamRef.current.getTracks().forEach((t) => t.stop());
        callStreamRef.current = null;
      }
      if (contextRef.current?.state !== "closed") {
        contextRef.current?.close();
        contextRef.current = null;
      }
      sourceRef.current = null;
      destRef.current = null;
      processorRef.current = null;
      if (status !== "idle" && status !== "denied" && status !== "error") {
        updateStatus("idle");
      }
      return;
    }

    let cancelled = false;

    const start = async () => {
      updateStatus("requesting");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const ctx = new AudioContext();
        if (cancelled) {
          ctx.close();
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        contextRef.current = ctx;

        const targetRate = 16000;
        const sourceRate = ctx.sampleRate;
        const ratio = sourceRate / targetRate;

        const processor = ctx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (e) => {
          if (!streamRef.current || !callId || !send) return;
          const input = e.inputBuffer.getChannelData(0);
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
          
          // Enhanced audio processing for better WebRTC compatibility
          console.log('[Audio Processing] Sending audio chunk:', {
            callId,
            hasData: !!input,
            dataLength: input?.length,
            timestamp: Date.now(),
            sampleRate: sourceRate,
            targetRate: targetRate,
            audioLevel: Math.max(...input.map(Math.abs)) // Audio level for debugging
          });
          
          send({
            event: "audio",
            data: { 
              callId, 
              data: base64,
              metadata: {
                sampleRate: targetRate,
                channels: 1,
                codec: 'PCM16',
                timestamp: Date.now()
              }
            },
          });
        };

        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;
        silentGain.connect(ctx.destination);

        const hasCallAudio = callStream && callStream.getAudioTracks().length > 0;
        if (hasCallAudio) {
          callStreamRef.current = callStream;
          const dest = ctx.createMediaStreamDestination();
          destRef.current = dest;
          const micSource = ctx.createMediaStreamSource(stream);
          const callSource = ctx.createMediaStreamSource(callStream);
          const micGain = ctx.createGain();
          micGain.gain.value = 1;
          const callGain = ctx.createGain();
          callGain.gain.value = 1;
          micSource.connect(micGain);
          micGain.connect(dest);
          callSource.connect(callGain);
          callGain.connect(dest);
          const mixedSource = ctx.createMediaStreamSource(dest.stream);
          sourceRef.current = mixedSource;
          mixedSource.connect(processor);
        } else {
          const source = ctx.createMediaStreamSource(stream);
          sourceRef.current = source;
          source.connect(processor);
        }
        processor.connect(silentGain);

        if (!cancelled) updateStatus("streaming");
      } catch (err) {
        if (!cancelled) {
          updateStatus(
            (err as Error)?.name === "NotAllowedError" ? "denied" : "error"
          );
        }
      }
    };

    start();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      callStreamRef.current?.getTracks().forEach((t) => t.stop());
      callStreamRef.current = null;
      contextRef.current?.close();
      contextRef.current = null;
      sourceRef.current = null;
      destRef.current = null;
      processorRef.current = null;
    };
  }, [enabled, callId, send, callStream ?? null, updateStatus, retryTrigger]);

  return { status };
}
