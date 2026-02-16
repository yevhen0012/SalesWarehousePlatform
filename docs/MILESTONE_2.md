# Milestone 2 – Real-Time Call Pipeline

## Summary

Milestone 2 implements the working real-time pipeline for the Rep Portal dialer:

- **Log in** – Existing auth
- **Access dialer (RingCentral authenticated)** – Existing RingCentral OAuth
- **Start a call** – Creates Call record, navigates to call page
- **Live transcript** – WebSocket stream (rep vs customer with colors)
- **Real-time compliance checklist** – Keyword-based, updates as transcript arrives
- **Transcript saved after call ends** – Persisted to DB with compliance score

## Architecture

```
RingCentral Call (OAuth)
      ↓
Audio Stream → Deepgram STT (when DEEPGRAM_API_KEY set)
      ↓
WebSocket → Frontend (transcript + compliance)
      ↓
Compliance Engine (keyword rules)
      ↓
Transcript saved to DB at call end
```

## Database

- **calls** – id, user_id, organization_id, ringcentral_call_id, status, started_at, ended_at, duration, compliance_score
- **transcripts** – id, call_id, speaker (rep/customer), text, timestamp

Run migration: `npx prisma migrate dev`

## Backend

- **POST /calls/start** – Create call record (auth)
- **POST /calls/:id/end** – End call, save duration, compliance score, transcripts
- **POST /calls/webhook** – Receive RingCentral call events (call.started, call.ended)
- **GET /calls** – List user's calls
- **GET /calls/:id** – Get call with transcripts

### WebSocket Events (path: `/ws`)

- `join-call` { callId } – Subscribe to transcript/compliance for this call
- `leave-call` – Unsubscribe
- `end-call` { callId } – Stop transcription, persist (Deepgram session)
- `audio` { callId, data: base64 } – Send audio to Deepgram (when configured)
- `simulate-transcript` { callId, speaker, text } – Demo mode, runs compliance and broadcasts

## Compliance Rules (Keyword-Based)

| Rule                    | Detection |
|-------------------------|-----------|
| Introduced company      | contains "from [company]" |
| Stated purpose          | contains "calling about" |
| Asked consent           | contains "now a good time" |
| Recording disclosure    | contains "recorded" |

## Environment

Add to backend `.env`:

```
DEEPGRAM_API_KEY=   # Optional. If unset, use "Simulate transcript phrase" button for demo.
```

## Demo Flow

1. Log in → Rep Portal → Dialer
2. Connect RingCentral (if not already)
3. Click **Start Call** → Call record created, navigates to call page
4. Click **Simulate transcript phrase** to add sample phrases (triggers compliance detection)
5. Watch live transcript (rep = green, customer = gray) and compliance checklist update
6. Click **End Call** → Transcript and compliance score saved, disposition screen
7. Admin can view calls and transcripts via GET /calls (or future admin UI)

## What's Not Included (Week 3–4)

- AI rule detection, RAG, sentiment
- RingCentral webhook integration (audio capture from real calls)
- Email alerts
