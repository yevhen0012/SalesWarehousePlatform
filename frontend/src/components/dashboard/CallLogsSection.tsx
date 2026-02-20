"use client";

import React, { useEffect, useState } from "react";
import { Phone, Loader2, ChevronDown, ChevronRight } from "lucide-react";
import { api, type CallWithTranscripts } from "@/lib/api";
import { useUser } from "@/contexts/UserContext";
import { hasPlatformRole } from "@/lib/roles";

const cardBase = "rounded-xl border border-gray-200 bg-white shadow-sm";

export function CallLogsSection() {
  const [callLogs, setCallLogs] = useState<CallWithTranscripts[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedCallId, setExpandedCallId] = useState<string | null>(null);
  const { platformRole } = useUser();

  useEffect(() => {
    setLoading(true);
    api
      .getCalls(50)
      .then(setCallLogs)
      .catch(() => setCallLogs([]))
      .finally(() => setLoading(false));
  }, []);

  const showRepColumn = hasPlatformRole(platformRole ?? null, "admin");
  const colCount = showRepColumn ? 5 : 4;

  return (
    <section className={cardBase}>
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <Phone className="h-5 w-5" />
          </span>
          <h2 className="text-base font-semibold text-gray-900">Call logs</h2>
        </div>
        <span className="text-sm text-gray-500">
          {showRepColumn ? "Your org's calls" : "Your calls"}
        </span>
      </div>
      <div className="overflow-x-auto">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-gray-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading…
          </div>
        ) : callLogs.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">No call logs yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="w-8 px-4 py-2.5 font-medium text-gray-600" />
                <th className="px-4 py-2.5 font-medium text-gray-600">Started</th>
                <th className="px-4 py-2.5 font-medium text-gray-600">Duration</th>
                <th className="px-4 py-2.5 font-medium text-gray-600">Status</th>
                {showRepColumn && (
                  <th className="px-4 py-2.5 font-medium text-gray-600">Rep</th>
                )}
              </tr>
            </thead>
            <tbody>
              {callLogs.map((call) => {
                const started = call.startedAt
                  ? new Date(call.startedAt).toLocaleString(undefined, {
                      dateStyle: "short",
                      timeStyle: "short",
                    })
                  : "—";
                const duration =
                  call.duration != null
                    ? `${Math.floor(call.duration / 60)}m ${call.duration % 60}s`
                    : "—";
                const isExpanded = expandedCallId === call.id;
                return (
                  <React.Fragment key={call.id}>
                    <tr className="border-b border-gray-100 hover:bg-gray-50/80">
                      <td className="px-4 py-2">
                        {call.transcripts?.length ? (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCallId(isExpanded ? null : call.id)
                            }
                            className="text-gray-500 hover:text-gray-700"
                            aria-label={isExpanded ? "Collapse" : "Expand transcript"}
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>
                        ) : null}
                      </td>
                      <td className="px-4 py-2.5 text-gray-900">{started}</td>
                      <td className="px-4 py-2.5 text-gray-600">{duration}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                            call.status === "completed"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {call.status}
                        </span>
                      </td>
                      {showRepColumn && (
                        <td className="px-4 py-2.5 text-gray-600">
                          {call.user
                            ? call.user.fullName || call.user.email || call.user.id
                            : call.userId}
                        </td>
                      )}
                    </tr>
                    {isExpanded && (call.transcripts?.length ?? 0) > 0 && (
                      <tr className="border-b border-gray-200 bg-gray-50/80">
                        <td colSpan={colCount} className="px-4 py-3">
                          <p className="mb-2 text-xs font-medium text-gray-500">
                            Transcript
                          </p>
                          <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
                            {(call.transcripts ?? []).map((t) => (
                              <li
                                key={t.id}
                                className={
                                  t.speaker === "rep"
                                    ? "text-emerald-700"
                                    : "text-gray-600"
                                }
                              >
                                <span className="font-medium">{t.speaker}:</span>{" "}
                                {t.text}
                              </li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
