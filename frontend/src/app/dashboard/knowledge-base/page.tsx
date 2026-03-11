"use client";

import { useState } from "react";
import {
  BookOpen,
  FileStack,
  Eye,
  ThumbsUp,
  Search,
  FileText,
  TrendingUp,
  Sparkles,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

const metricCards = [
  { label: "Total Articles", value: "0", icon: BookOpen, iconBg: "bg-accent-blue/10", iconColor: "text-accent-blue" },
  { label: "Categories", value: "0", icon: FileStack, iconBg: "bg-accent-blue/10", iconColor: "text-accent-blue-light" },
  { label: "Total Views", value: "0", icon: Eye, iconBg: "bg-accent-green/10", iconColor: "text-accent-green" },
  { label: "Helpful Votes", value: "0", icon: ThumbsUp, iconBg: "bg-accent-amber/10", iconColor: "text-accent-amber" },
];

const tabs = [
  { id: "browse", label: "Browse" },
  { id: "ai-search", label: "AI Search" },
  { id: "popular", label: "Popular" },
];

const filterChips = [
  { id: "all", label: "All Articles", icon: BookOpen },
  { id: "company", label: "Company Info", icon: FileText },
  { id: "playbook", label: "Sales Playbook", icon: TrendingUp },
  { id: "product", label: "Product Docs", icon: FileText },
  { id: "practices", label: "Best Practices", icon: Sparkles },
];

export default function KnowledgeBasePage() {
  const [activeTab, setActiveTab] = useState("browse");
  const [activeFilter, setActiveFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [aiQuery, setAiQuery] = useState("");

  return (
    <div className="min-h-full bg-canvas p-6">
      <div className="mx-auto max-w-[1400px]">
        <h1 className="text-page-title">Knowledge Base</h1>
        <p className="mt-2 text-sm text-text-muted">Placeholder — content coming soon.</p>
      </div>
    </div>
  );
}
