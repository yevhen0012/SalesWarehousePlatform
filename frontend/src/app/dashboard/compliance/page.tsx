"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Plus,
  ChevronRight,
  AlertTriangle,
  FileText,
} from "lucide-react";
import { api, type ComplianceRule } from "@/lib/api";
import { useUser } from "@/contexts/UserContext";
import { Button } from "@/components/ui/Button";

const SEVERITY_COLORS: Record<string, string> = {
  Critical: "bg-accent-red/10 text-accent-red",
  High: "bg-accent-amber/10 text-accent-amber",
  Medium: "bg-accent-amber/10 text-accent-amber",
  Low: "bg-subtle text-text-muted",
};

export default function ComplianceOverviewPage() {
  const { platformRole } = useUser();
  const [rules, setRules] = useState<ComplianceRule[]>([]);
  const [countsByCategory, setCountsByCategory] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (platformRole !== "admin" && platformRole !== "super_admin") return;
    api
      .getComplianceRules()
      .then((res) => {
        setRules(res.rules);
        setCountsByCategory(
          Object.fromEntries(res.countsByCategory.map((c) => [c.category, c._count.id]))
        );
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [platformRole]);

  if (platformRole !== "admin" && platformRole !== "super_admin") {
    return (
      <div className="p-6">
        <p className="text-text-muted">Access denied. Admin or Super Admin required.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[200px] items-center justify-center p-8">
        <p className="text-text-muted">Loading…</p>
      </div>
    );
  }

  const categories = [
    "Disclosure",
    "Prohibited Language",
    "Timing",
    "Consent",
    "Data Handling",
    "Licensing",
  ];

  return (
    <div className="min-h-full bg-canvas p-6">
      <div className="mx-auto max-w-[1400px]">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-page-title">Compliance Overview</h1>
            <p className="mt-1 text-sm text-text-muted">
              Manage rules, track violations, and ensure regulatory compliance.
            </p>
          </div>
          <Link href="/dashboard/compliance/rules">
            <Button leftIcon={<Plus className="h-4 w-4" />}>
              Add Rule
            </Button>
          </Link>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <Link
              key={cat}
              href={`/dashboard/compliance/rules?category=${encodeURIComponent(cat)}`}
              className="rounded-lg border border-border-default bg-surface p-4 transition-colors duration-150 hover:border-border-strong hover:bg-subtle"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-md bg-elevated text-text-muted">
                    <FileText className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-text-primary">{cat}</p>
                    <p className="font-mono text-2xl font-medium text-text-primary">
                      {countsByCategory[cat] ?? 0}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-text-disabled" />
              </div>
            </Link>
          ))}
        </div>

        <section className="mt-8 rounded-lg border border-border-default bg-surface">
          <div className="flex items-center justify-between border-b border-border-default px-5 py-3">
            <h2 className="text-section-header">All Rules</h2>
            <Link href="/dashboard/compliance/rules">
              <Button variant="outline" size="sm">Manage rules</Button>
            </Link>
          </div>
          <div className="divide-y divide-border-default">
            {rules.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12">
                <ShieldCheck className="h-12 w-12 text-text-disabled" />
                <p className="text-sm text-text-muted">No compliance rules yet</p>
                <Link href="/dashboard/compliance/rules">
                  <Button size="sm">Create your first rule</Button>
                </Link>
              </div>
            ) : (
              rules.slice(0, 10).map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center justify-between px-5 py-3 transition-colors duration-100 hover:bg-subtle"
                >
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex h-5 items-center rounded px-2 text-[11px] font-medium ${
                      SEVERITY_COLORS[rule.severity] ?? "bg-subtle text-text-muted"
                    }`}>
                      {rule.severity}
                    </span>
                    <div>
                      <p className="text-[13px] font-medium text-text-primary">{rule.name}</p>
                      <p className="text-[11px] text-text-muted">{rule.category}</p>
                    </div>
                  </div>
                  <Link href={`/dashboard/compliance/rules?edit=${rule.id}`}>
                    <ChevronRight className="h-4 w-4 text-text-disabled" />
                  </Link>
                </div>
              ))
            )}
          </div>
        </section>

        <div className="mt-6">
          <Link
            href="/dashboard/compliance/violations"
            className="flex items-center gap-2 rounded-lg border border-accent-amber/20 bg-accent-amber/5 p-4 text-accent-amber transition-colors duration-150 hover:bg-accent-amber/10"
          >
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span className="text-sm font-medium">View violations & verification</span>
            <ChevronRight className="h-5 w-5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
