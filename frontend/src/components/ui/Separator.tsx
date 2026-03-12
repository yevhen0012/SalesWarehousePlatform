"use client";

import { cn } from "@/lib/utils";

type SeparatorProps = {
  text?: string;
  className?: string;
};

export function Separator({ text = "OR", className = "" }: SeparatorProps) {
  return (
    <div
      className={cn("flex items-center gap-3", className)}
      aria-hidden="true"
    >
      <span className="h-px flex-1 bg-border-default" />
      <span className="text-xs text-text-muted">{text}</span>
      <span className="h-px flex-1 bg-border-default" />
    </div>
  );
}
