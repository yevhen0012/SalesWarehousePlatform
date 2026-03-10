# NestJS API + WebSocket (Supabase)

Node.js backend with **NestJS**, TypeScript, WebSocket (ws), and **Supabase (hosted PostgreSQL)** for auth and data. There is no local database file — the database lives in your Supabase project in the cloud.

## Features

- **Auth**: Custom JWT (email/password signup + login), Sign in with Google (Passport), **Supabase Auth** (email OTP for verification; magic link/reset), RingCentral OAuth
- **Database**: PostgreSQL via **Supabase** — tables `public.users`, `public.profiles`, organizations, etc. (see [Database](#database))
- **WebSocket**: Authenticated WS at `/ws?token=ACCESS_TOKEN` (JWT in query or `Sec-WebSocket-Protocol`). Send JSON `{ "event": "message", "data": <payload> }` to broadcast to all connected clients.

## Setup

1. **Install**

   ```bash
   npm install
   ```

2. **Database (Supabase — required)**

   Create a **Supabase** project and use **Prisma** for migrations.

   - Go to [supabase.com](https://supabase.com) → **New project**.
   - In **Project Settings → Database** copy the **Connection string** (URI). Use the **direct** connection (port **5432**) for migrations.
   - Set `DATABASE_URL` in `.env` to that URI (replace `[YOUR-PASSWORD]` with your DB password).
   - Run migrations: `npm run db:migrate` (or `npx prisma migrate deploy` in production).
   - **Project Settings → API**: copy **Project URL** and **service_role** key for `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.

   **Prisma commands:** `npm run db:generate` (generate client), `npm run db:migrate` (dev migrate), `npm run db:migrate:deploy` (deploy migrations), `npm run db:studio` (open Prisma Studio).

3. **Environment**

   ```bash
   cp .env.example .env
   ```

   Fill in `.env` (see `.env.example`): `DATABASE_URL` (Supabase PostgreSQL URI for Prisma), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` (for Supabase session exchange), `FRONTEND_URL`, `SESSION_SECRET`, Google OAuth vars, RingCentral vars.

   **Supabase Auth:** In Dashboard → Authentication → URL Configuration, add Redirect URLs: `http://localhost:3000/auth/callback`, `http://localhost:3000/auth/reset-password`. Run migration **009_supabase_auth_user_id.sql**.

4. **Run**

   ```bash
   npm run start:dev
   ```

   API: `http://localhost:3001` (or your `PORT`)  
   **Check database**: `GET http://localhost:3001/db-check`  
   WebSocket: `ws://localhost:3001/ws?token=ACCESS_TOKEN`

## API

### Auth

| Method | Path | Body | Description |
|--------|------|------|-------------|
| POST | `/auth/signup` | `{ email, password, confirmPassword }` | Sign up |
| POST | `/auth/login` | `{ email, password }` | Login |
| POST | `/auth/forgot-password` | `{ email }` | Send password reset via Supabase Auth (uses `resetPasswordForEmail`) |
| POST | `/auth/supabase-session` | `{ access_token }` | Exchange Supabase token for app JWT |
| POST | `/auth/supabase-update-password` | `{ access_token, password }` | Sync password after Supabase recovery |
| POST | `/auth/verify-email` | `{ email, code }` | Verify Supabase Auth OTP (6-digit from email) |
| POST | `/auth/resend-verification` | `{ email }` | Resend Supabase OTP email |
| GET | `/auth/google` | — | Redirect to Google OAuth |
| GET | `/auth/google/callback` | — | OAuth callback (backend; redirects to frontend with `?code=`) |
| POST | `/auth/google/exchange` | `{ code }` | Exchange short-lived code for JWT (no token in URL) |
| GET | `/auth/google/redirect-uri` | — | Get redirect URI for Google Console (auth required) |
| POST | `/auth/ringcentral` | — | Get RingCentral auth URL (auth required) |
| GET | `/auth/ringcentral/callback` | — | RingCentral OAuth callback |
| GET | `/auth/ws-token` | — | Short-lived JWT for WebSocket (auth required) |

### Integrations (RingCentral)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/integrations/ringcentral/auth` | `?state=JWT` — Server redirect to RingCentral OAuth |
| GET | `/integrations/ringcentral/init` | Get init URL for redirect flow (auth required) |
| GET | `/integrations/ringcentral/status` | `{ connected, expiresAt }` (auth required) |
| GET | `/integrations/ringcentral/redirect-uri` | Get callback URL (auth required) |
| GET | `/integrations/ringcentral/sip-provision` | SIP provision for Web Phone (auth required) |
| DELETE | `/integrations/ringcentral` | Disconnect RingCentral (auth required) |

### Health & DB

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| GET | `/db-check` | Database connection and tables (super_admin only) |

### Me & Orgs

| Method | Path | Description |
|--------|------|-------------|
| GET | `/me` | Current user and orgs (cookie or Bearer) |
| GET / POST / PATCH / DELETE | `/orgs` | List/create orgs; members CRUD |

### Admin

| Method | Path | Description |
|--------|------|-------------|
| GET | `/admin/users` | List users (admin/super_admin) |
| PATCH | `/admin/users/:id/platform-role` | Set platform role (super_admin) |
| POST | `/admin/invite-user` | Invite user by email |
| GET / POST | `/admin/permissions` | List/create permissions |
| GET / POST | `/admin/roles` | List/create roles |

### Super Admin

| Method | Path | Description |
|--------|------|-------------|
| GET | `/super-admin/organizations` | List all orgs |
| GET | `/super-admin/users` | List all users |

### Calls

| Method | Path | Description |
|--------|------|-------------|
| GET | `/calls` | List calls (paginated; ?page=1&limit=50) |
| GET | `/calls/stats/today` | Today's goals for current user |
| GET | `/calls/:id` | Get call with transcripts, violations |
| PATCH | `/calls/:id` | Update disposition, notes, violations |
| POST | `/calls/start` | Start call (body: ringcentralCallId, etc.) |
| POST | `/calls/ring-out` | Ring-out (body: to, from?, etc.) |
| GET | `/calls/:id/recording` | Stream RingCentral recording |
| POST | `/calls/webhook/ringcentral` | RingCentral telephony webhook (X-Webhook-Secret in prod) |
| POST | `/calls/webhook/ringcentral/ringout` | RingCentral RingOut webhook |
| POST | `/calls/webhook` | Legacy webhook (X-Webhook-Secret in prod) |

### Compliance

| Method | Path | Description |
|--------|------|-------------|
| GET | `/compliance/rules` | List org compliance rules |
| POST | `/compliance/rules` | Create rule |
| PATCH | `/compliance/rules/:id` | Update rule |
| DELETE | `/compliance/rules/:id` | Delete rule |
| GET | `/compliance/violations` | List violations (callId, etc.) |
| POST | `/compliance/simulate` | Simulate compliance on text |

### Settings

| Method | Path | Description |
|--------|------|-------------|
| GET / PATCH | `/settings/profile` | Current user profile |
| GET / PATCH | `/settings/notifications` | Notification preferences |
| GET / PATCH | `/settings/organization` | Organization settings |

## WebSocket

- **URL**: `ws://localhost:3001/ws?token=YOUR_ACCESS_TOKEN`
- **Auth**: JWT as query `token` or in `Sec-WebSocket-Protocol` as `Bearer <token>`.
- **Connected**: Server sends `{ type: 'connected', userId, email }`.
- **Messages**: Send JSON `{ "event": "message", "data": <any payload> }`; server broadcasts `{ type: 'message', from, payload }` to all connected clients.

## Database

Supabase (hosted PostgreSQL). **Migrations are managed by Prisma** (`prisma/schema.prisma` and `prisma/migrations/`). Verify with `GET /db-check` (super_admin only).

**Tables:** `users`, `profiles`, `organizations`, `organization_members`, `permissions`, `roles`, `role_permissions`, `invitations`, `user_notification_settings`, `org_compliance_settings`, `org_quality_settings`, `ringcentral_tokens`, `calls`, `transcripts`, `compliance_rules`, `violations`, `compliance_alerts`, `call_assistant_logs`.

**User roles and orgs** are read and written only through **Prisma** (not the Supabase client). So platform role (`profiles.platform_role`) and org membership (`organization_members`) stay in sync with the schema. Run `npx prisma migrate deploy` (or `npm run db:migrate:deploy`) once so the tables exist; after that you do not need to change the database schema for roles and orgs.

**If you already applied the old SQL migrations** (001–009) and want to switch to Prisma: run `npx prisma migrate resolve --applied 20250211000000_init` once (with `DATABASE_URL` set) so Prisma marks the initial migration as applied; then use Prisma for future changes.

## RingCentral OAuth

**OAU-109 "Redirect URIs do not match"** — The `RINGCENTRAL_CALLBACK_URL` in `.env` must match *exactly* what’s in RingCentral Developer Portal → your app → Auth → Redirect URI.

- Call `GET /integrations/ringcentral/redirect-uri` (auth required) to see the exact value your backend uses.
- Add that value to RingCentral (and remove any old/wrong URIs).
- Protocol, host, port, and path must all match (no trailing slash unless used consistently).
