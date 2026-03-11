"use client";

import { type InputHTMLAttributes, forwardRef } from "react";
import { Input as ShadcnInput } from "@/components/ui/shadcn/input";
import { Label } from "@/components/ui/shadcn/label";
import { cn } from "@/lib/utils";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  leftIcon?: React.ReactNode;
  error?: string;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className = "", label, leftIcon, error, id, ...props }, ref) => {
    const inputId = id ?? label?.toLowerCase().replace(/\s/g, "-");
    return (
      <div className="w-full">
        {label && (
          <Label
            htmlFor={inputId}
            className="mb-1.5 block text-xs font-medium text-text-secondary"
          >
            {label}
          </Label>
        )}
        <div className="relative">
          {leftIcon && (
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted">
              {leftIcon}
            </span>
          )}
          <ShadcnInput
            ref={ref}
            id={inputId}
            className={cn(
              "h-9 w-full rounded-md border border-border-default bg-muted-bg px-3 py-2 text-[13px] text-text-primary",
              "placeholder:text-text-muted",
              "focus-visible:border-border-focus focus-visible:outline-none focus-visible:ring-0",
              leftIcon && "pl-10",
              error && "border-accent-red focus-visible:border-accent-red",
              className
            )}
            {...props}
          />
        </div>
        {error && (
          <p className="mt-1 text-xs text-accent-red">{error}</p>
        )}
      </div>
    );
  }
);
Input.displayName = "Input";
export { Input };
