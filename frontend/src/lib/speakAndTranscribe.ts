"use client";

export type Phrase = { speaker: "rep" | "customer"; text: string };

const win = typeof window !== "undefined" ? (window as unknown as Record<string, unknown>) : null;
const SpeechRecognitionClass = win?.SpeechRecognition ?? win?.webkitSpeechRecognition;
const SpeechSynthesisUtteranceClass = win?.SpeechSynthesisUtterance;
const speechSynthesis = win?.speechSynthesis as { speak: (u: unknown) => void; cancel: () => void } | undefined;

/**
 * Speaks the phrase via TTS and attempts to transcribe it via SpeechRecognition.
 * Mic picks up TTS from speakers. Falls back to original text if recognition fails.
 */
export async function speakAndTranscribe(phrase: Phrase): Promise<string> {
  const fallback = phrase.text;
  if (!SpeechRecognitionClass || !speechSynthesis || !SpeechSynthesisUtteranceClass) {
    if (speechSynthesis && SpeechSynthesisUtteranceClass) {
      const u = new (SpeechSynthesisUtteranceClass as new (s?: string) => { text: string; lang: string })(fallback);
      u.lang = "en-US";
      speechSynthesis.speak(u);
    }
    return fallback;
  }

  return new Promise((resolve) => {
    let resolved = false;
    const rec = new (SpeechRecognitionClass as new () => {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      start: () => void;
      stop: () => void;
      onresult: ((e: { results?: unknown[] }) => void) | null;
      onend: (() => void) | null;
      onerror: (() => void) | null;
    })();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = "en-US";

    const done = (text: string) => {
      if (resolved) return;
      resolved = true;
      try {
        rec.stop();
      } catch {}
      resolve((text || fallback).trim());
    };

    const timeout = setTimeout(() => {
      if (!resolved) done(fallback);
    }, 5000);

    rec.onresult = (e: { results?: unknown[] }) => {
      const arr = Array.from(e.results ?? []);
      const last = arr[arr.length - 1] as { [i: number]: { transcript?: string } } | undefined;
      const transcript = last?.[0]?.transcript;
      if (typeof transcript === "string" && transcript) done(transcript);
    };
    rec.onend = () => {
      if (!resolved) done(fallback);
    };
    rec.onerror = () => {
      if (!resolved) done(fallback);
    };

    speechSynthesis.cancel();
    rec.start();
    setTimeout(() => {
      const u = new (SpeechSynthesisUtteranceClass as new (s?: string) => { text: string; lang: string })(fallback);
      u.lang = "en-US";
      speechSynthesis.speak(u);
    }, 300);
  });
}
