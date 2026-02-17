-- Add call disposition and RC recording fields to calls
ALTER TABLE "calls" ADD COLUMN IF NOT EXISTS "call_outcome" TEXT;
ALTER TABLE "calls" ADD COLUMN IF NOT EXISTS "call_notes" TEXT;
ALTER TABLE "calls" ADD COLUMN IF NOT EXISTS "recording_url" TEXT;
