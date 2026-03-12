"use client";

import { useState } from "react";
import {
  Phone,
  Activity,
  Settings,
  BarChart3,
  Plus,
  PhoneIncoming,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

type InboundTab = "live" | "phone" | "analytics";
type ModalTab = "basic" | "numbers" | "ivr" | "settings";

export default function InboundCenterPage() {
  const [tab, setTab] = useState<InboundTab>("live");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<ModalTab>("basic");
  const [integrationName, setIntegrationName] = useState("");
  const [provider, setProvider] = useState("Twilio");
  const [integrationType, setIntegrationType] = useState("API Integration");
  const [ivrEnabled, setIvrEnabled] = useState(false);
  const [callRecording, setCallRecording] = useState(true);
  const [callWhisper, setCallWhisper] = useState(false);
  const [voicemail, setVoicemail] = useState(true);
  const [afterHoursMessage, setAfterHoursMessage] = useState(
    "We are currently closed. Please call back during business hours or leave a voicemail."
  );

  return (
    <div className="min-h-full bg-canvas p-6">
      <div className="mx-auto max-w-[1400px]">
      <div className="mb-6">
        <h1 className="flex items-center gap-2 text-page-title">
          <Phone className="h-7 w-7 text-text-muted" />
          Inbound Call Center
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          Manage inbound calls, phone integrations, and live queue monitoring
        </p>
      </div>

      <div className="mb-6 flex gap-0 border-b border-border-default">
        <button
          type="button"
          onClick={() => setTab("live")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === "live"
              ? "border-accent-blue text-text-primary"
              : "border-transparent text-text-muted hover:text-text-secondary"
          }`}
        >
          <Activity className="h-4 w-4" />
          Live Queue
        </button>
        <button
          type="button"
          onClick={() => setTab("phone")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === "phone"
              ? "border-accent-blue text-text-primary"
              : "border-transparent text-text-muted hover:text-text-secondary"
          }`}
        >
          <Settings className="h-4 w-4" />
          Phone Integration
        </button>
        <button
          type="button"
          onClick={() => setTab("analytics")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === "analytics"
              ? "border-accent-blue text-text-primary"
              : "border-transparent text-text-muted hover:text-text-secondary"
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          Analytics
        </button>
      </div>

      {tab === "live" && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-border-default bg-surface py-16">
          <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-full border-2 border-dashed border-border-default">
            <PhoneIncoming className="h-12 w-12 text-text-disabled" />
          </div>
          <h2 className="text-lg font-semibold text-text-primary">
            No Inbound Campaigns
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Create an inbound campaign to start receiving calls
          </p>
        </div>
      )}

      {tab === "phone" && (
        <div className="rounded-lg border border-border-default bg-surface">
          <div className="flex flex-col gap-4 border-b border-border-default px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-text-primary">
                <Phone className="h-5 w-5 text-text-muted" />
                Phone System Integration
              </h2>
              <p className="mt-0.5 text-sm text-text-muted">
                Connect your inbound phone system for seamless call management
              </p>
            </div>
            <Button
              className="shrink-0 bg-accent-blue text-white hover:bg-accent-blue-light focus-visible:ring-accent-blue"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setModalOpen(true)}
            >
              Add Integration
            </Button>
          </div>
          <div className="flex flex-col items-center justify-center py-16">
            <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-full border-2 border-dashed border-border-default">
              <Phone className="h-12 w-12 text-text-disabled" />
            </div>
            <h3 className="text-lg font-semibold text-text-primary">
              No Phone Integration
            </h3>
            <p className="mt-1 text-sm text-text-muted">
              Connect your phone system to start managing inbound calls
            </p>
            <Button
              className="mt-6 bg-elevated text-text-primary hover:bg-subtle"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setModalOpen(true)}
            >
              Setup Integration
            </Button>
          </div>
        </div>
      )}

      {tab === "analytics" && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-border-default bg-surface py-16">
          <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-lg bg-subtle">
            <BarChart3 className="h-12 w-12 text-text-muted" />
          </div>
          <h2 className="text-lg font-semibold text-text-primary">
            Inbound Analytics
          </h2>
          <p className="mt-2 max-w-sm text-center text-sm text-text-muted">
            Coming soon: Call volume, wait times, abandonment rates, and more
          </p>
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-lg bg-surface"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border-default px-5 py-4">
              <div>
                <h3 className="text-lg font-semibold text-text-primary">
                  Configure Phone Integration
                </h3>
                <p className="mt-0.5 text-sm text-text-muted">
                  Connect your phone system to enable inbound call management
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1.5 text-text-muted hover:bg-subtle hover:text-text-secondary"
                aria-label="Close"
              >
                <span className="text-xl leading-none">×</span>
              </button>
            </div>
            <div className="flex gap-0 border-b border-border-default">
              {(["basic", "numbers", "ivr", "settings"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setModalTab(t)}
                  className={`px-4 py-2.5 text-sm font-medium ${
                    modalTab === t
                      ? "border-b-2 border-accent-blue text-text-primary"
                      : "text-text-muted hover:text-text-secondary"
                  }`}
                >
                  {t === "basic" && "Basic Setup"}
                  {t === "numbers" && "Phone Numbers"}
                  {t === "ivr" && "IVR Menu"}
                  {t === "settings" && "Settings"}
                </button>
              ))}
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-5">
              {modalTab === "basic" && (
                <div className="space-y-4">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-text-secondary">
                      Integration Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Main Sales Line"
                      value={integrationName}
                      onChange={(e) => setIntegrationName(e.target.value)}
                      className="w-full rounded-lg border border-border-default bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-disabled focus:border-border-focus focus:outline-none focus:ring-1 focus:ring-border-focus"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-text-secondary">
                      Provider
                    </label>
                    <select
                      value={provider}
                      onChange={(e) => setProvider(e.target.value)}
                      className="w-full rounded-lg border border-border-default bg-surface px-3 py-2 text-sm text-text-primary focus:border-border-focus focus:outline-none focus:ring-1 focus:ring-border-focus"
                    >
                      <option>Twilio</option>
                      <option>Vonage</option>
                      <option>RingCentral</option>
                      <option>Aircall</option>
                      <option>Custom SIP</option>
                      <option>Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-text-secondary">
                      Integration Type
                    </label>
                    <select
                      value={integrationType}
                      onChange={(e) => setIntegrationType(e.target.value)}
                      className="w-full rounded-lg border border-border-default bg-surface px-3 py-2 text-sm text-text-primary focus:border-border-focus focus:outline-none focus:ring-1 focus:ring-border-focus"
                    >
                      <option>API Integration</option>
                      <option>SIP Trunk</option>
                      <option>Webhook</option>
                      <option>Other</option>
                    </select>
                  </div>
                </div>
              )}
              {modalTab === "numbers" && (
                <div className="space-y-4">
                  <h4 className="text-sm font-medium text-text-primary">
                    Phone Numbers
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="tel"
                      placeholder="Phone number"
                      className="rounded-lg border border-border-default bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-disabled focus:border-border-focus focus:outline-none focus:ring-1 focus:ring-border-focus"
                    />
                    <input
                      type="text"
                      placeholder="Label (e.g., Sales)"
                      className="rounded-lg border border-border-default bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-disabled focus:border-border-focus focus:outline-none focus:ring-1 focus:ring-border-focus"
                    />
                  </div>
                  <Button variant="outline" size="sm" leftIcon={<Plus className="h-4 w-4" />}>
                    Add Number
                  </Button>
                </div>
              )}
              {modalTab === "ivr" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-lg border border-border-default bg-subtle p-4">
                    <div>
                      <p className="font-medium text-text-primary">
                        Enable IVR Menu
                      </p>
                      <p className="text-sm text-text-muted">
                        Let callers choose options before connecting
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={ivrEnabled}
                      onClick={() => setIvrEnabled(!ivrEnabled)}
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                        ivrEnabled ? "bg-accent-blue" : "bg-muted-bg"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 translate-y-0.5 rounded-full bg-text-primary transition-transform ${
                          ivrEnabled ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}
              {modalTab === "settings" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-lg border border-border-default p-4">
                    <div>
                      <p className="font-medium text-text-primary">
                        Call Recording
                      </p>
                      <p className="text-sm text-text-muted">
                        Record all inbound calls
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={callRecording}
                      onClick={() => setCallRecording(!callRecording)}
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                        callRecording ? "bg-accent-blue" : "bg-muted-bg"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 translate-y-0.5 rounded-full bg-text-primary transition-transform ${
                          callRecording ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-border-default p-4">
                    <div>
                      <p className="font-medium text-text-primary">
                        Call Whisper
                      </p>
                      <p className="text-sm text-text-muted">
                        Play message to rep before connecting
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={callWhisper}
                      onClick={() => setCallWhisper(!callWhisper)}
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                        callWhisper ? "bg-accent-blue" : "bg-muted-bg"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 translate-y-0.5 rounded-full bg-text-primary transition-transform ${
                          callWhisper ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-border-default p-4">
                    <div>
                      <p className="font-medium text-text-primary">
                        Voicemail
                      </p>
                      <p className="text-sm text-text-muted">
                        Enable voicemail for missed calls
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={voicemail}
                      onClick={() => setVoicemail(!voicemail)}
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                        voicemail ? "bg-accent-blue" : "bg-muted-bg"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 translate-y-0.5 rounded-full bg-text-primary transition-transform ${
                          voicemail ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-text-secondary">
                      After Hours Message
                    </label>
                    <textarea
                      value={afterHoursMessage}
                      onChange={(e) => setAfterHoursMessage(e.target.value)}
                      rows={3}
                      className="w-full rounded-lg border border-border-default bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-disabled focus:border-border-focus focus:outline-none focus:ring-1 focus:ring-border-focus"
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-border-default px-5 py-4">
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button
                className="bg-elevated text-text-primary hover:bg-subtle"
                disabled={!integrationName.trim()}
              >
                Create Integration
              </Button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
