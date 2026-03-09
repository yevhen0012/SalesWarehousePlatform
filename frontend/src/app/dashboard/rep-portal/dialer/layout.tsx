"use client";

import { usePathname } from "next/navigation";
import { DemoDialerContent } from "./DemoDialerContent";

/**
 * Single dialer layout so DemoDialerContent (and the RC widget iframe) stays mounted
 * across /dialer, /dialer/call, /dialer/ended. Prevents call drop on route change.
 */
export default function DialerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const callState = pathname.includes("/ended") ? "ended" : pathname.includes("/call") ? "in_progress" : "ready";
  return <DemoDialerContent callState={callState} />;
}
