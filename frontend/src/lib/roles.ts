import type { PlatformRole } from "./api";

/** Check if user has a specific permission (from user.permissions). Super Admin has all. */
export function hasPermission(
  userPermissions: string[] | null | undefined,
  permissionKey: string
): boolean {
  if (!userPermissions) return false;
  if (userPermissions.includes("super_admin:all")) return true;
  return userPermissions.includes(permissionKey);
}

/** Check if user has any of the given permission keys */
export function hasAnyPermission(
  userPermissions: string[] | null | undefined,
  permissionKeys: string[]
): boolean {
  if (!userPermissions) return false;
  if (userPermissions.includes("super_admin:all")) return true;
  return permissionKeys.some((k) => userPermissions.includes(k));
}

/** Display labels for platform roles */
export const PLATFORM_ROLE_LABELS: Record<PlatformRole, string> = {
  rep: "User (Rep)",
  admin: "Admin",
  super_admin: "Super Admin",
};

/** Short labels for compact UI (e.g. dropdowns) */
export const PLATFORM_ROLE_SHORT_LABELS: Record<PlatformRole, string> = {
  rep: "Rep",
  admin: "Admin",
  super_admin: "Super Admin",
};

/** Role descriptions (who they are) */
export const PLATFORM_ROLE_DESCRIPTIONS: Record<PlatformRole, string> = {
  rep: "Sales representative making calls",
  admin: "Business owner/manager",
  super_admin: "Platform owner (client)",
};

/** Permissions per role (for UI, help text, or feature gating) */
export const ROLE_PERMISSIONS: Record<PlatformRole, string[]> = {
  rep: [
    "Access Rep Portal and Dialer",
    "View own compliance status",
    "Use AI Call Assistant",
    "View own performance metrics",
  ],
  admin: [
    "All User permissions",
    "View all agents' compliance & performance",
    "Create/manage compliance rules",
    "Receive violation alerts",
    "Set daily goals for team",
  ],
  super_admin: [
    "All Admin permissions",
    "View all businesses' data",
    "Manage all users across platform",
    "Access platform-wide analytics",
    "System configuration",
  ],
};

/** Role hierarchy: index higher = more privileges */
const ROLE_ORDER: PlatformRole[] = ["rep", "admin", "super_admin"];

/**
 * Returns true if the user's role has at least the required role level.
 * rep < admin < super_admin
 */
export function hasPlatformRole(userRole: PlatformRole | null | undefined, required: PlatformRole): boolean {
  if (!userRole) return false;
  const userLevel = ROLE_ORDER.indexOf(userRole);
  const requiredLevel = ROLE_ORDER.indexOf(required);
  return userLevel >= requiredLevel;
}

/** Check if user can access Rep Portal / dialer (Rep and above) */
export function canAccessRepPortal(role: PlatformRole | null | undefined): boolean {
  return hasPlatformRole(role, "rep");
}

/** Check if user has Admin capabilities (Admin or Super Admin) */
export function canAccessAdminFeatures(role: PlatformRole | null | undefined): boolean {
  return hasPlatformRole(role, "admin");
}

/** Check if user is Super Admin */
export function isSuperAdmin(role: PlatformRole | null | undefined): boolean {
  return role === "super_admin";
}

/** Human-readable label for a platform role */
export function getPlatformRoleLabel(role: PlatformRole | null | undefined, short = false): string {
  if (!role) return "—";
  const map = short ? PLATFORM_ROLE_SHORT_LABELS : PLATFORM_ROLE_LABELS;
  return map[role] ?? role.replace(/_/g, " ");
}

/**
 * Role-based redirect path after login (RBAC).
 * SUPER_ADMIN -> dashboard (platform view); ADMIN -> dashboard; USER (rep) -> rep portal.
 */
export function getDashboardRedirectForRole(role: PlatformRole | null | undefined): string {
  if (!role) return "/dashboard";
  if (role === "rep") return "/dashboard/rep-portal";
  if (role === "admin" || role === "super_admin") return "/dashboard";
  return "/dashboard";
}

/**
 * Route access matrix: paths under /dashboard require at least this role.
 * rep: Dashboard, Rep Portal, Settings only
 * admin: All except super_admin-only
 * super_admin: All
 */
const ROUTE_MIN_ROLE: Record<string, PlatformRole> = {
  "/dashboard": "rep",
  "/dashboard/rep-portal": "rep",
  "/dashboard/settings": "rep",
  "/dashboard/call-center": "rep",
};

const ADMIN_ROUTE_PREFIXES = [
  "/dashboard/command-center",
  "/dashboard/metrics",
  "/dashboard/talent",
  "/dashboard/clients",
  "/dashboard/quote-approvals",
  "/dashboard/campaigns",
  "/dashboard/ai-coaching",
  "/dashboard/ai-lead",
  "/dashboard/training",
  "/dashboard/compliance",
  "/dashboard/quality-assurance",
  "/dashboard/analytics",
  "/dashboard/knowledge-base",
  "/dashboard/social-feed",
  "/dashboard/management",
  "/dashboard/orgs",
  "/dashboard/admin",
  "/dashboard/users",
];

/**
 * Returns the minimum role required for a dashboard path, or null if accessible to all.
 */
export function getMinRoleForPath(pathname: string): PlatformRole | null {
  const normalized = pathname.replace(/\/+$/, "") || "/dashboard";
  if (ROUTE_MIN_ROLE[normalized]) return ROUTE_MIN_ROLE[normalized];
  if (normalized === "/dashboard") return "rep";
  const requiresAdmin = ADMIN_ROUTE_PREFIXES.some((p) => normalized === p || normalized.startsWith(p + "/"));
  return requiresAdmin ? "admin" : "rep";
}

/**
 * Returns true if the user's role can access the given path.
 * Uses permission-based check when permissions are provided and path has a required permission.
 */
export function canAccessPath(
  pathname: string,
  userRole: PlatformRole | null | undefined,
  userPermissions?: string[] | null
): boolean {
  const requiredPermission = getPermissionForPath(pathname);
  if (requiredPermission && userPermissions) {
    return hasPermission(userPermissions, requiredPermission);
  }
  const minRole = getMinRoleForPath(pathname);
  if (!minRole) return true;
  return hasPlatformRole(userRole, minRole);
}

/**
 * HOW TO SET / REMOVE ACCESS PER PAGE OR FEATURE
 * -----------------------------------------------
 * 1. Each dashboard path is mapped below to a permission key (e.g. compliance:view).
 * 2. Users get permissions from their ROLE (Profile.platformRole → Role by key → Role's permissions).
 * 3. Sidebar shows only nav items whose path's permission the user has; route guard blocks access otherwise.
 *
 * TO GRANT ACCESS to a page/feature for a role:
 *   - In Management → Roles & Permissions, expand the role → Assign permissions → check the permission for that page → Save.
 * TO REVOKE ACCESS: Same place, uncheck the permission → Save.
 *
 * TO ADD A NEW PAGE/FEATURE:
 *   - Add an entry here: path → permission key (e.g. "/dashboard/reports": "reports:view").
 *   - Create the permission in the DB if new (Management → Create new permission; key e.g. "reports:view").
 *   - Add the nav item in DashboardSidebar (mainNav or subItems) with the same href.
 *   - Assign the permission to the roles that should see it (Assign permissions for each role).
 *
 * TO GATE A FEATURE (not a full page): Use hasPermission(permissions, "permission:key") in the component.
 */
const PATH_PERMISSION: Record<string, string> = {
  "/dashboard": "dashboard:view",
  "/dashboard/rep-portal": "rep_portal:access",
  "/dashboard/settings": "settings:view",
  "/dashboard/command-center": "command_center:access",
  "/dashboard/metrics": "metrics:view",
  "/dashboard/talent": "talent:view",
  "/dashboard/clients": "clients:view",
  "/dashboard/quote-approvals": "quote_approvals:view",
  "/dashboard/campaigns": "campaigns:view",
  "/dashboard/call-center": "call_center:view",
  "/dashboard/ai-coaching": "ai_coaching:view",
  "/dashboard/ai-lead": "ai_lead:view",
  "/dashboard/training": "training:view",
  "/dashboard/compliance": "compliance:view",
  "/dashboard/quality-assurance": "quality_assurance:view",
  "/dashboard/analytics": "analytics:view",
  "/dashboard/knowledge-base": "knowledge_base:view",
  "/dashboard/social-feed": "social_feed:view",
  "/dashboard/management": "management:access",
  "/dashboard/orgs": "management:access",
  "/dashboard/admin": "super_admin:all",
  "/dashboard/users": "admin:users",
};

/**
 * Returns the permission key required for a path, or null if path uses role-only.
 */
export function getPermissionForPath(pathname: string): string | null {
  const normalized = pathname.replace(/\/+$/, "") || "/dashboard";
  const exact = PATH_PERMISSION[normalized];
  if (exact) return exact;
  const prefix = Object.keys(PATH_PERMISSION).find(
    (p) => normalized === p || normalized.startsWith(p + "/")
  );
  return prefix ? PATH_PERMISSION[prefix] ?? null : null;
}

/** Paths that require a given permission (for display in Management). */
export function getPathsForPermission(permissionKey: string): string[] {
  return Object.entries(PATH_PERMISSION)
    .filter(([, perm]) => perm === permissionKey)
    .map(([path]) => path)
    .sort();
}
