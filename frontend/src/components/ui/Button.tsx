"use client";

import { type ButtonHTMLAttributes, forwardRef } from "react";
import { Button as ShadcnButton } from "@/components/ui/shadcn/button";
import { cn } from "@/lib/utils";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost";
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
}

const variantMap = {
  primary: "default",
  secondary: "secondary",
  outline: "outline",
  ghost: "ghost",
} as const;

const sizeMap = { sm: "sm" as const, md: "default" as const, lg: "lg" as const };

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className = "",
      variant = "primary",
      size = "md",
      fullWidth,
      leftIcon,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <ShadcnButton
        ref={ref}
        variant={variantMap[variant]}
        size={sizeMap[size]}
        className={cn(fullWidth && "w-full", className)}
        {...props}
      >
        {leftIcon && <span className="shrink-0 [&_svg]:size-4">{leftIcon}</span>}
        {children}
      </ShadcnButton>
    );
  }
);
Button.displayName = "Button";
export { Button };
