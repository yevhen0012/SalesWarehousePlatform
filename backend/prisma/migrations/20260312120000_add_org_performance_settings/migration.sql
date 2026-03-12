CREATE TABLE "org_performance_settings" (
  "id" UUID NOT NULL,
  "org_id" UUID NOT NULL,
  "calls_goal" INTEGER NOT NULL DEFAULT 50,
  "connects_goal" INTEGER NOT NULL DEFAULT 20,
  "qualified_goal" INTEGER NOT NULL DEFAULT 5,
  "booked_goal" INTEGER NOT NULL DEFAULT 2,
  "bookings_enabled" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "org_performance_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "org_performance_settings_org_id_key" ON "org_performance_settings"("org_id");

ALTER TABLE "org_performance_settings"
ADD CONSTRAINT "org_performance_settings_org_id_fkey"
FOREIGN KEY ("org_id") REFERENCES "organizations"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

ALTER TABLE "org_performance_settings" ENABLE ROW LEVEL SECURITY;
