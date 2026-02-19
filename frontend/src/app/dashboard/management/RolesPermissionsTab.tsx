"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Shield,
  Key,
  Loader2,
  Plus,
  Check,
  X,
  Settings2,
  Pencil,
  Trash2,
} from "lucide-react";
import Swal from "sweetalert2";
import { api, type AdminPermission, type AdminRoleWithPermissions } from "@/lib/api";
import { getPathsForPermission } from "@/lib/roles";
import { toast } from "sonner";

export function RolesPermissionsTab() {
  const [roles, setRoles] = useState<AdminRoleWithPermissions[]>([]);
  const [permissions, setPermissions] = useState<AdminPermission[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedRoles, setExpandedRoles] = useState<Record<string, boolean>>({});
  const [expandedPermissions, setExpandedPermissions] = useState<Record<string, boolean>>({});
  const [showCreatePermission, setShowCreatePermission] = useState(false);
  const [showCreateRole, setShowCreateRole] = useState(false);
  const [assignModalRole, setAssignModalRole] = useState<AdminRoleWithPermissions | null>(null);
  const [assignModalSelectedIds, setAssignModalSelectedIds] = useState<Set<string>>(new Set());
  const [assignSaving, setAssignSaving] = useState(false);
  const [editPermission, setEditPermission] = useState<AdminPermission | null>(null);
  const [editRole, setEditRole] = useState<AdminRoleWithPermissions | null>(null);
  const [showAccessHelp, setShowAccessHelp] = useState(false);

  const refetch = useCallback(() => {
    return Promise.all([api.getAdminRoles(), api.getAdminPermissions()])
      .then(([rolesData, permsData]) => {
        setRoles(Array.isArray(rolesData) ? rolesData : []);
        setPermissions(Array.isArray(permsData) ? permsData : []);
      })
      .catch(() => toast.error("Failed to load roles and permissions"));
  }, []);

  useEffect(() => {
    refetch().finally(() => setLoading(false));
  }, [refetch]);

  const toggleRole = (id: string) => {
    setExpandedRoles((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const togglePermission = (id: string) => {
    setExpandedPermissions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openAssignModal = (role: AdminRoleWithPermissions) => {
    setAssignModalRole(role);
    setAssignModalSelectedIds(new Set(role.permissions.map((p) => p.id)));
  };

  const closeAssignModal = () => {
    setAssignModalRole(null);
    setAssignSaving(false);
  };

  const toggleAssignPermission = (permissionId: string) => {
    setAssignModalSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(permissionId)) next.delete(permissionId);
      else next.add(permissionId);
      return next;
    });
  };

  const saveAssignPermissions = async () => {
    if (!assignModalRole) return;
    setAssignSaving(true);
    try {
      await api.setRolePermissions(assignModalRole.id, Array.from(assignModalSelectedIds));
      closeAssignModal();
      await refetch();
      await Swal.fire({ title: "Permissions updated", html: `Role <strong>${assignModalRole.name}</strong> permissions saved.`, icon: "success", timer: 2000, showConfirmButton: false });
    } catch (e: unknown) {
      await Swal.fire({ title: "Error", text: (e as { message?: string })?.message ?? "Failed to update permissions", icon: "error" });
    } finally {
      setAssignSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[200px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-zinc-400" />
      </div>
    );
  }

  const permissionsByCategory = permissions.reduce<Record<string, AdminPermission[]>>((acc, p) => {
    const cat = p.category || "General";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(p);
    return acc;
  }, {});
  const categories = Object.keys(permissionsByCategory).sort();

  return (
    <div className="space-y-8">
      {/* How to set/remove access per page or feature */}
      <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800/30">
        <button
          type="button"
          onClick={() => setShowAccessHelp((p) => !p)}
          className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
        >
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            How to set and remove access per page or feature
          </span>
          {showAccessHelp ? (
            <ChevronDown className="h-4 w-4 text-zinc-500" />
          ) : (
            <ChevronRight className="h-4 w-4 text-zinc-500" />
          )}
        </button>
        {showAccessHelp && (
          <div className="border-t border-zinc-200 px-4 py-3 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
            <ul className="list-inside list-disc space-y-2">
              <li><strong>Each page/route</strong> is tied to a <strong>permission</strong> (e.g. <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-700">compliance:view</code>). Users can open that page only if their role has that permission.</li>
              <li><strong>Grant access:</strong> Open a role → &quot;Assign permissions&quot; → check the permission for the page/feature → Save.</li>
              <li><strong>Remove access:</strong> Same place → uncheck the permission → Save.</li>
              <li><strong>Sidebar:</strong> Menu items are hidden if the user doesn’t have the required permission. Direct URLs are blocked by the route guard.</li>
              <li><strong>New page:</strong> Add the path–permission mapping in code (<code className="rounded bg-zinc-100 px-1 dark:bg-zinc-700">frontend/src/lib/roles.ts</code>), create the permission below if needed, add the nav link, then assign the permission to the right roles.</li>
              <li><strong>Feature (button/section):</strong> In the component use <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-700">hasPermission(permissions, &quot;permission:key&quot;)</code> to show or hide it.</li>
            </ul>
          </div>
        )}
      </div>

      {/* Create permission - expandable form */}
      <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800/30">
        <button
          type="button"
          onClick={() => setShowCreatePermission((p) => !p)}
          className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Key className="h-4 w-4" />
            Create new permission
          </span>
          {showCreatePermission ? (
            <ChevronDown className="h-4 w-4 text-zinc-500" />
          ) : (
            <ChevronRight className="h-4 w-4 text-zinc-500" />
          )}
        </button>
        {showCreatePermission && (
          <CreatePermissionForm
            onCreated={() => {
              refetch();
              setShowCreatePermission(false);
            }}
            onCancel={() => setShowCreatePermission(false)}
          />
        )}
      </div>

      {/* Create role - expandable form */}
      <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800/30">
        <button
          type="button"
          onClick={() => setShowCreateRole((p) => !p)}
          className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Shield className="h-4 w-4" />
            Create new role
          </span>
          {showCreateRole ? (
            <ChevronDown className="h-4 w-4 text-zinc-500" />
          ) : (
            <ChevronRight className="h-4 w-4 text-zinc-500" />
          )}
        </button>
        {showCreateRole && (
          <CreateRoleForm
            onCreated={() => {
              refetch();
              setShowCreateRole(false);
            }}
            onCancel={() => setShowCreateRole(false)}
          />
        )}
      </div>

      {/* Roles - expandable, with Assign permissions */}
      <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800/30">
        <div className="border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Shield className="h-4 w-4" />
            Roles (expandable)
          </h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Each role has a set of permissions. Use &quot;Assign permissions&quot; to change what a role can do.
          </p>
        </div>
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-700">
          {roles.map((role) => {
            const isOpen = expandedRoles[role.id];
            return (
              <li key={role.id}>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleRole(role.id)}
                    className="flex flex-1 items-center justify-between gap-2 px-4 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                  >
                    <span className="flex items-center gap-2">
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
                      )}
                      <span className="font-medium text-zinc-900 dark:text-zinc-100">{role.name}</span>
                      <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs font-mono text-zinc-600 dark:bg-zinc-600 dark:text-zinc-300">
                        {role.key}
                      </span>
                    </span>
                    <span className="text-xs text-zinc-500">
                      {role.permissionKeys.length} permission{role.permissionKeys.length !== 1 ? "s" : ""}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditRole(role)}
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-zinc-300 bg-white p-1.5 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                    title="Edit role"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openAssignModal(role)}
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    Assign permissions
                  </button>
                  {!["rep", "admin", "super_admin"].includes(role.key) && (
                    <button
                      type="button"
                      onClick={async () => {
                        const { isConfirmed } = await Swal.fire({
                          title: "Remove role?",
                          html: `Remove <strong>${role.name}</strong>? This cannot be undone.`,
                          icon: "warning",
                          showCancelButton: true,
                          confirmButtonColor: "#dc2626",
                          cancelButtonColor: "#71717a",
                          confirmButtonText: "Yes, remove",
                        });
                        if (!isConfirmed) return;
                        try {
                          await api.deleteRole(role.id);
                          await Swal.fire({ title: "Role removed", icon: "success", timer: 2000, showConfirmButton: false });
                          await refetch();
                        } catch (e: unknown) {
                          await Swal.fire({ title: "Error", text: (e as { message?: string })?.message ?? "Failed to remove role", icon: "error" });
                        }
                      }}
                      className="flex shrink-0 rounded-lg border border-zinc-300 bg-white p-1.5 text-red-600 hover:bg-red-50 dark:border-zinc-600 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                      title="Remove role"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {isOpen && (
                  <div className="border-t border-zinc-100 bg-zinc-50/50 px-4 py-3 pl-10 dark:border-zinc-700 dark:bg-zinc-900/30">
                    <p className="mb-2 text-xs text-zinc-500 dark:text-zinc-400">
                      {role.description || "No description."}
                    </p>
                    <p className="mb-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">Current permissions</p>
                    <ul className="mb-4 flex flex-wrap gap-2">
                      {role.permissionKeys.map((key) => (
                        <li
                          key={key}
                          className="rounded bg-white px-2 py-1 text-xs font-mono text-zinc-700 shadow-sm dark:bg-zinc-800 dark:text-zinc-300"
                        >
                          {key}
                        </li>
                      ))}
                      {role.permissionKeys.length === 0 && (
                        <li className="text-xs text-zinc-500 dark:text-zinc-400">None assigned</li>
                      )}
                    </ul>
                    <InlineAssignPermissions
                      role={role}
                      permissionsByCategory={permissionsByCategory}
                      categories={categories}
                      onSave={async (permissionIds) => {
                        try {
                          await api.setRolePermissions(role.id, permissionIds);
                          await refetch();
                          await Swal.fire({ title: "Permissions updated", html: `Role <strong>${role.name}</strong> permissions saved.`, icon: "success", timer: 2000, showConfirmButton: false });
                        } catch (e: unknown) {
                          await Swal.fire({ title: "Error", text: (e as { message?: string })?.message ?? "Failed to update permissions", icon: "error" });
                        }
                      }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Permissions - list like roles (no expand/collapse on section) */}
      <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800/30">
        <div className="border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Key className="h-4 w-4" />
            Permissions
          </h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            All permission keys used for access control.
          </p>
        </div>
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-700">
          {[...permissions]
            .sort((a, b) => a.key.localeCompare(b.key))
            .map((p) => {
              const isOpen = expandedPermissions[p.id];
              return (
                <li key={p.id}>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => togglePermission(p.id)}
                      className="flex flex-1 items-center justify-between gap-2 px-4 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                    >
                      <span className="flex items-center gap-2">
                        {isOpen ? (
                          <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
                        )}
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">{p.name}</span>
                        <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs font-mono text-zinc-600 dark:bg-zinc-600 dark:text-zinc-300">
                          {p.key}
                        </span>
                      </span>
                      {p.category && (
                        <span className="text-xs text-zinc-500">{p.category}</span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditPermission(p)}
                      className="shrink-0 rounded-lg border border-zinc-300 bg-white p-1.5 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
                      title="Edit permission"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const { isConfirmed } = await Swal.fire({
                          title: "Remove permission?",
                          html: `Remove <strong>${p.name}</strong> (${p.key})? This will remove it from all roles.`,
                          icon: "warning",
                          showCancelButton: true,
                          confirmButtonColor: "#dc2626",
                          cancelButtonColor: "#71717a",
                          confirmButtonText: "Yes, remove",
                        });
                        if (!isConfirmed) return;
                        try {
                          await api.deletePermission(p.id);
                          await Swal.fire({ title: "Permission removed", icon: "success", timer: 2000, showConfirmButton: false });
                          await refetch();
                        } catch (e: unknown) {
                          await Swal.fire({ title: "Error", text: (e as { message?: string })?.message ?? "Failed to remove permission", icon: "error" });
                        }
                      }}
                      className="shrink-0 rounded-lg border border-zinc-300 bg-white p-1.5 text-red-600 hover:bg-red-50 dark:border-zinc-600 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                      title="Remove permission"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {isOpen && (
                    <div className="border-t border-zinc-100 bg-zinc-50/50 px-4 py-3 pl-10 dark:border-zinc-700 dark:bg-zinc-900/30">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {p.description || "No description."}
                      </p>
                      {p.category && (
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                          Category: {p.category}
                        </p>
                      )}
                      {(() => {
                        const paths = getPathsForPermission(p.key);
                        if (paths.length === 0) return null;
                        return (
                          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                            <span className="font-medium">Guards access to:</span>{" "}
                            {paths.join(", ")}
                          </p>
                        );
                      })()}
                    </div>
                  )}
                </li>
              );
            })}
        </ul>
      </div>

      {/* Assign permissions modal */}
      {assignModalRole && (
        <AssignPermissionsModal
          role={assignModalRole}
          permissionsByCategory={permissionsByCategory}
          categories={categories}
          selectedIds={assignModalSelectedIds}
          onToggle={toggleAssignPermission}
          onSave={saveAssignPermissions}
          onClose={closeAssignModal}
          saving={assignSaving}
        />
      )}

      {/* Edit permission modal */}
      {editPermission && (
        <EditPermissionModal
          permission={editPermission}
          onSave={async (data) => {
            try {
              await api.updatePermission(editPermission.id, data);
              setEditPermission(null);
              await refetch();
              await Swal.fire({ title: "Permission updated", icon: "success", timer: 2000, showConfirmButton: false });
            } catch (e: unknown) {
              await Swal.fire({ title: "Error", text: (e as { message?: string })?.message ?? "Failed to update permission", icon: "error" });
            }
          }}
          onClose={() => setEditPermission(null)}
        />
      )}

      {/* Edit role modal */}
      {editRole && (
        <EditRoleModal
          role={editRole}
          onSave={async (data) => {
            try {
              await api.updateRole(editRole.id, data);
              setEditRole(null);
              await refetch();
              await Swal.fire({ title: "Role updated", icon: "success", timer: 2000, showConfirmButton: false });
            } catch (e: unknown) {
              await Swal.fire({ title: "Error", text: (e as { message?: string })?.message ?? "Failed to update role", icon: "error" });
            }
          }}
          onClose={() => setEditRole(null)}
        />
      )}
    </div>
  );
}

function EditPermissionModal({
  permission,
  onSave,
  onClose,
}: {
  permission: AdminPermission;
  onSave: (data: { name?: string; description?: string; category?: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(permission.name);
  const [description, setDescription] = useState(permission.description ?? "");
  const [category, setCategory] = useState(permission.category ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({ name: name.trim(), description: description.trim() || undefined, category: category.trim() || undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-permission-title">
      <div className="w-full max-w-md rounded-xl bg-white shadow-xl dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
          <h2 id="edit-permission-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Edit permission</h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-700" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-4">
          <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">Key (read-only): <span className="font-mono">{permission.key}</span></p>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">Name</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">Category (optional)</label>
              <input type="text" value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">Description (optional)</label>
              <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100" />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:hover:bg-zinc-700">Cancel</button>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EditRoleModal({
  role,
  onSave,
  onClose,
}: {
  role: AdminRoleWithPermissions;
  onSave: (data: { name?: string; description?: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({ name: name.trim(), description: description.trim() || undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-role-title">
      <div className="w-full max-w-md rounded-xl bg-white shadow-xl dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
          <h2 id="edit-role-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Edit role</h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-700" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-4">
          <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">Key (read-only): <span className="font-mono">{role.key}</span></p>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">Name</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">Description (optional)</label>
              <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100" />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:hover:bg-zinc-700">Cancel</button>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CreatePermissionForm({
  onCreated,
  onCancel,
}: {
  onCreated: () => void;
  onCancel: () => void;
}) {
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const k = key.trim().toLowerCase().replace(/\s+/g, "_");
    if (!k) {
      toast.error("Key is required");
      return;
    }
    setSaving(true);
    try {
      await api.createPermission({
        key: k,
        name: name.trim() || k,
        description: description.trim() || undefined,
        category: category.trim() || undefined,
      });
      toast.success("Permission created");
      onCreated();
    } catch (e: unknown) {
      toast.error((e as { message?: string })?.message ?? "Failed to create permission");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="border-t border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-700 dark:bg-zinc-900/30">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">Key (e.g. area:action)</label>
          <input
            type="text"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="e.g. reports:export"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Display name"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">Category (optional)</label>
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="e.g. Admin, General"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">Description (optional)</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
          />
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Create permission
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function CreateRoleForm({
  onCreated,
  onCancel,
}: {
  onCreated: () => void;
  onCancel: () => void;
}) {
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const k = key.trim().toLowerCase().replace(/\s+/g, "_");
    if (!k) {
      toast.error("Key is required");
      return;
    }
    setSaving(true);
    try {
      await api.createRole({
        key: k,
        name: name.trim() || k,
        description: description.trim() || undefined,
      });
      toast.success("Role created");
      onCreated();
    } catch (e: unknown) {
      toast.error((e as { message?: string })?.message ?? "Failed to create role");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="border-t border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-700 dark:bg-zinc-900/30">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">Key (unique)</label>
          <input
            type="text"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="e.g. manager, viewer"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Display name"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">Description (optional)</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
          />
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Create role
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Inline assign permissions section inside an expanded role. */
function InlineAssignPermissions({
  role,
  permissionsByCategory,
  categories,
  onSave,
}: {
  role: AdminRoleWithPermissions;
  permissionsByCategory: Record<string, AdminPermission[]>;
  categories: string[];
  onSave: (permissionIds: string[]) => Promise<void>;
}) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(role.permissions.map((p) => p.id)));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSelectedIds(new Set(role.permissions.map((p) => p.id)));
  }, [role.id, role.permissionKeys.join(",")]);

  const toggle = (permissionId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(permissionId)) next.delete(permissionId);
      else next.add(permissionId);
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(Array.from(selectedIds));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-600 dark:bg-zinc-800/50">
      <p className="mb-3 text-xs font-semibold text-zinc-700 dark:text-zinc-300">Assign permissions to this role</p>
      <div className="max-h-64 space-y-3 overflow-y-auto">
        {categories.map((cat) => (
          <div key={cat}>
            <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              {cat}
            </p>
            <ul className="space-y-1">
              {(permissionsByCategory[cat] ?? []).map((p) => (
                <li key={p.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggle(p.id)}
                    className="flex items-center gap-2 rounded border border-zinc-200 bg-white px-2 py-1 text-left text-sm hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        selectedIds.has(p.id)
                          ? "border-emerald-500 bg-emerald-500 text-white"
                          : "border-zinc-400 dark:border-zinc-500"
                      }`}
                    >
                      {selectedIds.has(p.id) ? <Check className="h-3 w-3" /> : null}
                    </span>
                    <span className="font-mono text-zinc-800 dark:text-zinc-200">{p.key}</span>
                    <span className="text-zinc-500 dark:text-zinc-400">— {p.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Save permissions
        </button>
      </div>
    </div>
  );
}

function AssignPermissionsModal({
  role,
  permissionsByCategory,
  categories,
  selectedIds,
  onToggle,
  onSave,
  onClose,
  saving,
}: {
  role: AdminRoleWithPermissions;
  permissionsByCategory: Record<string, AdminPermission[]>;
  categories: string[];
  selectedIds: Set<string>;
  onToggle: (permissionId: string) => void;
  onSave: () => Promise<void>;
  onClose: () => void;
  saving: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-modal-title"
    >
      <div className="max-h-[85vh] w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-xl dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
          <h2 id="assign-modal-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Assign permissions: {role.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-300"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-4">
          <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">
            Select the permissions this role should have. Users with this role will get these permissions only if their profile uses this role (platform roles rep/admin/super_admin are mapped to built-in roles).
          </p>
          <div className="space-y-4">
            {categories.map((cat) => (
              <div key={cat}>
                <p className="mb-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">{cat}</p>
                <ul className="space-y-1.5">
                  {(permissionsByCategory[cat] ?? []).map((p) => (
                    <li key={p.id} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggle(p.id)}
                        className="flex items-center gap-2 rounded border border-zinc-200 bg-white px-2 py-1.5 text-left text-sm hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            selectedIds.has(p.id)
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : "border-zinc-400 dark:border-zinc-500"
                          }`}
                        >
                          {selectedIds.has(p.id) ? <Check className="h-3 w-3" /> : null}
                        </span>
                        <span className="font-mono text-zinc-800 dark:text-zinc-200">{p.key}</span>
                        <span className="text-zinc-500 dark:text-zinc-400">— {p.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-zinc-200 px-4 py-3 dark:border-zinc-700">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
