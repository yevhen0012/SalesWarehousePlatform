"use client";

import { useEffect, useState } from "react";
import {
  Building2,
  Plus,
  Users,
  ChevronRight,
  Loader2,
  Trash2,
  UserPlus,
  Search,
} from "lucide-react";
import { useUser } from "@/contexts/UserContext";
import { api, type OrgRole, type OrgResponse } from "@/lib/api";
import { toast } from "sonner";

type Member = {
  user_id: string;
  email: string | null;
  full_name: string | null;
  role: OrgRole;
  created_at: string;
};

function memberDisplayName(m: Member): string {
  return (m.full_name?.trim() || m.email?.trim() || m.user_id) ?? m.user_id;
}

export function OrgsTab() {
  const { orgs, refetch, platformRole, loading } = useUser();
  const [selectedOrg, setSelectedOrg] = useState<OrgResponse | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [newOrgName, setNewOrgName] = useState("");
  const [creating, setCreating] = useState(false);
  const [addEmail, setAddEmail] = useState("");
  const [addRole, setAddRole] = useState<OrgRole>("member");
  const [adding, setAdding] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [updating, setUpdating] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!selectedOrg || selectedOrg.role !== "admin") {
      setMembers([]);
      return;
    }
    setMembersLoading(true);
    api
      .getOrgMembers(selectedOrg.id)
      .then((r) => setMembers(r.members))
      .catch(() => toast.error("Failed to load members"))
      .finally(() => setMembersLoading(false));
  }, [selectedOrg]);

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setCreating(true);
    try {
      const { org } = await api.createOrg(newOrgName.trim());
      setNewOrgName("");
      await refetch();
      setSelectedOrg({ ...org, role: "admin" });
      toast.success("Organization created");
    } catch (err: unknown) {
      toast.error((err as { message?: string })?.message ?? "Failed to create");
    } finally {
      setCreating(false);
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrg || !addEmail.trim()) return;
    setAdding(true);
    try {
      await api.addOrgMember(selectedOrg.id, addEmail.trim(), addRole, { byEmail: true });
      setAddEmail("");
      const { members: m } = await api.getOrgMembers(selectedOrg.id);
      setMembers(m);
      toast.success("Member added");
    } catch (err: unknown) {
      toast.error((err as { message?: string })?.message ?? "Failed to add");
    } finally {
      setAdding(false);
    }
  }

  async function handleUpdateRole(userId: string, role: OrgRole) {
    if (!selectedOrg) return;
    setUpdating(userId);
    try {
      await api.updateOrgMemberRole(selectedOrg.id, userId, role);
      setMembers((prev) => prev.map((m) => (m.user_id === userId ? { ...m, role } : m)));
      toast.success("Role updated");
    } catch {
      toast.error("Failed to update");
    } finally {
      setUpdating(null);
    }
  }

  async function handleRemoveMember(userId: string) {
    if (!selectedOrg) return;
    setRemoving(userId);
    try {
      await api.removeOrgMember(selectedOrg.id, userId);
      setMembers((prev) => prev.filter((m) => m.user_id !== userId));
      toast.success("Member removed");
    } catch {
      toast.error("Failed to remove");
    } finally {
      setRemoving(null);
    }
  }

  async function handleDeleteOrg() {
    if (!selectedOrg) return;
    if (!confirm(`Delete organization "${selectedOrg.name}"? This cannot be undone. All members will be removed and org data deleted.`)) return;
    setDeleting(true);
    try {
      await api.deleteOrg(selectedOrg.id);
      setSelectedOrg(null);
      setMembers([]);
      await refetch();
      toast.success("Organization deleted");
    } catch (err: unknown) {
      toast.error((err as { message?: string })?.message ?? "Failed to delete organization");
    } finally {
      setDeleting(false);
    }
  }

  const canDeleteOrg = selectedOrg && (selectedOrg.role === "admin" || platformRole === "super_admin");

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-3">
      <div className="min-w-0 space-y-4 lg:col-span-1">
        <div className="rounded-lg border border-border-default bg-surface p-6">
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-text-primary">
            <Building2 className="h-5 w-5 text-accent-blue" />
            Your Organizations
          </h2>
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-text-disabled" />
            </div>
          ) : orgs.length === 0 ? (
            <p className="py-4 text-sm text-text-muted">No organizations yet. Create one below.</p>
          ) : (
            <ul className="space-y-1">
              {orgs.map((org) => (
                <li key={org.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedOrg(org)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                      selectedOrg?.id === org.id
                        ? "bg-accent-blue/10 text-accent-blue-light"
                        : "text-text-secondary hover:bg-elevated"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Building2 className="h-4 w-4 shrink-0 text-text-muted" />
                      {org.name}
                    </span>
                    <span className="shrink-0 rounded bg-subtle px-1.5 py-0.5 text-xs text-text-muted">{org.role}</span>
                    <ChevronRight className={`h-4 w-4 shrink-0 text-text-disabled transition-transform ${selectedOrg?.id === org.id ? "rotate-90" : ""}`} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-lg border border-border-default bg-surface p-6">
          <h2 className="mb-4 text-base font-semibold text-text-primary">Create Organization</h2>
          <form onSubmit={handleCreateOrg} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="Organization name"
              className="min-w-0 flex-1 rounded-md border border-border-default bg-muted-bg px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted focus:border-border-focus focus:outline-none sm:min-w-[12rem]"
            />
            <button
              type="submit"
              disabled={creating || !newOrgName.trim()}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-accent-blue px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-blue-light disabled:opacity-50"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Create
            </button>
          </form>
        </div>
      </div>
      <div className="min-w-0 lg:col-span-2">
        {selectedOrg ? (
          <div className="rounded-lg border border-border-default bg-surface">
            <div className="flex flex-col gap-2 border-b border-border-default px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-semibold text-text-primary">
                  <Users className="h-5 w-5 text-accent-blue" />
                  {selectedOrg.name} — Members
                </h2>
                <p className="mt-1 text-sm text-text-muted">
                  {selectedOrg.role === "admin" ? "You can manage members" : "View only (admin can manage)"}
                </p>
              </div>
              {canDeleteOrg && (
                <button
                  type="button"
                  onClick={handleDeleteOrg}
                  disabled={deleting}
                  className="flex shrink-0 items-center gap-2 rounded-lg border border-accent-red/30 bg-surface px-4 py-2 text-sm font-medium text-accent-red hover:bg-accent-red/10 disabled:opacity-50"
                >
                  {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  Delete organization
                </button>
              )}
            </div>
            <div className="p-6">
              {selectedOrg.role !== "admin" ? (
                <p className="text-sm text-text-muted">Contact an organization admin to manage members.</p>
              ) : (
                <>
                  <form onSubmit={handleAddMember} className="mb-4 flex flex-wrap items-center gap-2">
                    <input
                      type="email"
                      value={addEmail}
                      onChange={(e) => setAddEmail(e.target.value)}
                      placeholder="User email"
                      className="min-w-0 flex-1 rounded-md border border-border-default bg-muted-bg px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted focus:border-border-focus focus:outline-none sm:min-w-[10rem]"
                    />
                    <select
                      value={addRole}
                      onChange={(e) => setAddRole(e.target.value as OrgRole)}
                      className="shrink-0 rounded-md border border-border-default bg-muted-bg px-3 py-2 text-[13px] text-text-primary focus:border-border-focus focus:outline-none"
                    >
                      <option value="admin">Admin</option>
                      <option value="member">Member</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    <button
                      type="submit"
                      disabled={adding || !addEmail.trim()}
                      className="flex shrink-0 items-center gap-2 rounded-lg bg-accent-blue px-4 py-2 text-sm font-medium text-white hover:bg-accent-blue-light disabled:opacity-50"
                    >
                      {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                      Add
                    </button>
                  </form>
                  {members.length > 0 && (
                    <div className="mb-4 flex items-center gap-2">
                      <Search className="h-4 w-4 text-text-disabled" />
                      <input
                        type="text"
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        placeholder="Search by name or email…"
                        className="min-w-0 flex-1 rounded-md border border-border-default bg-muted-bg px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted focus:border-border-focus focus:outline-none"
                      />
                    </div>
                  )}
                  {membersLoading ? (
                    <div className="flex justify-center py-12">
                      <Loader2 className="h-8 w-8 animate-spin text-text-disabled" />
                    </div>
                  ) : members.length === 0 ? (
                    <p className="py-8 text-center text-sm text-text-muted">No members yet.</p>
                  ) : (() => {
                    const q = memberSearch.trim().toLowerCase();
                    const filtered = q
                      ? members.filter(
                          (m) =>
                            (m.full_name?.toLowerCase().includes(q) ||
                              m.email?.toLowerCase().includes(q) ||
                              m.user_id.toLowerCase().includes(q))
                        )
                      : members;
                    return (
                    <div className="overflow-hidden rounded-lg border border-border-default">
                      <table className="min-w-full">
                        <thead>
                          <tr className="bg-elevated">
                            <th className="px-4 py-3 text-left text-xs font-medium uppercase text-text-muted">User</th>
                            <th className="px-4 py-3 text-left text-xs font-medium uppercase text-text-muted">Role</th>
                            <th className="px-4 py-3 text-right text-xs font-medium uppercase text-text-muted">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-default">
                          {filtered.length === 0 ? (
                            <tr>
                              <td colSpan={3} className="px-4 py-8 text-center text-sm text-text-muted">
                                No members match &quot;{memberSearch}&quot;
                              </td>
                            </tr>
                          ) : (
                          filtered.map((m) => (
                            <tr key={m.user_id} className="hover:bg-elevated/50">
                              <td className="px-4 py-3">
                                <p className="font-medium text-text-primary">{memberDisplayName(m)}</p>
                                {(m.email || m.full_name) && (
                                  <p className="font-mono text-xs text-text-muted">{m.email ?? m.user_id}</p>
                                )}
                                <p className="text-xs text-text-muted">Joined {new Date(m.created_at).toLocaleDateString()}</p>
                              </td>
                              <td className="px-4 py-3">
                                <select
                                  value={m.role}
                                  onChange={(e) => handleUpdateRole(m.user_id, e.target.value as OrgRole)}
                                  disabled={updating === m.user_id}
                                  className="rounded-md border border-border-default bg-muted-bg px-2 py-1 text-[13px] text-text-primary disabled:opacity-50 focus:border-border-focus focus:outline-none"
                                >
                                  <option value="admin">Admin</option>
                                  <option value="member">Member</option>
                                  <option value="viewer">Viewer</option>
                                </select>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMember(m.user_id)}
                                  disabled={removing === m.user_id}
                                  className="rounded p-1.5 text-text-disabled hover:bg-accent-red/10 hover:text-accent-red disabled:opacity-50"
                                  aria-label="Remove"
                                >
                                  {removing === m.user_id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                                </button>
                              </td>
                            </tr>
                          )))}
                        </tbody>
                      </table>
                    </div>
                    );
                  })()}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-lg border border-border-default bg-elevated/50 py-16">
            <Building2 className="h-12 w-12 text-text-disabled" />
            <p className="mt-2 text-sm text-text-muted">Select an organization</p>
          </div>
        )}
      </div>
    </div>
  );
}
