-- CreateTable
CREATE TABLE "compliance_alerts" (
    "id" UUID NOT NULL,
    "call_id" UUID NOT NULL,
    "rule_id" UUID,
    "rule_name" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "compliance_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "compliance_alerts_call_id_idx" ON "compliance_alerts"("call_id");

-- CreateIndex
CREATE INDEX "compliance_alerts_user_id_idx" ON "compliance_alerts"("user_id");

-- CreateIndex
CREATE INDEX "compliance_alerts_created_at_idx" ON "compliance_alerts"("created_at");

-- AddForeignKey
ALTER TABLE "compliance_alerts" ADD CONSTRAINT "compliance_alerts_call_id_fkey" FOREIGN KEY ("call_id") REFERENCES "calls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compliance_alerts" ADD CONSTRAINT "compliance_alerts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
