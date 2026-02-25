-- When a user is deleted, cascade delete to all related rows.
-- Ensures: profiles, organization_members, ringcentral_tokens, user_notification_settings,
-- calls (and thus transcripts, violations), and invitations (invited_by) are cleaned up.

-- 0. Remove orphan rows (no matching user) so FK constraints can be added. Order: children first.
DELETE FROM "violations" WHERE "call_id" IN (SELECT "id" FROM "calls" WHERE "user_id"::uuid NOT IN (SELECT "id" FROM "users"));
DELETE FROM "transcripts" WHERE "call_id" IN (SELECT "id" FROM "calls" WHERE "user_id"::uuid NOT IN (SELECT "id" FROM "users"));
DELETE FROM "calls" WHERE "user_id"::uuid NOT IN (SELECT "id" FROM "users");
DELETE FROM "violations" WHERE "user_id"::uuid NOT IN (SELECT "id" FROM "users");
DELETE FROM "profiles" WHERE "id"::uuid NOT IN (SELECT "id" FROM "users");
DELETE FROM "organization_members" WHERE "user_id"::uuid NOT IN (SELECT "id" FROM "users");
DELETE FROM "ringcentral_tokens" WHERE "user_id"::uuid NOT IN (SELECT "id" FROM "users");
DELETE FROM "user_notification_settings" WHERE "user_id"::uuid NOT IN (SELECT "id" FROM "users");
DELETE FROM "invitations" WHERE "invited_by"::uuid NOT IN (SELECT "id" FROM "users");

-- 1. profiles: profile.id = user.id (1:1). Make id UUID and FK to users(id) ON DELETE CASCADE
ALTER TABLE "profiles" ALTER COLUMN "id" TYPE UUID USING "id"::uuid;
ALTER TABLE "profiles" DROP CONSTRAINT IF EXISTS "profiles_id_fkey";
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 2. organization_members.user_id -> users.id
ALTER TABLE "organization_members" ALTER COLUMN "user_id" TYPE UUID USING "user_id"::uuid;
ALTER TABLE "organization_members" DROP CONSTRAINT IF EXISTS "organization_members_user_id_fkey";
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 3. ringcentral_tokens.user_id -> users.id
ALTER TABLE "ringcentral_tokens" ALTER COLUMN "user_id" TYPE UUID USING "user_id"::uuid;
ALTER TABLE "ringcentral_tokens" DROP CONSTRAINT IF EXISTS "ringcentral_tokens_user_id_fkey";
ALTER TABLE "ringcentral_tokens" ADD CONSTRAINT "ringcentral_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 4. user_notification_settings.user_id -> users.id
ALTER TABLE "user_notification_settings" ALTER COLUMN "user_id" TYPE UUID USING "user_id"::uuid;
ALTER TABLE "user_notification_settings" DROP CONSTRAINT IF EXISTS "user_notification_settings_user_id_fkey";
ALTER TABLE "user_notification_settings" ADD CONSTRAINT "user_notification_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5. calls.user_id -> users.id (transcripts and violations already cascade from calls)
ALTER TABLE "calls" ALTER COLUMN "user_id" TYPE UUID USING "user_id"::uuid;
ALTER TABLE "calls" DROP CONSTRAINT IF EXISTS "calls_user_id_fkey";
ALTER TABLE "calls" ADD CONSTRAINT "calls_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 6. violations.user_id -> users.id
ALTER TABLE "violations" ALTER COLUMN "user_id" TYPE UUID USING "user_id"::uuid;
ALTER TABLE "violations" DROP CONSTRAINT IF EXISTS "violations_user_id_fkey";
ALTER TABLE "violations" ADD CONSTRAINT "violations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 7. invitations.invited_by -> users.id
ALTER TABLE "invitations" ALTER COLUMN "invited_by" TYPE UUID USING "invited_by"::uuid;
ALTER TABLE "invitations" DROP CONSTRAINT IF EXISTS "invitations_invited_by_fkey";
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
