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
      .then((res) => { setViolations(res.violations); setCountsByRep(res.countsByRep); })
      .catch(() => toast.error("Failed to load violations"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (platformRole !== "admin" && platformRole !== "super_admin") return;
    loadViolations();
  }, [platformRole]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  };

  const selectAll = () => {
    if (selectedIds.size === violations.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(violations.map((v) => v.id)));
  };

  const handleVerify = async (verified: boolean) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) { toast.error("Select at least one violation"); return; }
    setVerifying(true);
    try {
      if (ids.length === 1) await api.verifyViolation(ids[0], verified);
      else await api.bulkVerifyViolations(ids, verified);
      toast.success(verified ? "Marked as verified" : "Marked as unverified");
      setSelectedIds(new Set());
      const res = await api.getComplianceViolations({ limit: 100 });
      setViolations(res.violations); setCountsByRep(res.countsByRep);
    } catch { toast.error("Failed to update"); } finally { setVerifying(false); }
  };

  if (platformRole !== "admin" && platformRole !== "super_admin") {
    return <div className="p-6"><p className="text-text-muted">Access denied.</p></div>;
  }

  return (
    <div className="min-h-full bg-canvas p-6">
      <div className="mx-auto max-w-[1400px]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-page-title">Violations</h1>
            <p className="mt-1 text-sm text-text-muted">Review and verify compliance violations from calls.</p>
          </div>
          <Button variant="outline" size="sm" onClick={loadViolations} disabled={loading}
            leftIcon={<RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />}>
            Refresh
          </Button>
        </div>

        {countsByRep.length > 0 && (
          <div className="mt-6 rounded-lg border border-border-default bg-surface p-4">
            <h2 className="mb-3 text-section-header">Violations by Rep</h2>
            <div className="flex flex-wrap gap-2">
              {countsByRep.map((r) => (
                <span key={r.userId} className="rounded-md bg-elevated px-3 py-1 text-xs text-text-secondary">
                  {r.repName ?? r.userId} <span className="font-mono text-text-primary">({r._count.id})</span>
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={selectAll}>
            {selectedIds.size === violations.length && violations.length > 0 ? "Deselect all" : "Select all"}
          </Button>
          <Button size="sm" onClick={() => handleVerify(true)} disabled={verifying || selectedIds.size === 0}
            leftIcon={verifying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}>
            Verify selected
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleVerify(false)} disabled={verifying || selectedIds.size === 0}
            leftIcon={<X className="h-4 w-4" />}>
            Unverify selected
          </Button>
        </div>

        <div className="mt-6 rounded-lg border border-border-default bg-surface">
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-text-muted" /></div>
          ) : violations.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12">
              <AlertTriangle className="h-12 w-12 text-text-disabled" />
              <p className="text-sm font-medium text-text-muted">No violations recorded yet</p>
              <p className="max-w-sm text-center text-[11px] text-text-disabled">
                Create a Prohibited Language rule, then start a call and speak or simulate transcript that triggers it.
              </p>
              <Button variant="outline" size="sm" onClick={loadViolations} leftIcon={<RefreshCw className="h-4 w-4" />}>Refresh</Button>
            </div>
          ) : (
            <div className="divide-y divide-border-default">
              {violations.map((v) => (
                <div key={v.id} className="flex items-start gap-4 px-5 py-4 transition-colors duration-100 hover:bg-subtle">
                  <input type="checkbox" checked={selectedIds.has(v.id)} onChange={() => toggleSelect(v.id)} className="mt-1 rounded border-border-default bg-muted-bg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-medium text-text-primary">{v.violationType}</span>
                      <span className={`inline-flex h-5 items-center rounded px-2 text-[11px] font-medium ${
                        v.rule.severity === "Critical" ? "bg-accent-red/10 text-accent-red"
                          : v.rule.severity === "High" ? "bg-accent-amber/10 text-accent-amber"
                          : "bg-subtle text-text-muted"
                      }`}>{v.rule.severity}</span>
                      {v.verified && (
                        <span className="inline-flex h-5 items-center rounded bg-accent-green/10 px-2 text-[11px] font-medium text-accent-green">Verified</span>
                      )}
                    </div>
                    <div className="mt-2 grid gap-0.5 text-[12px] text-text-muted sm:grid-cols-2 sm:gap-x-4">
                      <p><span className="font-medium text-text-secondary">Rep:</span> {v.repName ?? v.userId}{v.repEmail && <span className="ml-1 text-text-disabled">({v.repEmail})</span>}</p>
                      <p><span className="font-medium text-text-secondary">Rule:</span> {v.rule.name}{v.rule.category && <span className="ml-1 text-text-disabled">· {v.rule.category}</span>}</p>
                      {v.call && (
                        <>
                          {v.call.duration != null && <p><span className="font-medium text-text-secondary">Duration:</span> <span className="font-mono">{Math.floor((v.call.duration ?? 0) / 60)}:{String((v.call.duration ?? 0) % 60).padStart(2, "0")}</span></p>}
                          {v.call.callOutcome && <p><span className="font-medium text-text-secondary">Outcome:</span> {v.call.callOutcome}</p>}
                          {(v.source === "simulation" || v.call.status === "simulation") ? (
                            <p><span className="inline-flex h-5 items-center rounded bg-accent-blue/10 px-2 text-[10px] font-medium text-accent-blue-light">Simulation</span></p>
                          ) : (
                            <p><span className="inline-flex h-5 items-center rounded bg-accent-cyan/10 px-2 text-[10px] font-medium text-accent-cyan">Voice call</span></p>
                          )}
                        </>
                      )}
                    </div>
                    {v.call?.transcripts && v.call.transcripts.length > 0 && (
                      <p className="mt-2 max-w-2xl truncate font-mono text-[11px] text-text-disabled">
                        &ldquo;{v.call.transcripts[0]?.text?.slice(0, 120)}{(v.call.transcripts[0]?.text?.length ?? 0) > 120 ? "…" : ""}&rdquo;
                      </p>
                    )}
                    <div className="mt-2 flex items-center gap-4">
                      <p className="text-[10px] text-text-disabled">{new Date(v.createdAt).toLocaleString()}</p>
                      <Link href={`/dashboard/rep-portal/dialer/ended?callId=${v.callId}`} className="inline-flex items-center gap-1 text-xs text-accent-blue-light hover:underline">
                        <Phone className="h-3.5 w-3.5" />View call details<ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
