-- AlterTable (IF NOT EXISTS for PostgreSQL 9.6+)
ALTER TABLE "violations" ADD COLUMN IF NOT EXISTS "source" TEXT DEFAULT 'voice';
