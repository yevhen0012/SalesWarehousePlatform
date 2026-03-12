"use client";

import { CallCenterOutboundView } from "@/components/dashboard/CallCenterOutboundView";

export default function OutboundCallsPage() {
  return (
    <div className="min-h-full bg-canvas p-6">
      <div className="mx-auto max-w-[1400px]">
        <CallCenterOutboundView />
      </div>
    </div>
  );
}
