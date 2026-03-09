# Live Transcript → Compliance → AI Assistant

This doc describes how **live transcript**, **compliance**, and the **AI assistant (RAG)** are wired in the dialer.

---

## Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  Frontend (dialer)                                                           │
│  • Mic + optional tab audio → PCM → WebSocket "audio" (speaker: rep/customer)│
│  • Or: browser Speech Recognition → WebSocket "simulate-transcript"         │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  Backend WebSocket (ws.gateway.ts)                                           │
│  • join-call: starts transcription (rep + customer) + AssemblyAI RAG        │
│  • audio → TranscriptionService + AssemblyAIStreamingService                 │
│  • simulate-transcript → compliance eval + broadcast transcript            │
└─────────────────────────────────────────────────────────────────────────────┘
           │                              │                              │
           ▼                              ▼                              ▼
┌──────────────────────┐    ┌──────────────────────┐    ┌──────────────────────┐
│  Live transcript     │    │  Compliance          │    │  AI assistant (RAG)    │
│  • AssemblyAI v3     │    │  • Rep + customer     │    │  • Same audio →       │
│  • Two sessions       │    │    text → rules       │    │    AssemblyAI stream  │
│    (rep, customer)    │    │  • Satisfied/violated│    │  • Final turns →      │
│  • Broadcast          │    │  • Score 0–100%       │    │    suggestion stub    │
│    type: "transcript" │    │  • Broadcast         │    │  • Broadcast          │
│                       │    │    type: "compliance" │    │    assistant-transcript│
│                       │    │  • Alerts to DB       │    │    assistant-suggestion│
└──────────────────────┘    └──────────────────────┘    └──────────────────────┘
           │                              │                              │
           └──────────────────────────────┼──────────────────────────────┘
                                          ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  Frontend (DemoDialerContent)                                                │
│  • handleWsMessage: transcript → setTranscripts; compliance → setRules/score │
│  • assistant-transcript → setAssistantTranscript*; assistant-suggestion →   │
│    setAssistantSuggestion                                                   │
│  • UI: Live Transcript panel, Compliance Monitor, RAG suggestion card       │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 1. Live transcript

**Source of text**

- **AssemblyAI path (default when `USE_ASSEMBLYAI_LIVE_TRANSCRIPTION`):**  
  Frontend sends PCM audio (event `"audio"`) with `speaker: "rep"` or `"customer"`.  
  Backend `TranscriptionService` streams to AssemblyAI v3 (one session per speaker).  
  AssemblyAI returns `Turn` messages → gateway broadcasts `{ type: "transcript", speaker, text, timestamp, isFinal }`.
- **Browser STT path:**  
  Frontend uses Web Speech API and sends `"simulate-transcript"` with `{ callId, speaker, text }`.  
  Gateway broadcasts the same `transcript` shape and runs compliance on that text.

**Backend**

- `backend/src/transcription/transcription.service.ts`: AssemblyAI v3 sessions per `(callId, speaker)`; `sendAudio()` buffers and sends 50–1000 ms chunks; `onTranscript` callback → gateway broadcasts to call.

**Frontend**

- `DemoDialerContent.tsx`: `handleWsMessage` for `msg.type === "transcript"` → `setTranscripts([...prev, { speaker, text, timestamp }])`.  
  Only when `USE_ASSEMBLYAI_LIVE_TRANSCRIPTION` so browser-only mode doesn’t overwrite local transcript.

---

## 2. Compliance

**Input**

- Accumulated **rep** and **customer** transcript text for the call (kept in `callComplianceState` in the gateway).
- Updated on every transcript chunk (from AssemblyAI or from simulate-transcript).

**Logic**

- `ComplianceRulesService.evaluateTranscript(orgId, repTranscript, customerTranscript)` loads org (or default) rules and returns satisfied rules, violated rules, and score.
- Violations are broadcast so the UI can show alerts; they are persisted to DB only when the user saves the call (PATCH `/calls/:id` with violations).
- In-call compliance alerts are written to `compliance_alerts` for history.

**Backend**

- `backend/src/ws/ws.gateway.ts`: On join-call, `onCompliance` callback runs `complianceRules.evaluateTranscript`, then `broadcastToCall(callId, { type: "compliance", satisfiedRules, score, violatedRules })`.
- `backend/src/compliance/`: rules, evaluation, violations.

**Frontend**

- `handleWsMessage` for `msg.type === "compliance"` → `setSatisfiedRules`, `setComplianceScore`, `setViolatedRules`; toast on new violations.
- Real-time compliance panel (score, checklist, prohibited language).
- On Save Call, violations are sent via `api.updateCall(..., { violations })`.

---

## 3. AI assistant (RAG)

**Input**

- Same PCM audio stream as live transcript (rep channel only in current setup: `handleAudio` sends to both transcription and `assemblyai.sendAudio(callId, buf)`).

**Logic**

- `AssemblyAIStreamingService` runs one session per call. It receives audio, returns transcript turns.  
  On each **final** turn, gateway runs stub `ragSuggestionFromTranscript(transcript)` and broadcasts `{ type: "assistant-suggestion", text }`.  
  Optionally replace with real RAG/LLM.

**Backend**

- `backend/src/assemblyai/assemblyai-streaming.service.ts`: `startSession(callId, onTurn)`; `sendAudio(callId, buf)`; on Turn with `isFinal` → broadcast `assistant-transcript` and `assistant-suggestion`, persist to `callAssistantLog`.

**Frontend**

- `handleWsMessage`: `assistant-transcript` → `setAssistantTranscriptAccumulated` / `setAssistantTranscriptPartial`; `assistant-suggestion` → `setAssistantSuggestion`.
- UI: RAG suggestion card and accumulated assistant transcript.

---

## Message types (WebSocket)

| type                  | direction     | meaning |
|-----------------------|---------------|--------|
| `transcript`          | server → client | One transcript chunk (speaker, text, timestamp). |
| `compliance`          | server → client | Satisfied rules, score, violated rules. |
| `assistant-transcript`| server → client | RAG assistant partial/final transcript. |
| `assistant-suggestion`| server → client | RAG suggestion text (from stub or future LLM). |
| `audio`               | client → server | PCM audio (base64), for live STT + RAG. |
| `simulate-transcript` | client → server | Browser STT chunk; server runs compliance and broadcasts transcript. |

---

## File reference

| Concern            | Backend | Frontend |
|--------------------|--------|----------|
| Pipeline orchestration | `ws/ws.gateway.ts` (join-call, handleAudio, handleSimulateTranscript) | `rep-portal/dialer/DemoDialerContent.tsx` (useWebSocket, handleWsMessage) |
| Live transcript (STT) | `transcription/transcription.service.ts` | `hooks/useMicrophoneStream.ts` (sends audio when uploadAudio) |
| Compliance          | `compliance/compliance.service.ts`, `compliance-rules.service.ts` | State: satisfiedRules, violatedRules, complianceScore; UI: Compliance Monitor panel |
| AI assistant        | `assemblyai/assemblyai-streaming.service.ts`; `ragSuggestionFromTranscript` in gateway | State: assistantTranscript*, assistantSuggestion; UI: RAG suggestion card |

---

## Enabling/disabling

- **Live transcript (AssemblyAI):** `USE_ASSEMBLYAI_LIVE_TRANSCRIPTION` in `DemoDialerContent.tsx`. If `false`, frontend uses browser Speech Recognition and does not send audio; transcript still flows via `simulate-transcript` and compliance still runs.
- **Compliance:** Always runs when transcript (or simulate-transcript) is received for a call.
- **AI assistant:** Runs when `AssemblyAIStreamingService.isConfigured()` and join-call is received; uses same audio as transcription when AssemblyAI is used.
