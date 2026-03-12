import { type ReactNode } from "react";
import { Card } from "@/components/ui/shadcn/card";
import { cn } from "@/lib/utils";

export function AuthCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card
      className={cn(
        "w-full max-w-md rounded-lg border border-border-default bg-surface p-6 sm:p-8",
        className
      )}
    >
      {children}
    </Card>
  );
}
