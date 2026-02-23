-- Add extension_id for webhook ownerId → user mapping; subscription fields for RC webhook subscription
ALTER TABLE "ringcentral_tokens" ADD COLUMN IF NOT EXISTS "extension_id" TEXT;
ALTER TABLE "ringcentral_tokens" ADD COLUMN IF NOT EXISTS "subscription_id" TEXT;
ALTER TABLE "ringcentral_tokens" ADD COLUMN IF NOT EXISTS "subscription_expires_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "ringcentral_tokens_extension_id_idx" ON "ringcentral_tokens"("extension_id");
