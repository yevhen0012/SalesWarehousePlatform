# Fix Supabase 403 on ringcentral_tokens (Error 42501)

If you see `403` with PostgREST error `42501` ("permission denied for schema public"), Prisma migrations have likely cleared the default Supabase grants.

## Quick fix: run in Supabase SQL Editor

1. Open your Supabase project → **SQL Editor**
2. Run:

```sql
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
```

3. If RLS is enabled on tables, add appropriate policies. The backend uses `service_role` and bypasses RLS.

## Apply via migration

If your migrations run against Supabase:

```bash
npx prisma migrate deploy
```

The migration `20260216203400_grant_ringcentral_tokens_supabase` includes the GRANT statements above.
