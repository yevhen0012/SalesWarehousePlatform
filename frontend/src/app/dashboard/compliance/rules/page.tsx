"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  Plus,
  Search,
  Trash2,
  Edit2,
  X,
  Wand2,
  Play,
  Check,
  AlertTriangle,
  User,
  UserCircle,
} from "lucide-react";
import {
  api,
  type ComplianceRule,
  type ComplianceRuleCreateInput,
} from "@/lib/api";
import { useUser } from "@/contexts/UserContext";
import { Button } from "@/components/ui/Button";
import { toast } from "sonner";

const CATEGORIES = ["Disclosure", "Prohibited Language", "Timing", "Consent", "Data Handling", "Licensing"];
const SEVERITIES = ["Low", "Medium", "High", "Critical"];
const JURISDICTIONS = ["UK", "US", "California", "EU", "Global"];

const SEVERITY_COLORS: Record<string, string> = {
  Critical: "bg-accent-red/10 text-accent-red",
  High: "bg-accent-amber/10 text-accent-amber",
  Medium: "bg-accent-amber/10 text-accent-amber",
  Low: "bg-subtle text-text-muted",
};

function phrasesToRegex(phrases: string): string {
  const items = phrases.split(/[,|\n]+/).map((s) => s.trim()).filter(Boolean);
  if (items.length === 0) return "";
  const escaped = items.map((p) => {
    const esc = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return esc.replace(/\s+/g, "\\s+");
  });
  return escaped.length === 1 ? escaped[0]! : `(?:${escaped.join("|")})`;
}

const REGEX_PRESETS: { label: string; pattern: string; category?: string }[] = [
  { label: "Call recording disclosure", pattern: "(?:this\\s+call\\s+)?(?:is\\s+)?(?:being\\s+)?recorded|record(?:ing)?\\s+(?:this\\s+)?call" },
  { label: "Stated purpose", pattern: "calling\\s+about|call(?:ing)?\\s+(?:regarding|to\\s+discuss)" },
  { label: "Asked consent / good time", pattern: "(?:is\\s+)?now\\s+a\\s+good\\s+time|convenient\\s+time|good\\s+time\\s+to\\s+talk" },
  { label: "Introduced company", pattern: "from\\s+[\\w\\s]+(?:company|inc|llc|corp)?" },
  { label: "Do not call / DNC", pattern: "do\\s+not\\s+call|dnc\\s+list|take\\s+(?:you\\s+)?off\\s+(?:the\\s+)?list" },
  { label: "Prohibited guarantee", pattern: "guarantee(?:d|e)?\\s+(?:you|results)|100%\\s+(?:guarantee|sure)" },
  { label: "Profanity (Prohibited Language)", pattern: "fuck|shit|damn|ass|bitch|crap", category: "Prohibited Language" },
];

const inputCls = "w-full rounded-md border border-border-default bg-muted-bg px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted focus:border-border-focus focus:outline-none";
const selectCls = "rounded-md border border-border-default bg-muted-bg px-3 py-2 text-[13px] text-text-primary focus:border-border-focus focus:outline-none";
const labelCls = "block text-xs font-medium text-text-secondary mb-1.5";

export default function ComplianceRulesPage() {
  const searchParams = useSearchParams();
  const { platformRole } = useUser();
  const [rules, setRules] = useState<ComplianceRule[]>([]);
  const [countsByCategory, setCountsByCategory] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ComplianceRule | null>(null);
  const [form, setForm] = useState<ComplianceRuleCreateInput>({
    name: "", description: "", category: "Disclosure", ruleType: "",
    jurisdiction: "", severity: "Medium", detectionPattern: "",
    remediationSteps: "", active: true,
  });
  const [keywordPhrases, setKeywordPhrases] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<ComplianceRule | null>(null);

  const [showSimulate, setShowSimulate] = useState(false);
  const [repTranscript, setRepTranscript] = useState("");
  const [customerTranscript, setCustomerTranscript] = useState("");
  const [simulateResult, setSimulateResult] = useState<{
    satisfied: Array<{ id: string; name: string; category: string; severity: string }>;
    violated: Array<{ id: string; name: string; category: string; severity: string; matchedIn: "rep" | "customer" | "both" }>;
    score: number;
  } | null>(null);
  const [simulating, setSimulating] = useState(false);

  const handleGenerateRegex = () => {
    const regex = phrasesToRegex(keywordPhrases);
    if (regex) { setForm((f) => ({ ...f, detectionPattern: regex })); toast.success("Regex generated"); }
    else { toast.error("Enter at least one phrase"); }
  };

  const handlePresetSelect = (value: string) => {
    const preset = REGEX_PRESETS.find((p) => p.pattern === value);
    setForm((f) => ({ ...f, detectionPattern: value, ...(preset?.category && { category: preset.category }) }));
    setKeywordPhrases("");
    toast.success("Preset applied");
  };

  const handleSimulate = async () => {
    if (!repTranscript.trim() && !customerTranscript.trim()) { toast.error("Enter at least one transcript"); return; }
    setSimulating(true); setSimulateResult(null);
    try {
      const res = await api.simulateComplianceTranscript(repTranscript, customerTranscript);
      setSimulateResult(res); toast.success("Simulation complete");
    } catch { toast.error("Simulation failed"); } finally { setSimulating(false); }
  };

  const loadRules = () => {
    api.getComplianceRules({ category: categoryFilter || undefined, severity: severityFilter || undefined, search: search.trim() || undefined })
      .then((res) => { setRules(res.rules); setCountsByCategory(Object.fromEntries(res.countsByCategory.map((c) => [c.category, c._count.id]))); })
      .catch(() => toast.error("Failed to load rules"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (platformRole !== "admin" && platformRole !== "super_admin") return;
    setLoading(true); loadRules();
  }, [platformRole, categoryFilter, severityFilter]);

  useEffect(() => {
    const cat = searchParams.get("category");
    if (cat) setCategoryFilter(cat);
    const editId = searchParams.get("edit");
    if (editId && rules.length) { const r = rules.find((x) => x.id === editId); if (r) setEditing(r); }
  }, [searchParams, rules]);

  const filteredRules = search.trim()
    ? rules.filter((r) => r.name.toLowerCase().includes(search.toLowerCase()) || (r.description ?? "").toLowerCase().includes(search.toLowerCase()))
    : rules;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.detectionPattern.trim()) { toast.error("Name and Detection Pattern are required"); return; }
    setSaving(true);
    try {
      if (editing) { await api.updateComplianceRule(editing.id, form); toast.success("Rule updated"); }
      else { await api.createComplianceRule(form); toast.success("Rule created"); }
      setShowForm(false); setEditing(null); resetForm(); loadRules();
    } catch { toast.error("Failed to save rule"); } finally { setSaving(false); }
  };

  const handleDeleteClick = (rule: ComplianceRule) => setDeleteConfirm(rule);

  const handleDeleteConfirm = async () => {
    if (!deleteConfirm) return;
    const id = deleteConfirm.id; setDeleteConfirm(null);
    try { await api.deleteComplianceRule(id); toast.success("Rule deleted"); loadRules(); if (editing?.id === id) setEditing(null); }
    catch { toast.error("Failed to delete rule"); }
  };

  const resetForm = () => {
    setForm({ name: "", description: "", category: "Disclosure", ruleType: "", jurisdiction: "", severity: "Medium", detectionPattern: "", remediationSteps: "", active: true });
    setKeywordPhrases("");
  };

  const openEdit = (r: ComplianceRule) => {
    setEditing(r);
    setForm({ name: r.name, description: r.description ?? "", category: r.category, ruleType: r.ruleType ?? "", jurisdiction: r.jurisdiction ?? "", severity: r.severity, detectionPattern: r.detectionPattern, remediationSteps: r.remediationSteps ?? "", active: r.active });
    setShowForm(true);
  };

  if (platformRole !== "admin" && platformRole !== "super_admin") {
    return <div className="p-6"><p className="text-text-muted">Access denied.</p></div>;
  }

  return (
    <div className="min-h-full bg-canvas p-6">
      <div className="mx-auto max-w-[1400px]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-page-title">Compliance Rules</h1>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setShowSimulate(!showSimulate)} leftIcon={showSimulate ? <X className="h-4 w-4" /> : <Play className="h-4 w-4" />}>
              {showSimulate ? "Hide" : "Simulate transcript"}
            </Button>
            <Button onClick={() => { setEditing(null); resetForm(); setShowForm(!showForm); }} leftIcon={showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}>
              {showForm ? "Cancel" : "Add Rule"}
            </Button>
          </div>
        </div>

        {/* Simulate panel */}
        {showSimulate && (
          <div className="mt-6 rounded-lg border border-border-default bg-surface p-5">
            <h2 className="mb-1 text-sm font-semibold text-text-primary">Simulate transcript & detect violations</h2>
            <p className="mb-4 text-xs text-text-muted">Paste sample rep and customer speech to test your rules.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls}><User className="mr-1 inline h-3.5 w-3.5" />Rep transcript</label>
                <textarea value={repTranscript} onChange={(e) => setRepTranscript(e.target.value)}
                  placeholder="Hi, this is John from Acme. Is now a good time to talk?"
                  className={`${inputCls} min-h-[120px]`} rows={5} />
              </div>
              <div>
                <label className={labelCls}><UserCircle className="mr-1 inline h-3.5 w-3.5" />Customer transcript</label>
                <textarea value={customerTranscript} onChange={(e) => setCustomerTranscript(e.target.value)}
                  placeholder="Who is this? Sure, I have a minute."
                  className={`${inputCls} min-h-[120px]`} rows={5} />
              </div>
            </div>
            <div className="mt-4">
              <Button onClick={handleSimulate} disabled={simulating} leftIcon={simulating ? undefined : <Play className="h-4 w-4" />}>
                {simulating ? "Running…" : "Run simulation"}
              </Button>
            </div>
            {simulateResult && (
              <div className="mt-6 space-y-4">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-text-secondary">Compliance score:</span>
                  <span className={`font-mono text-sm font-bold ${
                    simulateResult.score >= 80 ? "text-accent-green" : simulateResult.score >= 50 ? "text-accent-amber" : "text-accent-red"
                  }`}>{simulateResult.score}%</span>
                </div>
                {simulateResult.satisfied.length > 0 && (
                  <div>
                    <h3 className="mb-2 flex items-center gap-2 text-xs font-medium text-accent-green">
                      <Check className="h-3.5 w-3.5" />Satisfied rules ({simulateResult.satisfied.length})
                    </h3>
                    <ul className="space-y-1 rounded-md border border-accent-green/20 bg-accent-green/5 p-3">
                      {simulateResult.satisfied.map((r) => (
                        <li key={r.id} className="flex items-center justify-between text-[12px]">
                          <span className="font-medium text-text-primary">{r.name}</span>
                          <span className="rounded bg-accent-green/10 px-1.5 py-0.5 text-[10px] text-accent-green">{r.category}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {simulateResult.violated.length > 0 && (
                  <div>
                    <h3 className="mb-2 flex items-center gap-2 text-xs font-medium text-accent-red">
                      <AlertTriangle className="h-3.5 w-3.5" />Violations ({simulateResult.violated.length})
                    </h3>
                    <ul className="space-y-1 rounded-md border border-accent-red/20 bg-accent-red/5 p-3">
                      {simulateResult.violated.map((r) => (
                        <li key={r.id} className="flex items-center justify-between text-[12px]">
                          <div>
                            <span className="font-medium text-text-primary">{r.name}</span>
                            <span className="ml-2 text-[10px] text-text-muted">matched in: {r.matchedIn}</span>
                          </div>
                          <span className={`rounded px-1.5 py-0.5 text-[10px] ${SEVERITY_COLORS[r.severity] ?? "bg-subtle text-text-muted"}`}>{r.severity}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {simulateResult.satisfied.length === 0 && simulateResult.violated.length === 0 && (
                  <p className="text-xs text-text-muted">No rules matched this transcript.</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Add/Edit form */}
        {showForm && (
          <form onSubmit={handleSubmit} className="mt-6 rounded-lg border border-border-default bg-surface p-5">
            <h2 className="mb-4 text-sm font-semibold text-text-primary">{editing ? "Edit Rule" : "New Rule"}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className={labelCls}>Name *</label><input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className={inputCls} required /></div>
              <div><label className={labelCls}>Category</label><select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className={`${selectCls} w-full`}>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
              <div><label className={labelCls}>Severity</label><select value={form.severity} onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value }))} className={`${selectCls} w-full`}>{SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
              <div><label className={labelCls}>Jurisdiction</label><select value={form.jurisdiction} onChange={(e) => setForm((f) => ({ ...f, jurisdiction: e.target.value || undefined }))} className={`${selectCls} w-full`}><option value="">Any</option>{JURISDICTIONS.map((j) => <option key={j} value={j}>{j}</option>)}</select></div>
              <div className="sm:col-span-2"><label className={labelCls}>Description</label><textarea value={form.description ?? ""} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className={inputCls} rows={2} /></div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Use a preset or generate from keywords</label>
                <select onChange={(e) => { if (e.target.value) handlePresetSelect(e.target.value); }} className={selectCls} defaultValue="">
                  <option value="">Select preset…</option>
                  {REGEX_PRESETS.map((p) => <option key={p.label} value={p.pattern}>{p.label}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Keywords / phrases (one per line or comma-separated)</label>
                <p className="mb-1 text-[10px] text-text-disabled">Examples: recorded, calling about, good time to talk</p>
                <div className="flex gap-2">
                  <textarea value={keywordPhrases} onChange={(e) => setKeywordPhrases(e.target.value)} placeholder={"recorded\ncalling about\ngood time to talk"} className={`${inputCls} min-h-[72px] flex-1`} rows={3} />
                  <Button type="button" variant="outline" onClick={handleGenerateRegex} leftIcon={<Wand2 className="h-4 w-4" />} className="shrink-0 self-end">Generate regex</Button>
                </div>
              </div>
              <div className="sm:col-span-2"><label className={labelCls}>Detection Pattern (regex) *</label><input value={form.detectionPattern} onChange={(e) => setForm((f) => ({ ...f, detectionPattern: e.target.value }))} className={`${inputCls} font-mono`} placeholder="Generated or paste regex" required /></div>
              <div className="sm:col-span-2"><label className={labelCls}>Remediation Steps</label><textarea value={form.remediationSteps ?? ""} onChange={(e) => setForm((f) => ({ ...f, remediationSteps: e.target.value }))} className={inputCls} rows={2} /></div>
              <div className="flex items-center gap-2 sm:col-span-2">
                <input type="checkbox" id="active" checked={form.active ?? true} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} className="rounded border-border-default bg-muted-bg" />
                <label htmlFor="active" className="text-xs text-text-secondary">Active</label>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <Button type="submit" disabled={saving}>{saving ? "Saving…" : editing ? "Update" : "Create"}</Button>
              <Button type="button" variant="outline" onClick={() => { setShowForm(false); setEditing(null); resetForm(); }}>Cancel</Button>
            </div>
          </form>
        )}

        {/* Filter bar */}
        <div className="mt-6 flex flex-wrap gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search rules..." className={`${inputCls} pl-9`} />
          </div>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={selectCls}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className={selectCls}>
            <option value="">All severities</option>
            {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        {/* Rules table */}
        <div className="mt-6 rounded-lg border border-border-default bg-surface">
          {loading ? (
            <div className="py-12 text-center text-text-muted">Loading…</div>
          ) : filteredRules.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12">
              <ShieldCheck className="h-12 w-12 text-text-disabled" />
              <p className="text-sm text-text-muted">No rules match</p>
            </div>
          ) : (
            <div className="divide-y divide-border-default">
              {filteredRules.map((rule) => (
                <div key={rule.id} className="flex items-center justify-between px-5 py-3 transition-colors duration-100 hover:bg-subtle">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`inline-flex h-5 items-center rounded px-2 text-[11px] font-medium ${SEVERITY_COLORS[rule.severity] ?? "bg-subtle text-text-muted"}`}>{rule.severity}</span>
                      <span className="text-[11px] text-text-muted">{rule.category}</span>
                    </div>
                    <p className="mt-1 text-[13px] font-medium text-text-primary">{rule.name}</p>
                    {rule.description && <p className="mt-0.5 text-xs text-text-muted">{rule.description}</p>}
                    {rule._count && rule._count.violations > 0 && (
                      <p className="mt-1 text-[11px] text-accent-amber">{rule._count.violations} violation(s)</p>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(rule)} className="rounded-md p-2 text-text-muted hover:bg-subtle hover:text-text-secondary"><Edit2 className="h-4 w-4" /></button>
                    <button onClick={() => handleDeleteClick(rule)} className="rounded-md p-2 text-text-muted hover:bg-accent-red/10 hover:text-accent-red"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Delete confirmation modal */}
        {deleteConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="delete-rule-title">
            <div className="absolute inset-0 bg-black/60" onClick={() => setDeleteConfirm(null)} aria-hidden="true" />
            <div className="relative w-full max-w-md rounded-lg border border-border-default bg-elevated p-6">
              <div className="flex flex-col items-center text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-lg bg-accent-red/10">
                  <Trash2 className="h-7 w-7 text-accent-red" />
                </div>
                <h3 id="delete-rule-title" className="font-display text-lg font-semibold text-text-primary">Delete this rule?</h3>
                <p className="mt-2 text-sm text-text-muted">
                  <strong className="text-text-primary">{deleteConfirm.name}</strong> will be permanently removed.
                </p>
              </div>
              <div className="mt-6 flex gap-3">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setDeleteConfirm(null)}>Cancel</Button>
                <Button type="button" className="flex-1 border border-accent-red/20 bg-transparent text-accent-red hover:bg-accent-red/10" onClick={handleDeleteConfirm}>Yes, delete</Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
