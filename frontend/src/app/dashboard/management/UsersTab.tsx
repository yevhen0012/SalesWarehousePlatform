"use client";

import { useEffect, useState } from "react";
import { useUser } from "@/contexts/UserContext";
import { api, type PlatformRole } from "@/lib/api";
import { PLATFORM_ROLE_LABELS } from "@/lib/roles";
import { toast } from "sonner";
import { Users, RefreshCw, Loader2, Search, Trash2 } from "lucide-react";

type UserRow = {
  id: string;
  email?: string;
  full_name?: string;
  platform_role: PlatformRole;
  provider?: string;
  active?: boolean;
};

export function UsersTab() {
  const { platformRole } = useUser();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [confirmRemove, setConfirmRemove] = useState<UserRow | null>(null);

  useEffect(() => {
    if (platformRole !== "super_admin") return;
    loadUsers();
  }, [platformRole]);

  function loadUsers() {
    setLoading(true);
    api
      .getAdminUsers()
      .then((res) => setUsers(res.users))
      .catch(() => toast.error("Failed to load users"))
      .finally(() => setLoading(false));
  }

  async function handleRoleChange(userId: string, newRole: PlatformRole) {
    setUpdating(userId);
    try {
      await api.setUserPlatformRole(userId, newRole);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, platform_role: newRole } : u)));
      toast.success("Role updated");
    } catch {
      toast.error("Failed to update role");
    } finally {
      setUpdating(null);
    }
  }

  async function handleRemoveUser(user: UserRow) {
    setConfirmRemove(null);
    setRemoving(user.id);
    try {
      await api.removeUser(user.id);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      toast.success("User removed");
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message;
      toast.error(msg ?? "Failed to remove user");
    } finally {
      setRemoving(null);
    }
  }

  const q = search.trim().toLowerCase();
  const filteredUsers = q
    ? users.filter(
        (u) =>
          (u.full_name?.toLowerCase().includes(q) ||
            u.email?.toLowerCase().includes(q) ||
            u.id.toLowerCase().includes(q))
      )
    : users;

  return (
    <div className="min-w-0">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-text-primary sm:text-2xl">
            Platform Users
          </h2>
          <p className="mt-1 text-sm text-text-muted sm:text-base">
            Manage users and assign platform roles (Rep, Admin, Super Admin)
          </p>
        </div>
        <button
          type="button"
          onClick={loadUsers}
          disabled={loading}
          className="flex shrink-0 items-center justify-center gap-2 rounded-lg border border-border-default px-4 py-2 text-sm font-medium text-text-secondary hover:bg-elevated disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>
      {users.length > 0 && (
        <div className="mb-4 flex min-w-0 items-center gap-2">
          <Search className="h-4 w-4 shrink-0 text-text-disabled" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email…"
            className="min-w-0 flex-1 rounded-md border border-border-default bg-muted-bg px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted focus:border-border-focus focus:outline-none"
          />
        </div>
      )}
      <div className="min-w-0 overflow-hidden rounded-lg border border-border-default bg-surface">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="h-10 w-10 animate-spin text-accent-blue" />
            <p className="mt-3 text-sm text-text-muted">Loading users…</p>
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Users className="h-12 w-12 text-text-disabled" />
            <p className="mt-3 text-sm text-text-muted">No users found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-border-default bg-elevated">
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-text-muted">User</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-text-muted">Provider</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-text-muted">Platform Role</th>
                  {platformRole === "super_admin" && (
                    <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-text-muted">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-default">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={platformRole === "super_admin" ? 4 : 3} className="px-6 py-12 text-center text-sm text-text-muted">
                      {search ? `No users match "${search}"` : "No users found"}
                    </td>
                  </tr>
                ) : (
                filteredUsers.map((user) => (
                  <tr key={user.id} className="transition-colors hover:bg-elevated/50">
                    <td className="px-6 py-4">
                      <div>
                        <p className="font-medium text-text-primary">{user.full_name ?? user.email ?? user.id}</p>
                        {(user.email || user.full_name) && (
                          <p className="font-mono text-xs text-text-muted">{user.email ?? user.id}</p>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="h-5 rounded px-2 text-[11px] font-medium bg-subtle text-text-secondary">
                        {user.provider ?? "email"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <select
                          value={user.platform_role}
                          onChange={(e) => handleRoleChange(user.id, e.target.value as PlatformRole)}
                          disabled={updating === user.id}
                          className="rounded-md border border-border-default bg-muted-bg px-3 py-2 text-[13px] font-medium text-text-primary focus:border-border-focus focus:outline-none disabled:opacity-50"
                        >
                          {(Object.entries(PLATFORM_ROLE_LABELS) as [PlatformRole, string][]).map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </select>
                        {updating === user.id && <Loader2 className="h-4 w-4 animate-spin text-text-disabled" />}
                      </div>
                    </td>
                    {platformRole === "super_admin" && (
                      <td className="px-6 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmRemove(user)}
                          disabled={removing === user.id}
                          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-accent-red hover:bg-accent-red/10 disabled:opacity-50"
                          title="Remove user"
                        >
                          {removing === user.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <>
                              <Trash2 className="h-4 w-4" /> Remove
                            </>
                          )}
                        </button>
                      </td>
                    )}
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {confirmRemove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="remove-user-title">
          <div className="w-full max-w-sm rounded-lg border border-border-default bg-surface p-6">
            <h3 id="remove-user-title" className="text-lg font-semibold text-text-primary">
              Remove user?
            </h3>
            <p className="mt-2 text-sm text-text-muted">
              Remove <strong>{confirmRemove.full_name ?? confirmRemove.email ?? confirmRemove.id}</strong> from the platform? This cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmRemove(null)}
                className="rounded-lg border border-border-default px-4 py-2 text-sm font-medium text-text-secondary hover:bg-elevated"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleRemoveUser(confirmRemove)}
                disabled={removing === confirmRemove.id}
                className="rounded-lg bg-accent-red px-4 py-2 text-sm font-medium text-white hover:bg-accent-red/80 disabled:opacity-50"
              >
                {removing === confirmRemove.id ? "Removing…" : "Remove user"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
