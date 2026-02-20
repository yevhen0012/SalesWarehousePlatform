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
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          <Phone className="h-7 w-7 text-zinc-600 dark:text-zinc-400" />
          Inbound Call Center
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Manage inbound calls, phone integrations, and live queue monitoring
        </p>
      </div>

      <div className="mb-6 flex gap-0 border-b border-zinc-200 dark:border-zinc-700">
        <button
          type="button"
          onClick={() => setTab("live")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === "live"
              ? "border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
              : "border-transparent text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-300"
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
              ? "border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
              : "border-transparent text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-300"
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
              ? "border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
              : "border-transparent text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-300"
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          Analytics
        </button>
      </div>

      {tab === "live" && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white py-16 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-full border-2 border-dashed border-zinc-200 dark:border-zinc-700">
            <PhoneIncoming className="h-12 w-12 text-zinc-300 dark:text-zinc-600" />
          </div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            No Inbound Campaigns
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Create an inbound campaign to start receiving calls
          </p>
          {/* <Button
            className="mt-6 bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            onClick={() => {}}
          >
            Create Campaign
          </Button> */}
        </div>
      )}

      {tab === "phone" && (
        <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-col gap-4 border-b border-zinc-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-700">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-zinc-50">
                <Phone className="h-5 w-5 text-zinc-500 dark:text-zinc-400" />
                Phone System Integration
              </h2>
              <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
                Connect your inbound phone system for seamless call management
              </p>
            </div>
            <Button
              className="shrink-0 bg-blue-600 text-white hover:bg-blue-700 focus-visible:ring-blue-500"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setModalOpen(true)}
            >
              Add Integration
            </Button>
          </div>
          <div className="flex flex-col items-center justify-center py-16">
            <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-full border-2 border-dashed border-zinc-200 dark:border-zinc-700">
              <Phone className="h-12 w-12 text-zinc-300 dark:text-zinc-600" />
            </div>
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
              No Phone Integration
            </h3>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Connect your phone system to start managing inbound calls
            </p>
            <Button
              className="mt-6 bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setModalOpen(true)}
            >
              Setup Integration
            </Button>
          </div>
        </div>
      )}

      {tab === "analytics" && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white py-16 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-lg bg-zinc-100 dark:bg-zinc-800">
            <BarChart3 className="h-12 w-12 text-zinc-400 dark:text-zinc-500" />
          </div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            Inbound Analytics
          </h2>
          <p className="mt-2 max-w-sm text-center text-sm text-zinc-500 dark:text-zinc-400">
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
            className="w-full max-w-lg rounded-xl bg-white shadow-xl dark:bg-zinc-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-700">
              <div>
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                  Configure Phone Integration
                </h3>
                <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
                  Connect your phone system to enable inbound call management
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-300"
                aria-label="Close"
              >
                <span className="text-xl leading-none">×</span>
              </button>
            </div>
            <div className="flex gap-0 border-b border-zinc-200 dark:border-zinc-700">
              {(["basic", "numbers", "ivr", "settings"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setModalTab(t)}
                  className={`px-4 py-2.5 text-sm font-medium ${
                    modalTab === t
                      ? "border-b-2 border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
                      : "text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-300"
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
                    <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Integration Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Main Sales Line"
                      value={integrationName}
                      onChange={(e) => setIntegrationName(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Provider
                    </label>
                    <select
                      value={provider}
                      onChange={(e) => setProvider(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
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
                    <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Integration Type
                    </label>
                    <select
                      value={integrationType}
                      onChange={(e) => setIntegrationType(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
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
                  <h4 className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
                    Phone Numbers
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="tel"
                      placeholder="Phone number"
                      className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                    />
                    <input
                      type="text"
                      placeholder="Label (e.g., Sales)"
                      className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                    />
                  </div>
                  <Button variant="outline" size="sm" leftIcon={<Plus className="h-4 w-4" />}>
                    Add Number
                  </Button>
                </div>
              )}
              {modalTab === "ivr" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800/50">
                    <div>
                      <p className="font-medium text-zinc-900 dark:text-zinc-50">
                        Enable IVR Menu
                      </p>
                      <p className="text-sm text-zinc-500 dark:text-zinc-400">
                        Let callers choose options before connecting
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={ivrEnabled}
                      onClick={() => setIvrEnabled(!ivrEnabled)}
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                        ivrEnabled ? "bg-blue-600" : "bg-zinc-200 dark:bg-zinc-600"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${
                          ivrEnabled ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}
              {modalTab === "settings" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-lg border border-zinc-200 p-4 dark:border-zinc-700">
                    <div>
                      <p className="font-medium text-zinc-900 dark:text-zinc-50">
                        Call Recording
                      </p>
                      <p className="text-sm text-zinc-500 dark:text-zinc-400">
                        Record all inbound calls
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={callRecording}
                      onClick={() => setCallRecording(!callRecording)}
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                        callRecording ? "bg-blue-600" : "bg-zinc-200 dark:bg-zinc-600"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${
                          callRecording ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-zinc-200 p-4 dark:border-zinc-700">
                    <div>
                      <p className="font-medium text-zinc-900 dark:text-zinc-50">
                        Call Whisper
                      </p>
                      <p className="text-sm text-zinc-500 dark:text-zinc-400">
                        Play message to rep before connecting
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={callWhisper}
                      onClick={() => setCallWhisper(!callWhisper)}
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                        callWhisper ? "bg-blue-600" : "bg-zinc-200 dark:bg-zinc-600"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${
                          callWhisper ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-zinc-200 p-4 dark:border-zinc-700">
                    <div>
                      <p className="font-medium text-zinc-900 dark:text-zinc-50">
                        Voicemail
                      </p>
                      <p className="text-sm text-zinc-500 dark:text-zinc-400">
                        Enable voicemail for missed calls
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={voicemail}
                      onClick={() => setVoicemail(!voicemail)}
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                        voicemail ? "bg-blue-600" : "bg-zinc-200 dark:bg-zinc-600"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${
                          voicemail ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      After Hours Message
                    </label>
                    <textarea
                      value={afterHoursMessage}
                      onChange={(e) => setAfterHoursMessage(e.target.value)}
                      rows={3}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-zinc-200 px-5 py-4 dark:border-zinc-700">
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button
                className="bg-zinc-800 text-white hover:bg-zinc-700 dark:bg-zinc-200 dark:text-zinc-900 dark:hover:bg-zinc-300"
                disabled={!integrationName.trim()}
              >
                Create Integration
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
