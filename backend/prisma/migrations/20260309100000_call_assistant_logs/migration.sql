-- CreateTable
CREATE TABLE "call_assistant_logs" (
    "id" UUID NOT NULL,
    "call_id" UUID NOT NULL,
    "transcript" TEXT NOT NULL,
    "suggestion" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "call_assistant_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "call_assistant_logs_call_id_idx" ON "call_assistant_logs"("call_id");

-- AddForeignKey
ALTER TABLE "call_assistant_logs" ADD CONSTRAINT "call_assistant_logs_call_id_fkey" FOREIGN KEY ("call_id") REFERENCES "calls"("id") ON DELETE CASCADE ON UPDATE CASCADE;
