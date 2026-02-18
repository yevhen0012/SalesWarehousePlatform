-- Run this SQL in Supabase SQL Editor: https://supabase.com/dashboard → Your Project → SQL Editor
-- Fixes: "The table public.compliance_rules does not exist"

-- Compliance rules and violations
CREATE TABLE IF NOT EXISTS "compliance_rules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "rule_type" TEXT,
    "jurisdiction" TEXT,
    "severity" TEXT NOT NULL,
    "detection_pattern" TEXT NOT NULL,
    "remediation_steps" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "compliance_rules_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "violations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "call_id" UUID NOT NULL,
    "rule_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "violation_type" TEXT NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "violations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "compliance_rules_org_id_idx" ON "compliance_rules"("org_id");
CREATE INDEX IF NOT EXISTS "compliance_rules_category_idx" ON "compliance_rules"("category");
CREATE INDEX IF NOT EXISTS "compliance_rules_severity_idx" ON "compliance_rules"("severity");
CREATE INDEX IF NOT EXISTS "compliance_rules_jurisdiction_idx" ON "compliance_rules"("jurisdiction");

CREATE INDEX IF NOT EXISTS "violations_call_id_idx" ON "violations"("call_id");
CREATE INDEX IF NOT EXISTS "violations_user_id_idx" ON "violations"("user_id");
CREATE INDEX IF NOT EXISTS "violations_rule_id_idx" ON "violations"("rule_id");
CREATE INDEX IF NOT EXISTS "violations_created_at_idx" ON "violations"("created_at");

-- Foreign keys (may fail if calls or organizations don't exist - run main tables first)
ALTER TABLE "violations" DROP CONSTRAINT IF EXISTS "violations_call_id_fkey";
ALTER TABLE "violations" ADD CONSTRAINT "violations_call_id_fkey" FOREIGN KEY ("call_id") REFERENCES "calls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "violations" DROP CONSTRAINT IF EXISTS "violations_rule_id_fkey";
ALTER TABLE "violations" ADD CONSTRAINT "violations_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "compliance_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "compliance_rules" DROP CONSTRAINT IF EXISTS "compliance_rules_org_id_fkey";
ALTER TABLE "compliance_rules" ADD CONSTRAINT "compliance_rules_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Alert thresholds (only if org_compliance_settings exists)
ALTER TABLE "org_compliance_settings" ADD COLUMN IF NOT EXISTS "alert_email_critical" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "org_compliance_settings" ADD COLUMN IF NOT EXISTS "alert_email_high" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "org_compliance_settings" ADD COLUMN IF NOT EXISTS "alert_email_medium" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "org_compliance_settings" ADD COLUMN IF NOT EXISTS "alert_email_low" BOOLEAN NOT NULL DEFAULT false;
