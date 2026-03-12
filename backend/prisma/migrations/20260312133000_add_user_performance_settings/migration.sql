CREATE TABLE "user_performance_settings" (
  "id" UUID NOT NULL,
  "org_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "calls_goal" INTEGER NOT NULL DEFAULT 50,
  "connects_goal" INTEGER NOT NULL DEFAULT 20,
  "qualified_goal" INTEGER NOT NULL DEFAULT 5,
  "booked_goal" INTEGER NOT NULL DEFAULT 2,
  "bookings_enabled" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_performance_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "user_performance_settings_org_id_user_id_key" ON "user_performance_settings"("org_id", "user_id");
CREATE INDEX "user_performance_settings_user_id_idx" ON "user_performance_settings"("user_id");

ALTER TABLE "user_performance_settings"
ADD CONSTRAINT "user_performance_settings_org_id_fkey"
FOREIGN KEY ("org_id") REFERENCES "organizations"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

ALTER TABLE "user_performance_settings"
ADD CONSTRAINT "user_performance_settings_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

ALTER TABLE "user_performance_settings" ENABLE ROW LEVEL SECURITY;
