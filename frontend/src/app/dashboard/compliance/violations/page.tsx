"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  X,
  ChevronRight,
  Loader2,
  Phone,
  RefreshCw,
} from "lucide-react";
import { api, type ComplianceViolation } from "@/lib/api";
import { useUser } from "@/contexts/UserContext";
import { Button } from "@/components/ui/Button";
import { toast } from "sonner";

export default function ComplianceViolationsPage() {
  const { platformRole } = useUser();
  const [violations, setViolations] = useState<ComplianceViolation[]>([]);
  const [countsByRep, setCountsByRep] = useState<
    { userId: string; repName?: string; _count: { id: number } }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [verifying, setVerifying] = useState(false);

  const loadViolations = () => {
    setLoading(true);
    api
      .getComplianceViolations({ limit: 100 })
      .then((res) => {
        setViolations(res.violations);
        setCountsByRep(res.countsByRep);
      })
      .catch(() => toast.error("Failed to load violations"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (platformRole !== "admin" && platformRole !== "super_admin") return;
    loadViolations();
  }, [platformRole]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    if (selectedIds.size === violations.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(violations.map((v) => v.id)));
  };

  const handleVerify = async (verified: boolean) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) {
      toast.error("Select at least one violation");
      return;
    }
    setVerifying(true);
    try {
      if (ids.length === 1) {
        await api.verifyViolation(ids[0], verified);
      } else {
        await api.bulkVerifyViolations(ids, verified);
      }
      toast.success(verified ? "Marked as verified" : "Marked as unverified");
      setSelectedIds(new Set());
      const res = await api.getComplianceViolations({ limit: 100 });
      setViolations(res.violations);
      setCountsByRep(res.countsByRep);
    } catch {
      toast.error("Failed to update");
    } finally {
      setVerifying(false);
    }
  };

  if (platformRole !== "admin" && platformRole !== "super_admin") {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <p className="text-zinc-600">Access denied.</p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Violations (TPI & DNC Compliance)
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Review and verify compliance violations from calls.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadViolations}
          disabled={loading}
          leftIcon={<RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />}
        >
          Refresh
        </Button>
      </div>

      {countsByRep.length > 0 && (
        <div className="mt-6 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
          <h2 className="mb-3 font-semibold text-zinc-900 dark:text-zinc-100">
            Violations by Rep
          </h2>
          <div className="flex flex-wrap gap-2">
            {countsByRep.map((r) => (
              <span
                key={r.userId}
                className="rounded-lg bg-zinc-100 px-3 py-1 text-sm text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              >
                {r.repName ?? r.userId} ({r._count.id})
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={selectAll}
        >
          {selectedIds.size === violations.length && violations.length > 0
            ? "Deselect all"
            : "Select all"}
        </Button>
        <Button
          size="sm"
          className="bg-emerald-600 text-white hover:bg-emerald-700"
          onClick={() => handleVerify(true)}
          disabled={verifying || selectedIds.size === 0}
          leftIcon={verifying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
        >
          Verify selected
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => handleVerify(false)}
          disabled={verifying || selectedIds.size === 0}
          leftIcon={<X className="h-4 w-4" />}
        >
          Unverify selected
        </Button>
      </div>

      <div className="mt-6 rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-zinc-400" />
          </div>
        ) : violations.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <AlertTriangle className="h-12 w-12 text-zinc-300 dark:text-zinc-600" />
            <p className="text-sm font-medium text-zinc-500">No violations recorded yet</p>
            <p className="max-w-sm text-center text-xs text-zinc-400">
              To see violations: create a Prohibited Language rule in Compliance → Rules, then start a call in the dialer and speak or simulate transcript that triggers it.
            </p>
            <Button variant="outline" size="sm" onClick={loadViolations} leftIcon={<RefreshCw className="h-4 w-4" />}>
              Refresh
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-700">
            {violations.map((v) => (
              <div
                key={v.id}
                className="flex items-start gap-4 px-5 py-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.has(v.id)}
                  onChange={() => toggleSelect(v.id)}
                  className="mt-1 rounded border-zinc-300"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {v.violationType}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        v.rule.severity === "Critical"
                          ? "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300"
                          : v.rule.severity === "High"
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300"
                            : "bg-zinc-100 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300"
                      }`}
                    >
                      {v.rule.severity}
                    </span>
                    {v.verified && (
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                        Verified
                      </span>
                    )}
                  </div>
                  <div className="mt-2 grid gap-0.5 text-sm text-zinc-600 dark:text-zinc-400 sm:grid-cols-2 sm:gap-x-4">
                    <p>
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">Rep:</span>{" "}
                      {v.repName ?? v.userId}
                      {v.repEmail && (
                        <span className="ml-1 text-zinc-500">({v.repEmail})</span>
                      )}
                    </p>
                    <p>
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">Rule:</span>{" "}
                      {v.rule.name}
                      {v.rule.category && (
                        <span className="ml-1 text-zinc-500">· {v.rule.category}</span>
                      )}
                    </p>
                    {v.call && (
                      <>
                        {v.call.duration != null && (
                          <p>
                            <span className="font-medium text-zinc-700 dark:text-zinc-300">
                              Duration:
                            </span>{" "}
                            {Math.floor((v.call.duration ?? 0) / 60)}:
                            {String((v.call.duration ?? 0) % 60).padStart(2, "0")}
                          </p>
                        )}
                        {v.call.callOutcome && (
                          <p>
                            <span className="font-medium text-zinc-700 dark:text-zinc-300">
                              Outcome:
                            </span>{" "}
                            {v.call.callOutcome}
                          </p>
                        )}
                        {(v.source === "simulation" || v.call.status === "simulation") ? (
                          <p>
                            <span className="rounded bg-violet-100 px-1.5 py-0.5 text-xs font-medium text-violet-700 dark:bg-violet-900/50 dark:text-violet-300">
                              Simulation
                            </span>
                          </p>
                        ) : (
                          <p>
                            <span className="rounded bg-blue-100 px-1.5 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900/50 dark:text-blue-300">
                              Voice call
                            </span>
                          </p>
                        )}
                      </>
                    )}
                  </div>
                  {v.call?.transcripts && v.call.transcripts.length > 0 && (
                    <p className="mt-2 max-w-2xl truncate text-xs text-zinc-500">
                      &ldquo;{v.call.transcripts[0]?.text?.slice(0, 120)}
                      {(v.call.transcripts[0]?.text?.length ?? 0) > 120 ? "…" : ""}&rdquo;
                    </p>
                  )}
                  <div className="mt-2 flex items-center gap-4">
                    <p className="text-xs text-zinc-400">
                      {new Date(v.createdAt).toLocaleString()}
                    </p>
                    <Link
                      href={`/dashboard/rep-portal/dialer/ended?callId=${v.callId}`}
                      className="inline-flex items-center gap-1 text-sm text-emerald-600 hover:underline"
                    >
                      <Phone className="h-4 w-4" />
                      View call details
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
