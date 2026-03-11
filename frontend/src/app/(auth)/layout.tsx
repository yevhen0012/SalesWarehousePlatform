import { type ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen min-h-[100dvh] items-center justify-center bg-canvas p-4 py-8 sm:p-6">
      {children}
    </div>
  );
}
