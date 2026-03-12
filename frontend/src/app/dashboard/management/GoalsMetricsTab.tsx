"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Target, Calendar } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useUser } from "@/contexts/UserContext";

type PerformanceForm = {
  callsGoal: number;
  connectsGoal: number;
  qualifiedGoal: number;
  bookedGoal: number;
  bookingsEnabled: boolean;
};

const DEFAULTS: PerformanceForm = {
  callsGoal: 50,
  connectsGoal: 20,
  qualifiedGoal: 5,
  bookedGoal: 2,
  bookingsEnabled: true,
};

function Toggle({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 rounded-full transition-colors ${
        checked ? "bg-accent-blue" : "bg-muted-bg"
      } disabled:cursor-not-allowed disabled:opacity-60`}
      role="switch"
      aria-checked={checked}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export function GoalsMetricsTab() {
  const { orgs, user } = useUser();
  const availableOrgs = useMemo(() => orgs ?? [], [orgs]);
  const initialOrgId = user?.organizationId ?? availableOrgs[0]?.id ?? "";
  const [selectedOrgId, setSelectedOrgId] = useState(initialOrgId);
  const [members, setMembers] = useState<
    Array<{ user_id: string; email: string | null; full_name: string | null; role: "admin" | "member" | "viewer" }>
  >([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [form, setForm] = useState<PerformanceForm>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [performanceScope, setPerformanceScope] = useState<"org" | "user">("org");

  useEffect(() => {
    if (!selectedOrgId && initialOrgId) {
      setSelectedOrgId(initialOrgId);
    }
  }, [initialOrgId, selectedOrgId]);

  const loadSettings = useCallback(async (orgId: string, targetUserId?: string) => {
    if (!orgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await api.getSettings(orgId, targetUserId);
      setForm(data.performance ?? DEFAULTS);
      setPerformanceScope(data.performanceScope ?? (targetUserId ? "user" : "org"));
    } catch (err: unknown) {
      toast.error((err as { message?: string })?.message ?? "Failed to load goal settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings(selectedOrgId, selectedUserId || undefined);
  }, [loadSettings, selectedOrgId, selectedUserId]);

  useEffect(() => {
    if (!selectedOrgId) {
      setMembers([]);
      setSelectedUserId("");
      return;
    }
    setMembersLoading(true);
    api
      .getOrgMembers(selectedOrgId)
      .then((res) => {
        setMembers(res.members);
        setSelectedUserId((current) =>
          current && res.members.some((member) => member.user_id === current) ? current : ""
        );
      })
      .catch((err: unknown) => {
        setMembers([]);
        toast.error((err as { message?: string })?.message ?? "Failed to load organization users");
      })
      .finally(() => setMembersLoading(false));
  }, [selectedOrgId]);

  async function handleSave() {
    if (!selectedOrgId) return;
    setSaving(true);
    try {
      await api.saveSettings({
        organization: { orgId: selectedOrgId },
        ...(selectedUserId ? { targetUserId: selectedUserId } : {}),
        performance: {
          callsGoal: form.callsGoal,
          connectsGoal: form.connectsGoal,
          qualifiedGoal: form.qualifiedGoal,
          bookedGoal: form.bookedGoal,
          bookingsEnabled: form.bookingsEnabled,
        },
      });
      toast.success("Goal settings saved");
    } catch (err: unknown) {
      toast.error((err as { message?: string })?.message ?? "Failed to save goal settings");
    } finally {
      setSaving(false);
    }
  }

  const goalFields: Array<{
    key: keyof Omit<PerformanceForm, "bookingsEnabled">;
    label: string;
    helper: string;
  }> = [
    { key: "callsGoal", label: "Daily calls target", helper: "Used in Today's Goals on the dashboard." },
    { key: "connectsGoal", label: "Daily connects target", helper: "Tracks successful conversations with prospects." },
    { key: "qualifiedGoal", label: "Daily qualified target", helper: "Used for qualified outcomes during the day." },
    { key: "bookedGoal", label: "Daily booked target", helper: "Only shown when bookings are enabled." },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-border-default bg-surface p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-blue/10 text-accent-blue-light">
            <Target className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-text-primary">Today&apos;s Goals</h2>
            <p className="mt-1 text-sm text-text-muted">
              Admins can update activity targets for each organisation without any code changes.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-border-default bg-surface">
        <div className="border-b border-border-default px-6 py-4">
          <h3 className="text-sm font-semibold text-text-primary">Performance Controls</h3>
          <p className="mt-1 text-sm text-text-muted">
            Change daily targets and switch booking workflows on or off per organisation.
          </p>
        </div>

        <div className="space-y-6 p-6">
          <div>
            <label className="mb-1 block text-sm font-medium text-text-secondary">Organisation</label>
            <select
              value={selectedOrgId}
              onChange={(e) => {
                setSelectedOrgId(e.target.value);
                setSelectedUserId("");
              }}
              className="w-full rounded-lg border border-border-default bg-surface px-3 py-2 text-text-primary focus:border-border-focus focus:outline-none focus:ring-1 focus:ring-border-focus"
            >
              <option value="">Select organisation…</option>
              {availableOrgs.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-text-secondary">User</label>
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              disabled={!selectedOrgId || membersLoading}
              className="w-full rounded-lg border border-border-default bg-surface px-3 py-2 text-text-primary focus:border-border-focus focus:outline-none focus:ring-1 focus:ring-border-focus disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="">Organization default target</option>
              {members.map((member) => (
                <option key={member.user_id} value={member.user_id}>
                  {(member.full_name ?? member.email ?? member.user_id) + ` (${member.role})`}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs text-text-muted">
              Choose a user to set a personal goal override. Leave this on organization default to update the shared org target.
            </p>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-text-muted">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading organisation settings…
            </div>
          ) : !selectedOrgId ? (
            <p className="py-6 text-sm text-text-muted">Select an organisation to manage its daily goals.</p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                {goalFields.map((field) => (
                  <div key={field.key} className="rounded-lg border border-border-default bg-canvas p-4">
                    <label className="block text-sm font-medium text-text-secondary">{field.label}</label>
                    <input
                      type="number"
                      min={0}
                      value={form[field.key]}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          [field.key]: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                        }))
                      }
                      disabled={field.key === "bookedGoal" && !form.bookingsEnabled}
                      className="mt-2 h-10 w-full rounded-lg border border-border-default bg-surface px-3 py-2 text-text-primary focus:border-border-focus focus:outline-none focus:ring-1 focus:ring-border-focus disabled:cursor-not-allowed disabled:opacity-60"
                    />
                    <p className="mt-2 text-xs text-text-muted">{field.helper}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-border-default bg-canvas p-4">
                <p className="text-sm font-medium text-text-primary">
                  {selectedUserId ? "Editing user-specific goals" : "Editing organization default goals"}
                </p>
                <p className="mt-1 text-sm text-text-muted">
                  {selectedUserId
                    ? performanceScope === "user"
                      ? "These targets override the organization defaults for the selected user."
                      : "Saving now will create a user-specific override for the selected user."
                    : "These targets apply to users in the org unless a personal override has been set."}
                </p>
              </div>

              <div className="rounded-lg border border-border-default bg-canvas p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-text-primary">
                      <Calendar className="h-4 w-4 text-accent-amber" />
                      <p className="text-sm font-semibold">Bookings Enabled</p>
                    </div>
                    <p className="mt-1 text-sm text-text-muted">
                      When disabled, booked targets and booking-related prompts or outcomes are hidden from the dialer and dashboard.
                    </p>
                  </div>
                  <Toggle
                    checked={form.bookingsEnabled}
                    onChange={(next) => setForm((prev) => ({ ...prev, bookingsEnabled: next }))}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-accent-green px-4 py-2 text-sm font-medium text-white hover:bg-accent-green/90 disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Save goal settings
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
