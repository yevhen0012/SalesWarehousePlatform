-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "permissions_key_key" ON "permissions"("key");

-- CreateIndex
CREATE UNIQUE INDEX "roles_key_key" ON "roles"("key");

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed: permissions (expandable - add more keys as needed)
INSERT INTO "permissions" ("id", "key", "name", "description", "category", "created_at", "updated_at") VALUES
  (gen_random_uuid(), 'dashboard:view', 'View Dashboard', 'Access main dashboard', 'General', NOW(), NOW()),
  (gen_random_uuid(), 'rep_portal:access', 'Rep Portal', 'Access rep portal and dialer', 'General', NOW(), NOW()),
  (gen_random_uuid(), 'settings:view', 'View Settings', 'Access user and org settings', 'General', NOW(), NOW()),
  (gen_random_uuid(), 'command_center:access', 'Command Center', 'Client command center', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'metrics:view', 'Business Metrics', 'View business metrics', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'talent:view', 'Talent', 'Talent and recruiting', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'clients:view', 'Clients', 'Manage clients', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'quote_approvals:view', 'Quote Approvals', 'Quote approvals', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'campaigns:view', 'Campaigns', 'Campaigns and monitor', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'call_center:view', 'Call Center', 'Call center outbound/inbound', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'ai_coaching:view', 'AI Coaching', 'AI coaching', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'ai_lead:view', 'AI Lead Engagement', 'AI lead engagement', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'training:view', 'Training', 'Training modules and onboarding', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'compliance:view', 'Compliance', 'Compliance rules and violations', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'quality_assurance:view', 'Quality Assurance', 'QA', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'analytics:view', 'Analytics', 'Analytics and reports', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'knowledge_base:view', 'Knowledge Base', 'Knowledge base', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'social_feed:view', 'Social Feed', 'Social feed', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'management:access', 'Management', 'User and org management', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'admin:users', 'Admin Users', 'List and invite users', 'Admin', NOW(), NOW()),
  (gen_random_uuid(), 'super_admin:all', 'Super Admin', 'Platform-wide admin (roles, remove users)', 'Super Admin', NOW(), NOW());

-- Seed: roles (key matches PlatformRole; expandable - add new roles later)
INSERT INTO "roles" ("key", "name", "description", "created_at", "updated_at") VALUES
  ('rep', 'User (Rep)', 'Sales representative', NOW(), NOW()),
  ('admin', 'Admin', 'Business owner/manager', NOW(), NOW()),
  ('super_admin', 'Super Admin', 'Platform owner', NOW(), NOW());

-- PostgreSQL: we need to reference role and permission ids. Use a deterministic approach.
DO $$
DECLARE
  r_rep_id UUID;
  r_admin_id UUID;
  r_super_id UUID;
  p_ids RECORD;
BEGIN
  SELECT id INTO r_rep_id FROM roles WHERE key = 'rep' LIMIT 1;
  SELECT id INTO r_admin_id FROM roles WHERE key = 'admin' LIMIT 1;
  SELECT id INTO r_super_id FROM roles WHERE key = 'super_admin' LIMIT 1;

  -- Rep: dashboard, rep_portal, settings
  INSERT INTO role_permissions (role_id, permission_id)
  SELECT r_rep_id, id FROM permissions WHERE key IN ('dashboard:view', 'rep_portal:access', 'settings:view');

  -- Admin: rep permissions + all admin-area permissions (except super_admin:all)
  INSERT INTO role_permissions (role_id, permission_id)
  SELECT r_admin_id, id FROM permissions WHERE key IN (
    'dashboard:view', 'rep_portal:access', 'settings:view',
    'command_center:access', 'metrics:view', 'talent:view', 'clients:view', 'quote_approvals:view',
    'campaigns:view', 'call_center:view', 'ai_coaching:view', 'ai_lead:view', 'training:view',
    'compliance:view', 'quality_assurance:view', 'analytics:view', 'knowledge_base:view', 'social_feed:view',
    'management:access', 'admin:users'
  );

  -- Super Admin: all permissions
  INSERT INTO role_permissions (role_id, permission_id)
  SELECT r_super_id, id FROM permissions;
END $$;
