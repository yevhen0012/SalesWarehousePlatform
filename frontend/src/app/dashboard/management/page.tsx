"use client";

import { useState } from "react";
import { useUser } from "@/contexts/UserContext";
import { hasPermission } from "@/lib/roles";
import { OrgsTab } from "./OrgsTab";
import { UsersTab } from "./UsersTab";
import { RolesPermissionsTab } from "./RolesPermissionsTab";
import { GoalsMetricsTab } from "./GoalsMetricsTab";
import { Shield } from "lucide-react";

type TabId = "goals" | "orgs" | "users" | "roles-permissions";

export default function ManagementPage() {
  const { platformRole, permissions } = useUser();
  const [tab, setTab] = useState<TabId>("goals");
  const showUsersTab = platformRole === "super_admin";
  const showRolesPermissionsTab = hasPermission(permissions, "management:access") || hasPermission(permissions, "admin:users");

  return (
    <div className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
      {/* Hero section */}
      <section className="rounded-lg bg-elevated px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-blue/20 sm:h-12 sm:w-12">
                <Shield className="h-6 w-6 text-accent-blue-light sm:h-7 sm:w-7" />
              </div>
              <div className="min-w-0">
                <h1 className="text-page-title truncate">
                  Roles & Organizations
                </h1>
                <p className="text-sm text-text-secondary sm:text-base">Manage organizations and platform roles</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Content section */}
      <section className="flex-1 py-6 sm:py-8">
        <div className="mx-auto w-full">
          {/* Tabs */}
          <div className="border-b border-border-default">
            <nav className="-mb-px flex flex-wrap gap-x-6 gap-y-2 sm:gap-x-8" aria-label="Tabs">
              <button
                type="button"
                onClick={() => setTab("goals")}
                className={`whitespace-nowrap border-b-2 py-4 text-sm font-medium transition-colors ${
                  tab === "goals"
                    ? "border-accent-green text-accent-green"
                    : "border-transparent text-text-muted hover:border-border-default hover:text-text-secondary"
                }`}
              >
                Today&apos;s Goals
              </button>
              <button
                type="button"
                onClick={() => setTab("orgs")}
                className={`whitespace-nowrap border-b-2 py-4 text-sm font-medium transition-colors ${
                  tab === "orgs"
                    ? "border-accent-green text-accent-green"
                    : "border-transparent text-text-muted hover:border-border-default hover:text-text-secondary"
                }`}
              >
                Organizations
              </button>
              <button
                type="button"
                onClick={() => setTab("users")}
                className={`whitespace-nowrap border-b-2 py-4 text-sm font-medium transition-colors ${
                  tab === "users"
                    ? "border-accent-green text-accent-green"
                    : "border-transparent text-text-muted hover:border-border-default hover:text-text-secondary"
                }`}
              >
                User Management
              </button>
              {/* {showRolesPermissionsTab && (
                <button
                  type="button"
                  onClick={() => setTab("roles-permissions")}
                  className={`whitespace-nowrap border-b-2 py-4 text-sm font-medium transition-colors ${
                    tab === "roles-permissions"
                      ? "border-accent-green text-accent-green"
                      : "border-transparent text-text-muted hover:border-border-default hover:text-text-secondary"
                  }`}
                >
                  Roles & Permissions
                </button>
              )} */}
            </nav>
          </div>

          <div className="mt-8">
            {tab === "goals" && <GoalsMetricsTab />}
            {tab === "orgs" && <OrgsTab />}
            {tab === "roles-permissions" && showRolesPermissionsTab && <RolesPermissionsTab />}
            {tab === "users" && (
              showUsersTab ? (
                <UsersTab />
              ) : (
                <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 rounded-lg border border-border-default bg-subtle p-8">
                  <div className="rounded-full bg-accent-amber/10 p-4">
                    <Shield className="h-12 w-12 text-accent-amber" />
                  </div>
                  <h2 className="text-lg font-semibold text-text-primary">Access restricted</h2>
                  <p className="max-w-sm text-center text-sm text-text-muted">
                    User management is only available to Super Admins. Contact your platform
                    administrator to request access.
                  </p>
                </div>
              )
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
