"use client";

/**
 * Centralized mic and sound permission checks and requests for the dialer.
 * Use these so the user gets consistent messages and we can gate features (e.g. live transcription) on permission state.
 */

export type MicPermissionState = "prompt" | "granted" | "denied" | "unsupported";

/** Check current microphone permission if the Permissions API is available; otherwise returns "prompt". */
export async function checkMicPermission(): Promise<MicPermissionState> {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) return "prompt";
  try {
    const result = await navigator.permissions.query({ name: "microphone" as PermissionName });
    if (result.state === "granted") return "granted";
    if (result.state === "denied") return "denied";
    return "prompt";
  } catch {
    return "prompt";
  }
}

export type RequestMicResult = { ok: true; stream: MediaStream } | { ok: false; reason: "denied" | "not-found" | "error"; message: string };

/**
 * Request microphone access (must be called from a user gesture in strict browsers).
 * Returns the stream on success; caller should stop tracks when done.
 */
export async function requestMicPermission(options?: {
  echoCancellation?: boolean;
  noiseSuppression?: boolean;
  autoGainControl?: boolean;
  sampleRate?: number;
}): Promise<RequestMicResult> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return { ok: false, reason: "error", message: "Microphone is not supported in this browser." };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: options
        ? {
            echoCancellation: options.echoCancellation ?? true,
            noiseSuppression: options.noiseSuppression ?? true,
            autoGainControl: options.autoGainControl ?? true,
            ...(options.sampleRate && { sampleRate: options.sampleRate }),
          }
        : true,
    });
    return { ok: true, stream };
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      return {
        ok: false,
        reason: "denied",
        message:
          "Microphone access was denied. Use the lock or info icon in the address bar → Site settings → set Microphone to Allow, then refresh or try again.",
      };
    }
    if (name === "NotFoundError") {
      return {
        ok: false,
        reason: "not-found",
        message: "No microphone found. Connect a microphone and try again.",
      };
    }
    return {
      ok: false,
      reason: "error",
      message:
        err instanceof Error ? err.message : "Could not access microphone. Check that a mic is connected and not in use by another app.",
    };
  }
}

/** Get a short user-facing message for RequestMicResult when ok is false. */
export function getMicErrorMessage(result: RequestMicResult): string {
  if (result.ok) return "";
  return result.message;
}

export type SoundPermissionState = "locked" | "unlocked" | "unsupported";

/**
 * Check if we can use AudioContext for playback (e.g. call audio).
 * Creates a short-lived context and checks state; in strict browsers playback is "locked" until user gesture.
 */
export function checkSoundPermission(): SoundPermissionState {
  if (typeof window === "undefined") return "unsupported";
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return "unsupported";
  return "locked"; // We can't know without resuming; assume locked until user clicks "Allow sound"
}

/**
 * Unlock sound playback on user gesture. Call from a click handler.
 * Returns an AudioContext that should be kept alive (and closed on unmount) so unlock persists.
 */
export async function requestSoundPermission(): Promise<{
  context: AudioContext | null;
  state: SoundPermissionState;
  message: string;
}> {
  if (typeof window === "undefined") {
    return { context: null, state: "unsupported", message: "Audio not available." };
  }
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) {
    return { context: null, state: "unsupported", message: "Audio not supported in this browser." };
  }
  try {
    const ctx = new Ctx();
    if (ctx.state === "suspended") await ctx.resume();
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
    const unlocked = ctx.state === "running";
    return {
      context: ctx,
      state: unlocked ? "unlocked" : "locked",
      message: unlocked
        ? "Sound allowed. You can hear the call."
        : "Sound is blocked. Use the lock or info icon in the address bar → Site settings → set Sound or Autoplay to Allow, then refresh or try again.",
    };
  } catch {
    return {
      context: null,
      state: "locked",
      message: "Could not enable sound. Check site settings (lock icon in address bar) and try again.",
    };
  }
}
