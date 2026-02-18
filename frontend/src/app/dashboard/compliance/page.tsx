"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Plus,
  ChevronRight,
  AlertTriangle,
  FileText,
  Search,
} from "lucide-react";
import { api, type ComplianceRule } from "@/lib/api";
import { useUser } from "@/contexts/UserContext";
import { Button } from "@/components/ui/Button";

const SEVERITY_COLORS: Record<string, string> = {
  Critical: "bg-red-100 text-red-800",
  High: "bg-amber-100 text-amber-800",
  Medium: "bg-yellow-100 text-yellow-800",
  Low: "bg-gray-100 text-gray-700",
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
      <div className="p-4 sm:p-6 lg:p-8">
        <p className="text-zinc-600">Access denied. Admin or Super Admin required.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[200px] items-center justify-center p-8">
        <p className="text-zinc-500">Loading…</p>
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
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Compliance Overview
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Manage rules, track violations, and ensure regulatory compliance.
          </p>
        </div>
        <Link href="/dashboard/compliance/rules">
          <Button
            className="bg-emerald-600 text-white hover:bg-emerald-700"
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Add Rule
          </Button>
        </Link>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((cat) => (
          <Link
            key={cat}
            href={`/dashboard/compliance/rules?category=${encodeURIComponent(cat)}`}
            className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm transition hover:border-zinc-300 hover:shadow dark:border-zinc-700 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                  <FileText className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-medium text-zinc-900 dark:text-zinc-100">{cat}</p>
                  <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                    {countsByCategory[cat] ?? 0}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-zinc-400" />
            </div>
          </Link>
        ))}
      </div>

      <section className="mt-8 rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-700">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            All Rules
          </h2>
          <Link href="/dashboard/compliance/rules">
            <Button variant="outline" size="sm">
              Manage rules
            </Button>
          </Link>
        </div>
        <div className="divide-y divide-zinc-200 dark:divide-zinc-700">
          {rules.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12">
              <ShieldCheck className="h-12 w-12 text-zinc-300 dark:text-zinc-600" />
              <p className="text-sm text-zinc-500">No compliance rules yet</p>
              <Link href="/dashboard/compliance/rules">
                <Button size="sm">Create your first rule</Button>
              </Link>
            </div>
          ) : (
            rules.slice(0, 10).map((rule) => (
              <div
                key={rule.id}
                className="flex items-center justify-between px-5 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      SEVERITY_COLORS[rule.severity] ?? "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {rule.severity}
                  </span>
                  <div>
                    <p className="font-medium text-zinc-900 dark:text-zinc-100">{rule.name}</p>
                    <p className="text-xs text-zinc-500">{rule.category}</p>
                  </div>
                </div>
                <Link href={`/dashboard/compliance/rules?edit=${rule.id}`}>
                  <ChevronRight className="h-5 w-5 text-zinc-400" />
                </Link>
              </div>
            ))
          )}
        </div>
      </section>

      <div className="mt-6">
        <Link
          href="/dashboard/compliance/violations"
          className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span className="font-medium">View violations & verification</span>
          <ChevronRight className="h-5 w-5" />
        </Link>
      </div>
    </div>
  );
}
