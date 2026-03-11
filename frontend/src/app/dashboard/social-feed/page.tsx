"use client";

import { useState } from "react";
import {
  Send,
  ImageIcon,
  Trophy,
  HelpCircle,
  Megaphone,
  TrendingUp,
  Heart,
  MessageCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

const postTypes = [
  { id: "update", label: "Update", icon: TrendingUp },
  { id: "achievement", label: "Achievement", icon: Trophy },
  { id: "question", label: "Question", icon: HelpCircle },
  { id: "announcement", label: "Announcement", icon: Megaphone },
];

const examplePost = {
  author: "Harry Hogarth",
  initial: "H",
  time: "Jan 20, 2026 • 4:07 PM",
  content: "I've just sold 10k!!",
  likes: 1,
  comments: 0,
  type: "Update",
};

export default function SocialFeedPage() {
  const [content, setContent] = useState("");
  const [activeType, setActiveType] = useState("achievement");

  return (
    <div className="min-h-full bg-canvas p-6">
      <div className="mx-auto max-w-[1400px]">
        <h1 className="text-page-title">Social Feed</h1>
        <p className="mt-2 text-sm text-text-muted">Placeholder — content coming soon.</p>
      </div>
    </div>
  );
}
