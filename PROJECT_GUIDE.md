# Project Guide — Structure, Features, Local Run & Deployment

This document covers the **project structure**, **features**, **running locally**, and **deployment to Vercel (frontend) and Render (backend)**.

---

## Table of contents

- [Project structure](#project-structure)
- [Features](#features)
- [Running locally](#running-locally)
- [Deployment: Vercel (frontend)](#deployment-vercel-frontend)
- [Deployment: Render (backend)](#deployment-render-backend)
- [Post-deployment checklist](#post-deployment-checklist)

---

## Project structure

```
MVP/
├── backend/                          # NestJS API + WebSocket
│   ├── prisma/
│   │   ├── schema.prisma              # DB schema
│   │   └── migrations/               # SQL migrations
│   ├── src/
│   │   ├── admin/                    # Platform admin
│   │   ├── assemblyai/               # AssemblyAI streaming STT for AI assistant (stub → RAG/LLM)
│   │   ├── auth/                     # JWT, Google, Supabase, RingCentral OAuth
│   │   ├── calls/                    # Call CRUD, ring-out, end call, transcripts, recording, stats
│   │   ├── compliance/               # Rules, violations, evaluation
│   │   ├── config/                   # Env, Supabase, RingCentral
│   │   ├── health/                   # Health/readiness
│   │   ├── integrations/             # Integration status (e.g. AssemblyAI)
│   │   ├── me/                       # Current user
│   │   ├── orgs/                     # Organizations
│   │   ├── super-admin/              # Super admin endpoints
│   │   ├── transcription/           # Live STT (AssemblyAI streaming), persist transcript
│   │   ├── ws/                       # WebSocket gateway (dialer, transcript, compliance)
│   │   ├── app.module.ts
│   │   └── main.ts
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/                         # Next.js App Router
│   ├── src/
│   │   ├── app/
│   │   │   ├── (auth)/               # Login, signup, forgot-password, reset, OAuth callbacks
│   │   │   ├── dashboard/            # Main app after login
│   │   │   │   ├── page.tsx          # Dashboard home (goals, call logs, AI lead, skills)
│   │   │   │   ├── rep-portal/       # Redirects to dashboard; dialer under rep-portal/dialer
│   │   │   │   │   └── dialer/       # RingCentral dialer, call flow, live transcript
│   │   │   │   ├── compliance/       # Rules, violations, TPI/DNC
│   │   │   │   ├── call-center/      # Outbound, inbound
│   │   │   │   ├── campaigns/        # Campaigns, monitor, surge, AI assignments
│   │   │   │   ├── training/         # Modules, onboarding, skill development
│   │   │   │   ├── analytics/        # Overview, sales, rep performance
│   │   │   │   ├── settings/         # User/org settings
│   │   │   │   └── ...               # Talent, clients, QA, knowledge base, etc.
│   │   │   └── layout.tsx
│   │   ├── components/               # UI, DashboardSidebar, guards, CallLogsSection
│   │   ├── contexts/                 # UserContext
│   │   ├── hooks/                    # useMicrophoneStream, etc.
│   │   └── lib/                      # api, mediaPermissions, roles, websocket
│   ├── .env.example
│   ├── package.json
│   └── next.config.ts
│
├── README.md
└── PROJECT_GUIDE.md                  # This file
```

### Key paths

| Concern | Backend | Frontend |
|--------|---------|----------|
| API entry | `src/main.ts` | — |
| Auth | `auth/` | `app/(auth)/`, `contexts/UserContext.tsx` |
| Calls & dialer | `calls/`, `ws/` | `app/dashboard/rep-portal/dialer/` |
| Live transcript / compliance | `transcription/`, `ws/`, `compliance/` | `dialer/DemoDialerContent.tsx`, `hooks/useMicrophoneStream.ts` |
| AI assistant | `assemblyai/` | Same dialer UI |
| Dashboard & nav | — | `app/dashboard/page.tsx`, `components/dashboard/DashboardSidebar.tsx` |

---

## Features

| Feature | Description |
|--------|-------------|
| **Auth** | Email/password signup & login, Supabase (OTP, magic link, reset), Google OAuth, RingCentral OAuth. |
| **Orgs & roles** | Organizations, members, platform roles (rep / admin / super_admin), permission-based access (RBAC). |
| **Dashboard** | Home view: today’s goals (calls, connects, qualified, booked), recent call logs, AI Lead Intelligence, skills. |
| **Dialer** | RingCentral Embeddable (WebRTC); call flow (ready → in progress → ended); disposition (outcome, notes). |
| **Mic & sound** | Centralized permission helpers for live transcription and call audio. |
| **Live transcript** | Real-time STT via AssemblyAI streaming or browser Speech Recognition; stored per call. |
| **Compliance** | Org-level rules (Disclosure, Prohibited Language, etc.); real-time evaluation; violation alerts; compliance score. |
| **AI Call Assistant** | Same audio → AssemblyAI STT → transcript → stub suggestion (replace with RAG/LLM). |
| **Calls & DB** | Calls with transcripts, compliance score, violations, in-call alert history; `GET /calls/stats/today` for goals. |
| **Compliance UI** | Rules CRUD, violations list, TPI/DNC, simulate transcript. |
| **Training / onboarding** | Training modules, onboarding, skill development (dashboard routes). |
| **Other** | Call center outbound/inbound, AI coaching, campaigns, QA, analytics, knowledge base, settings, admin. |

---

## Running locally

### Prerequisites

- **Node.js** 20+
- **npm** (or yarn/pnpm)
- **Supabase** project (PostgreSQL + Auth)
- **RingCentral** developer app (for dialer)
- **AssemblyAI** API key (optional; for server-side live transcription)

### 1. Clone and install

```bash
git clone <repo-url>
cd MVP

cd backend && npm install && cd ..
cd frontend && npm install && cd ..
```

### 2. Environment

**Backend** (`backend/.env`):

```bash
cp backend/.env.example backend/.env
# Set: DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_JWT_SECRET,
#      FRONTEND_URL (e.g. http://localhost:3000), SESSION_SECRET,
#      RINGCENTRAL_* (client ID, secret, callback URL, etc.),
#      ASSEMBLYAI_API_KEY (optional), API_BASE_URL (e.g. http://localhost:3001 for webhooks)
```

**Frontend** (`frontend/.env`):

```bash
cp frontend/.env.example frontend/.env
# Set: NEXT_PUBLIC_API_URL (e.g. http://localhost:3001),
#      NEXT_PUBLIC_WS_URL (e.g. ws://localhost:3001),
#      NEXT_PUBLIC_RINGCENTRAL_CLIENT_ID, NEXT_PUBLIC_RINGCENTRAL_SERVER (optional)
```

### 3. Database

- Create a Supabase project and get the **direct** PostgreSQL connection string (port 5432).
- Put it in `backend/.env` as `DATABASE_URL`.
- Apply migrations:

```bash
cd backend && npm run db:migrate
```

### 4. Supabase Auth

- In Supabase Dashboard → **Authentication → URL Configuration**, add:
  - **Site URL:** `http://localhost:3000`
  - **Redirect URLs:** `http://localhost:3000`, `http://localhost:3000/auth/callback`, `http://localhost:3000/auth/reset-password`

### 5. Start backend and frontend

```bash
# Terminal 1 — Backend (API + WebSocket)
cd backend && npm run start:dev

# Terminal 2 — Frontend
cd frontend && npm run dev
```

- **Frontend:** [http://localhost:3000](http://localhost:3000)
- **API:** [http://localhost:3001](http://localhost:3001)
- **WebSocket:** `ws://localhost:3001/ws?token=<JWT>`

Open **Dashboard → Dialer**, connect RingCentral, and start a call to verify mic/sound and (if configured) live transcript and compliance.

---

## Deployment: Vercel (frontend)

Deploy the **Next.js frontend** to [Vercel](https://vercel.com).

### 1. Connect repository

- Sign in to Vercel and import the Git repository.
- Set **Root Directory** to `frontend` (so Vercel builds the Next.js app).

### 2. Build settings

- **Framework Preset:** Next.js  
- **Build Command:** `npm run build` (default)  
- **Output Directory:** `.next` (default)  
- **Install Command:** `npm install` or `npm ci`

### 3. Environment variables

In Vercel → Project → **Settings → Environment Variables**, add (for **Production** and optionally Preview):

| Variable | Value | Notes |
|----------|--------|--------|
| `NEXT_PUBLIC_API_URL` | `https://your-backend.onrender.com` | Production API URL (no trailing slash) |
| `NEXT_PUBLIC_WS_URL` | `wss://your-backend.onrender.com` | Production WebSocket URL |
| `NEXT_PUBLIC_RINGCENTRAL_CLIENT_ID` | Your RingCentral app client ID | If using dialer |
| `NEXT_PUBLIC_RINGCENTRAL_SERVER` | `https://platform.ringcentral.com` | Or your RingCentral server |

Redeploy after changing these (they are embedded at build time).

### 4. Deploy

- Push to the connected branch (e.g. `main`); Vercel will build and deploy.
- Or trigger a deploy from the Vercel dashboard.

### 5. Custom domain (optional)

- In Vercel → **Settings → Domains**, add your domain and follow DNS instructions.

---

## Deployment: Render (backend)

Deploy the **NestJS backend** to [Render](https://render.com).

### 1. New Web Service

- **Dashboard → New → Web Service**
- Connect the same Git repository.
- Set **Root Directory** to `backend` (or leave blank and set build/start commands to run from `backend/`).

### 2. Build & start

- **Runtime:** Node  
- **Build Command:** `npm install && npx prisma generate && npm run build`  
  (Or from repo root: `cd backend && npm install && npx prisma generate && npm run build` if root directory is not `backend`.)
- **Start Command:** `npm run start` (runs `node dist/main.js`)

If **Root Directory** is `backend`:

- **Build Command:** `npm ci && npx prisma generate && npm run build`
- **Start Command:** `npm run start`

### 3. Environment variables

In Render → Web Service → **Environment**, add:

| Variable | Value | Notes |
|----------|--------|--------|
| `DATABASE_URL` | Production PostgreSQL URL | Supabase direct connection string (port 5432) |
| `SUPABASE_URL` | Your Supabase project URL | |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key | |
| `SUPABASE_JWT_SECRET` | Supabase JWT secret | |
| `FRONTEND_URL` | `https://your-app.vercel.app` | Your Vercel (or frontend) URL for CORS |
| `SESSION_SECRET` | Strong random string | For JWT signing |
| `RINGCENTRAL_CLIENT_ID` | RingCentral app client ID | |
| `RINGCENTRAL_CLIENT_SECRET` | RingCentral app client secret | |
| `RINGCENTRAL_SERVER` | `https://platform.ringcentral.com` | Or your RC server |
| `RINGCENTRAL_CALLBACK_URL` | `https://your-backend.onrender.com/auth/ringcentral/callback` | Must match RingCentral app redirect URI |
| `API_BASE_URL` | `https://your-backend.onrender.com` | For webhooks and redirects (no trailing slash) |
| `ASSEMBLYAI_API_KEY` | Your AssemblyAI API key | Optional; for live STT |
| `PORT` | `10000` or leave default | Render sets `PORT`; Nest must listen on `process.env.PORT` |

Ensure `main.ts` (or bootstrap) uses `process.env.PORT`:

```ts
await app.listen(process.env.PORT ?? 3001);
```

### 4. Database migrations

Run migrations **before** or **at** first deploy:

- **Option A (recommended):** Run once from your machine with production `DATABASE_URL`:
  ```bash
  cd backend && npx prisma migrate deploy
  ```
- **Option B:** Add a release command in Render: `npx prisma migrate deploy` (so each deploy runs migrations).

### 5. RingCentral webhooks

In the RingCentral developer portal, set your app’s webhook URLs to:

- Telephony: `https://your-backend.onrender.com/calls/webhook/ringcentral`
- RingOut: `https://your-backend.onrender.com/calls/webhook/ringcentral/ringout`

### 6. Health check (optional)

- In Render → **Settings → Health Check Path**, set e.g. `/db-check` or `/integrations/status` if you expose them.

---

## Post-deployment checklist

- [ ] **Backend (Render):** `DATABASE_URL` and all env vars set; migrations applied; `FRONTEND_URL` matches frontend origin; RingCentral callback and webhook URLs use the Render URL.
- [ ] **Frontend (Vercel):** `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` point to the Render backend; build succeeds.
- [ ] **Supabase Auth:** Production site URL and redirect URLs include your Vercel URL (e.g. `https://your-app.vercel.app`, `https://your-app.vercel.app/auth/callback`, `https://your-app.vercel.app/auth/reset-password`).
- [ ] **RingCentral:** Production redirect URI matches `RINGCENTRAL_CALLBACK_URL`; webhook URLs point to Render.
- [ ] **CORS:** Backend allows the Vercel origin; no mixed-content issues (HTTPS everywhere).
- [ ] **Smoke test:** Log in, open Dashboard → Dialer, connect RingCentral, place a test call and confirm live transcript/compliance if configured.
