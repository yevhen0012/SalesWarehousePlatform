"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type MicStatus = "idle" | "requesting" | "streaming" | "denied" | "error";

/**
 * Captures microphone (rep) and optionally call audio (customer) and streams them separately.
 * When uploadAudio is true: sends PCM to backend (AssemblyAI). When false: only acquires mic for browser STT.
 */
export function useMicrophoneStream(options: {
  enabled: boolean;
  callId: string | null;
  send: ((data: string | object) => void) | null;
  /** When false, do not send audio to backend (use browser speech-to-text for live transcript). */
  uploadAudio?: boolean;
  /** When true, keep stream but do not send rep audio (so live transcript can still run via Speech Recognition) */
  muted?: boolean;
  /** Optional stream from getDisplayMedia (tab with system audio) to include the other side of the call */
  callStream?: MediaStream | null;
  onStatusChange?: (status: MicStatus) => void;
  /** Increment to retry requesting the microphone (e.g. after user clicks "Allow mic") */
  retryTrigger?: number;
}) {
  const { enabled, callId, send, uploadAudio = true, muted = false, callStream = null, onStatusChange, retryTrigger = 0 } = options;
  const [status, setStatus] = useState<MicStatus>("idle");
  const streamRef = useRef<MediaStream | null>(null);
  const callStreamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const processorCustomerRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const sourceCustomerRef = useRef<MediaStreamAudioSourceNode | null>(null);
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
      sourceCustomerRef.current = null;
      destRef.current = null;
      processorRef.current = null;
      processorCustomerRef.current = null;
      if (status !== "idle" && status !== "denied" && status !== "error") {
        updateStatus("idle");
      }
      return;
    }

    let cancelled = false;

    const start = async () => {
      updateStatus("requesting");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        // When not uploading to backend (browser STT only), just hold mic and report streaming
        if (!uploadAudio) {
          updateStatus("streaming");
          return;
        }

        const ctx = new AudioContext();
        if (cancelled) {
          ctx.close();
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        contextRef.current = ctx;

        // AssemblyAI streaming: 16 kHz, 16-bit PCM, mono
        const targetRate = 16000;
        const sourceRate = ctx.sampleRate;
        const ratio = sourceRate / targetRate;

        const sendPcm = (input: Float32Array, speaker: 'rep' | 'customer') => {
          if (!callId || !send) return;
          if (speaker === 'rep' && muted) return;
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
              metadata: {
                sampleRate: targetRate,
                channels: 1,
                codec: 'PCM16',
                timestamp: Date.now(),
                speaker,
              },
            },
          });
        };

        const processor = ctx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;
        processor.onaudioprocess = (e) => {
          if (!streamRef.current || !callId || !send) return;
          const input = e.inputBuffer.getChannelData(0);
          sendPcm(input, 'rep');
        };

        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;
        silentGain.connect(ctx.destination);

        const micSource = ctx.createMediaStreamSource(stream);
        sourceRef.current = micSource;
        micSource.connect(processor);
        processor.connect(silentGain);

        const hasCallAudio = callStream && callStream.getAudioTracks().length > 0;
        if (hasCallAudio) {
          callStreamRef.current = callStream;
          const processorCustomer = ctx.createScriptProcessor(4096, 1, 1);
          processorCustomerRef.current = processorCustomer;
          processorCustomer.onaudioprocess = (e) => {
            if (!callStreamRef.current || !callId || !send) return;
            const input = e.inputBuffer.getChannelData(0);
            sendPcm(input, 'customer');
          };
          const callSource = ctx.createMediaStreamSource(callStream);
          sourceCustomerRef.current = callSource;
          callSource.connect(processorCustomer);
          processorCustomer.connect(silentGain);
        }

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
      sourceCustomerRef.current = null;
      destRef.current = null;
      processorRef.current = null;
      processorCustomerRef.current = null;
    };
  }, [enabled, callId, send, muted, callStream ?? null, updateStatus, retryTrigger]);

  return { status };
}
