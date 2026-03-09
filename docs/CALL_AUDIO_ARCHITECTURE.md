# Call Audio & Live AI (RingOut vs WebRTC vs Capture)

This doc explains why live transcript and RAG assistant depend on **capturing call audio**, and how this app supports **RingCentral** with browser capture and WebRTC.

---

## Safari: Tab Audio Cannot Be Captured

**Safari does not support capturing tab/system audio** via `getDisplayMedia({ audio: true })`. So:

- **Chrome/Edge:** Mic (rep) + "Include call audio" (tab share) → rep and customer transcript.
- **Safari:** Mic (rep) works; **customer transcript via tab share will never work** in Safari. It is a browser limitation.

To get **rep + customer transcript in Safari**, you must capture audio **from the call itself**: use **RingCentral Web Phone (WebRTC)** or **Call Media Streaming** so your app receives the remote (customer) audio track directly. The dialer uses **browser (WebRTC) calling** by default so that **calls work in Safari**; full customer transcript in Safari requires integrating the Web Phone SDK to capture the remote track.

---

## Why RingOut Alone Is Not Enough

With **RingOut**, the call path is:

```
Your app  →  RingOut API  →  RingCentral calls YOUR phone  →  RingCentral calls CUSTOMER  →  Bridge
```

**Your app never receives the audio.** So:

- No agent (rep) speech in your backend
- No customer speech in your backend  
→ No live transcription, no RAG assistant.

To get **live transcript + RAG**, your system must **capture** both sides of the call and send that audio to AssemblyAI.

---

## How This App Captures Audio (Browser Capture)

We do **not** have a media stream from RingCentral’s network. We capture audio in the **browser**:

**Important for customer transcript:** When you click “Include call audio (share tab)”, the browser shows a share dialog. You must **choose the RingCentral tab** and check **☑ Share tab audio**. Without that checkbox, customer transcript will not work. **Tab-share customer audio is not supported in Safari.**

| Source | How we get it | Sent as |
|--------|----------------|--------|
| **Agent (rep) speech** | Browser microphone (`getUserMedia`) | `event: "audio"`, `speaker: "rep"` |
| **Customer speech** | Optional: **“Include call audio (share tab)”** — user shares the RingCentral tab with **system audio** (`getDisplayMedia`). That tab plays the call (both sides). We take that stream as a second channel. | `event: "audio"`, `speaker: "customer"` |

So:

1. **Rep only (default)**  
   - Mic → PCM 16 kHz mono → WebSocket `audio` with `speaker: "rep"`.  
   - You get **live transcript for the rep** and RAG assistant driven by rep speech.

2. **Rep + customer (when user enables “Include call audio”)**  
   - Mic → `speaker: "rep"`.  
   - Tab audio (what plays in the RingCentral tab) → `speaker: "customer"`.  
   - Backend runs **two AssemblyAI streaming sessions** (one per speaker), so you get **live transcript for both** and compliance/RAG see both sides.

Customer audio is “whatever the tab plays” (often both parties mixed); it’s not a clean telephony stream. For better separation you’d need **RingCentral WebRTC / Media Streaming** (see below).

---

## Backend Pipeline (NestJS + AssemblyAI)

```
Browser
  ├── Mic PCM (rep)     ──► WebSocket "audio" (speaker: rep)     ──► TranscriptionService (session rep)  ──► AssemblyAI v3
  └── Tab PCM (customer) ──► WebSocket "audio" (speaker: customer) ──► TranscriptionService (session customer) ──► AssemblyAI v3
                                                                                    │
                                                                                    ▼
                                                                            Live transcript (rep + customer)
                                                                                    │
                                                                                    ├──► Compliance (rep + customer text)
                                                                                    └──► RAG assistant (AssemblyAI streaming + stub/LLM)
```

- **Transcription:** One AssemblyAI v3 streaming session per `(callId, speaker)`. Audio is sent with `speaker` so backend routes to the right session.
- **RAG assistant:** Same rep audio is also sent to `AssemblyAIStreamingService` (one session per call); transcript drives the suggestion stub (replace with your RAG/LLM).

---

## What You Need To Do in the UI

1. **Allow microphone** so rep speech is sent.
2. **Allow sound** (and if needed click inside the RingCentral dialer) so you can hear the customer.
3. For **customer transcript**: click **“Include call audio (share tab)”** during the call, share the **RingCentral tab** and enable **system/tab audio**. Then both rep and customer channels are sent and you get two separate live transcripts + RAG.

---

## If You Want Cleaner Two-Channel Audio (Production)

For **clean agent vs customer** streams and no tab-share:

- Use **RingCentral Web Phone (WebRTC)** or **Call Media Streaming** so your app receives:
  - Agent: e.g. local mic or send stream
  - Customer: remote RTP/WebRTC track  
  Then send those two streams (e.g. as two channels or two WebSocket streams with `speaker` tags) to your NestJS backend and into AssemblyAI as you do today (two sessions: rep + customer).

This app’s backend is already set up for **two speakers** (`rep` / `customer`); you’d only change the **frontend** (and/or a media gateway) to feed it from WebRTC/Media Streaming instead of mic + tab share.

---

## Summary

| Setup | Rep transcript | Customer transcript | RAG assistant |
|-------|----------------|---------------------|---------------|
| RingOut, mic only | ✅ | ❌ | ✅ (rep only) |
| RingOut + “Include call audio” (tab share) | ✅ | ✅ (tab audio) | ✅ (both) |
| RingCentral WebRTC / Media Streaming | ✅ | ✅ (clean) | ✅ (both) |

The “AI integration” works when **audio reaches the backend**. The dialer uses **browser (WebRTC)** calling so calls work in Safari; customer transcript via tab share works only in Chrome/Edge. For rep + customer transcript in Safari, use the **Web Phone SDK** to capture the session's remote track.
