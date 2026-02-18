"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  Plus,
  Search,
  Trash2,
  Edit2,
  ChevronDown,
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

const CATEGORIES = [
  "Disclosure",
  "Prohibited Language",
  "Timing",
  "Consent",
  "Data Handling",
  "Licensing",
];
const SEVERITIES = ["Low", "Medium", "High", "Critical"];
const JURISDICTIONS = ["UK", "US", "California", "EU", "Global"];

const SEVERITY_COLORS: Record<string, string> = {
  Critical: "bg-red-100 text-red-800",
  High: "bg-amber-100 text-amber-800",
  Medium: "bg-yellow-100 text-yellow-800",
  Low: "bg-gray-100 text-gray-700",
};

/** Convert simple phrases to regex. Separator: comma, newline, or pipe. */
function phrasesToRegex(phrases: string): string {
  const items = phrases
    .split(/[,|\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (items.length === 0) return "";
  const escaped = items.map((p) => {
    const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return escaped.replace(/\s+/g, "\\s+");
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
    name: "",
    description: "",
    category: "Disclosure",
    ruleType: "",
    jurisdiction: "",
    severity: "Medium",
    detectionPattern: "",
    remediationSteps: "",
    active: true,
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
    if (regex) {
      setForm((f) => ({ ...f, detectionPattern: regex }));
      toast.success("Regex generated");
    } else {
      toast.error("Enter at least one phrase (comma, newline, or | separated)");
    }
  };

  const handlePresetSelect = (value: string) => {
    const preset = REGEX_PRESETS.find((p) => p.pattern === value);
    setForm((f) => ({
      ...f,
      detectionPattern: value,
      ...(preset?.category && { category: preset.category }),
    }));
    setKeywordPhrases("");
    toast.success("Preset applied");
  };

  const handleSimulate = async () => {
    if (!repTranscript.trim() && !customerTranscript.trim()) {
      toast.error("Enter at least one transcript (rep or customer)");
      return;
    }
    setSimulating(true);
    setSimulateResult(null);
    try {
      const res = await api.simulateComplianceTranscript(repTranscript, customerTranscript);
      setSimulateResult(res);
      toast.success("Simulation complete");
    } catch {
      toast.error("Simulation failed");
    } finally {
      setSimulating(false);
    }
  };

  const loadRules = () => {
    api
      .getComplianceRules({
        category: categoryFilter || undefined,
        severity: severityFilter || undefined,
        search: search.trim() || undefined,
      })
      .then((res) => {
        setRules(res.rules);
        setCountsByCategory(
          Object.fromEntries(res.countsByCategory.map((c) => [c.category, c._count.id]))
        );
      })
      .catch(() => toast.error("Failed to load rules"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (platformRole !== "admin" && platformRole !== "super_admin") return;
    setLoading(true);
    loadRules();
  }, [platformRole, categoryFilter, severityFilter]);

  useEffect(() => {
    const cat = searchParams.get("category");
    if (cat) setCategoryFilter(cat);
    const editId = searchParams.get("edit");
    if (editId && rules.length) {
      const r = rules.find((x) => x.id === editId);
      if (r) setEditing(r);
    }
  }, [searchParams, rules]);

  const filteredRules = search.trim()
    ? rules.filter(
        (r) =>
          r.name.toLowerCase().includes(search.toLowerCase()) ||
          (r.description ?? "").toLowerCase().includes(search.toLowerCase())
      )
    : rules;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.detectionPattern.trim()) {
      toast.error("Name and Detection Pattern are required");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api.updateComplianceRule(editing.id, form);
        toast.success("Rule updated");
      } else {
        await api.createComplianceRule(form);
        toast.success("Rule created");
      }
      setShowForm(false);
      setEditing(null);
      resetForm();
      loadRules();
    } catch {
      toast.error("Failed to save rule");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = (rule: ComplianceRule) => {
    setDeleteConfirm(rule);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteConfirm) return;
    const id = deleteConfirm.id;
    setDeleteConfirm(null);
    try {
      await api.deleteComplianceRule(id);
      toast.success("Rule deleted");
      loadRules();
      if (editing?.id === id) setEditing(null);
    } catch {
      toast.error("Failed to delete rule");
    }
  };

  const resetForm = () => {
    setForm({
      name: "",
      description: "",
      category: "Disclosure",
      ruleType: "",
      jurisdiction: "",
      severity: "Medium",
      detectionPattern: "",
      remediationSteps: "",
      active: true,
    });
    setKeywordPhrases("");
  };

  const openEdit = (r: ComplianceRule) => {
    setEditing(r);
    setForm({
      name: r.name,
      description: r.description ?? "",
      category: r.category,
      ruleType: r.ruleType ?? "",
      jurisdiction: r.jurisdiction ?? "",
      severity: r.severity,
      detectionPattern: r.detectionPattern,
      remediationSteps: r.remediationSteps ?? "",
      active: r.active,
    });
    setShowForm(true);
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
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Compliance Rules
        </h1>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => setShowSimulate(!showSimulate)}
            leftIcon={showSimulate ? <X className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          >
            {showSimulate ? "Hide" : "Simulate transcript"}
          </Button>
          <Button
            onClick={() => {
              setEditing(null);
              resetForm();
              setShowForm(!showForm);
            }}
            leftIcon={showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            className="bg-emerald-600 text-white hover:bg-emerald-700"
          >
            {showForm ? "Cancel" : "Add Rule"}
          </Button>
        </div>
      </div>

      {showSimulate && (
        <div className="mt-6 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
          <h2 className="mb-4 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Simulate transcript & detect violations
          </h2>
          <p className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">
            Paste or type sample rep and customer speech to test your rules. Prohibited Language rules flag violations when matched.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
                <User className="h-4 w-4" />
                Rep transcript
              </label>
              <textarea
                value={repTranscript}
                onChange={(e) => setRepTranscript(e.target.value)}
                placeholder="Hi, this is John from Acme. Is now a good time to talk? I'm calling about our solution..."
                className="mt-1 min-h-[120px] w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
                rows={5}
              />
            </div>
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
                <UserCircle className="h-4 w-4" />
                Customer transcript
              </label>
              <textarea
                value={customerTranscript}
                onChange={(e) => setCustomerTranscript(e.target.value)}
                placeholder="Who is this? Sure, I have a minute. What's this about?..."
                className="mt-1 min-h-[120px] w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
                rows={5}
              />
            </div>
          </div>
          <div className="mt-4">
            <Button
              onClick={handleSimulate}
              disabled={simulating}
              leftIcon={simulating ? undefined : <Play className="h-4 w-4" />}
            >
              {simulating ? "Running…" : "Run simulation"}
            </Button>
          </div>
          {simulateResult && (
            <div className="mt-6 space-y-4">
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Compliance score:</span>
                <span
                  className={`rounded-full px-3 py-1 text-sm font-bold ${
                    simulateResult.score >= 80
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"
                      : simulateResult.score >= 50
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300"
                        : "bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300"
                  }`}
                >
                  {simulateResult.score}%
                </span>
              </div>
              {simulateResult.satisfied.length > 0 && (
                <div>
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                    <Check className="h-4 w-4" />
                    Satisfied rules ({simulateResult.satisfied.length})
                  </h3>
                  <ul className="space-y-1 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-800 dark:bg-emerald-950/20">
                    {simulateResult.satisfied.map((r) => (
                      <li key={r.id} className="flex items-center justify-between text-sm">
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">{r.name}</span>
                        <span className="rounded bg-emerald-200 px-1.5 py-0.5 text-xs dark:bg-emerald-800">{r.category}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {simulateResult.violated.length > 0 && (
                <div>
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-red-700 dark:text-red-400">
                    <AlertTriangle className="h-4 w-4" />
                    Violations ({simulateResult.violated.length})
                  </h3>
                  <ul className="space-y-1 rounded-lg border border-red-200 bg-red-50/50 p-3 dark:border-red-800 dark:bg-red-950/20">
                    {simulateResult.violated.map((r) => (
                      <li key={r.id} className="flex items-center justify-between text-sm">
                        <div>
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">{r.name}</span>
                          <span className="ml-2 text-xs text-zinc-500">matched in: {r.matchedIn}</span>
                        </div>
                        <span
                          className={`rounded px-1.5 py-0.5 text-xs ${SEVERITY_COLORS[r.severity] ?? "bg-gray-100"}`}
                        >
                          {r.severity}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {simulateResult.satisfied.length === 0 && simulateResult.violated.length === 0 && (
                <p className="text-sm text-zinc-500">No rules matched this transcript.</p>
              )}
            </div>
          )}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-6 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-700 dark:bg-zinc-900"
        >
          <h2 className="mb-4 text-lg font-semibold">
            {editing ? "Edit Rule" : "New Rule"}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-zinc-700">Name *</label>
              <input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700">Severity</label>
              <select
                value={form.severity}
                onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900"
              >
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700">Jurisdiction</label>
              <select
                value={form.jurisdiction}
                onChange={(e) => setForm((f) => ({ ...f, jurisdiction: e.target.value || undefined }))}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900"
              >
                <option value="">Any</option>
                {JURISDICTIONS.map((j) => (
                  <option key={j} value={j}>{j}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-zinc-700">Description</label>
              <textarea
                value={form.description ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900"
                rows={2}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-zinc-700">
                Use a preset or generate from keywords
              </label>
              <div className="mt-1 flex flex-wrap gap-2">
                <select
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v) handlePresetSelect(v);
                  }}
                  className="rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900"
                  defaultValue=""
                >
                  <option value="">Select preset…</option>
                  {REGEX_PRESETS.map((p) => (
                    <option key={p.label} value={p.pattern}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-zinc-700">
                Or enter keywords / phrases (one per line or comma-separated)
              </label>
              <p className="mt-0.5 text-xs text-zinc-500">
                Examples: recorded, calling about, good time to talk
              </p>
              <div className="mt-1 flex gap-2">
                <textarea
                  value={keywordPhrases}
                  onChange={(e) => setKeywordPhrases(e.target.value)}
                  placeholder={"recorded\ncalling about\ngood time to talk"}
                  className="min-h-[72px] flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900"
                  rows={3}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleGenerateRegex}
                  leftIcon={<Wand2 className="h-4 w-4" />}
                  className="shrink-0 self-end"
                  title="Convert phrases to regex"
                >
                  Generate regex
                </Button>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-zinc-700">
                Detection Pattern (regex) *
              </label>
              <input
                value={form.detectionPattern}
                onChange={(e) => setForm((f) => ({ ...f, detectionPattern: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm text-zinc-900"
                placeholder="Generated or paste your own regex"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-zinc-700">
                Remediation Steps
              </label>
              <textarea
                value={form.remediationSteps ?? ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, remediationSteps: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900"
                rows={2}
              />
            </div>
            <div className="flex items-center gap-2 sm:col-span-2">
              <input
                type="checkbox"
                id="active"
                checked={form.active ?? true}
                onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                className="rounded border-zinc-300"
              />
              <label htmlFor="active" className="text-sm text-zinc-700">
                Active
              </label>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : editing ? "Update" : "Create"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowForm(false);
                setEditing(null);
                resetForm();
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search rules..."
            className="w-full rounded-lg border border-zinc-300 py-2 pl-9 pr-3 text-zinc-900"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900"
        >
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900"
        >
          <option value="">All severities</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <div className="mt-6 rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
        {loading ? (
          <div className="py-12 text-center text-zinc-500">Loading…</div>
        ) : filteredRules.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12">
            <ShieldCheck className="h-12 w-12 text-zinc-300" />
            <p className="text-sm text-zinc-500">No rules match</p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-700">
            {filteredRules.map((rule) => (
              <div
                key={rule.id}
                className="flex items-center justify-between px-5 py-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        SEVERITY_COLORS[rule.severity] ?? "bg-gray-100"
                      }`}
                    >
                      {rule.severity}
                    </span>
                    <span className="text-sm text-zinc-500">{rule.category}</span>
                  </div>
                  <p className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">
                    {rule.name}
                  </p>
                  {rule.description && (
                    <p className="mt-0.5 text-sm text-zinc-500">{rule.description}</p>
                  )}
                  {rule._count && rule._count.violations > 0 && (
                    <p className="mt-1 text-xs text-amber-600">
                      {rule._count.violations} violation(s)
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => openEdit(rule)}
                    className="rounded p-2 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteClick(rule)}
                    className="rounded p-2 text-zinc-500 hover:bg-red-100 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {deleteConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-rule-title"
        >
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setDeleteConfirm(null)}
            aria-hidden="true"
          />
          <div className="relative w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
            <div className="flex flex-col items-center text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
                <Trash2 className="h-8 w-8 text-red-600 dark:text-red-400" />
              </div>
              <h3 id="delete-rule-title" className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">
                Delete this rule?
              </h3>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                <strong className="text-zinc-900 dark:text-zinc-100">{deleteConfirm.name}</strong>
                {" "}will be permanently removed. This action cannot be undone.
              </p>
            </div>
            <div className="mt-6 flex gap-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setDeleteConfirm(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="flex-1 bg-red-600 text-white hover:bg-red-700"
                onClick={handleDeleteConfirm}
              >
                Yes, delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
