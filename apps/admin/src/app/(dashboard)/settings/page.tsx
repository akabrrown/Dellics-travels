"use client";

import { RoleGuard } from "@/components/role-guard";
import { ADMIN_CONFIG } from "@/lib/config";
import { DELLICS_SHARED } from "@dellics/config";
import React, { useState } from "react";
import { AlertTriangle, Lock } from "lucide-react";

export default function GlobalSettings() {
  const [activeTab, setActiveTab] = useState<"general" | "flags" | "fx" | "notifications">("general");

  const flags = {
    esimSelfServe: true,
    hotelPriceFreeze: true,
    applePayEnabled: true,
    instantRefundsAutoApprove: false,
  };

  const fxRates = {
    USD_GHS: 15.65,
    EUR_GHS: 17.10,
    GBP_GHS: 19.95,
  };

  return (
    <RoleGuard permission="settings.manage" moduleName="Operations Settings">
      <div className="space-y-8 max-w-7xl mx-auto pb-12">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0A0060]">
              Platform Configuration &amp; Settings
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Read-only view of company configuration, feature flags, FX defaults, and notification templates.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slate-100 text-slate-700 text-xs font-bold self-start">
            <Lock className="size-3.5" />
            Read-Only Configuration
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Settings Navigation Tabs */}
          <div className="space-y-1.5">
            {[
              { id: "general", label: "General & Company" },
              { id: "flags", label: "Feature Flags" },
              { id: "fx", label: "Hourly FX Overrides" },
              { id: "notifications", label: "Notification Templates" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as any)}
                className={`w-full text-left px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === t.id
                    ? "bg-[#0A0060] text-white shadow-xs"
                    : "text-slate-600 hover:bg-white hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="md:col-span-3 space-y-6">
            {activeTab === "general" && (
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-6">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    General Business Details
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-1">
                    These details are managed in the company config. Contact the developer to change them.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Company Name
                    </label>
                    <input
                      type="text"
                      value={ADMIN_CONFIG.appName}
                      disabled
                      className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Business Registration Number
                    </label>
                    <input
                      type="text"
                      value="BN076061024 (Ghana)"
                      disabled
                      className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Headquarters Physical Address
                    </label>
                    <input
                      type="text"
                      value={DELLICS_SHARED.hq.address}
                      disabled
                      className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Postal Address
                    </label>
                    <input
                      type="text"
                      value={DELLICS_SHARED.hq.postalAddress}
                      disabled
                      className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Accreditation Label
                    </label>
                    <input
                      type="text"
                      value={DELLICS_SHARED.accreditationLabel}
                      disabled
                      className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Primary Phone
                    </label>
                    <input
                      type="text"
                      value={DELLICS_SHARED.phones.primary}
                      disabled
                      className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Visa Compliance Phone
                    </label>
                    <input
                      type="text"
                      value={DELLICS_SHARED.phones.visaCompliance}
                      disabled
                      className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Travels Contact Email
                    </label>
                    <input
                      type="text"
                      value={DELLICS_SHARED.emails.travelsInfo}
                      disabled
                      className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Consult Contact Email
                    </label>
                    <input
                      type="text"
                      value={DELLICS_SHARED.emails.consultInfo}
                      disabled
                      className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold"
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === "flags" && (
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-6">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Customer-Facing Feature Flags (Read-Only)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Managed in backend configuration. Contact the developer to change these toggles.
                  </p>
                </div>

                <div className="space-y-4 divide-y divide-slate-100 opacity-75">
                  <div className="flex items-center justify-between pt-3 first:pt-0">
                    <div>
                      <p className="text-xs font-bold text-slate-900">eSIM Self-Serve Ordering</p>
                      <p className="text-[11px] text-slate-500">Allow travelers to buy Airalo eSIMs directly inside the app</p>
                    </div>
                    <input type="checkbox" checked={flags.esimSelfServe} disabled className="size-4 accent-[#0A0060] rounded" />
                  </div>

                  <div className="flex items-center justify-between pt-3">
                    <div>
                      <p className="text-xs font-bold text-slate-900">Hotel Price Freeze / Hold</p>
                      <p className="text-[11px] text-slate-500">Allow 24-hour rate locking with deposit</p>
                    </div>
                    <input type="checkbox" checked={flags.hotelPriceFreeze} disabled className="size-4 accent-[#0A0060] rounded" />
                  </div>

                  <div className="flex items-center justify-between pt-3">
                    <div>
                      <p className="text-xs font-bold text-slate-900">Apple Pay &amp; Google Pay</p>
                      <p className="text-[11px] text-slate-500">Enable one-tap digital wallet checkout via Paystack</p>
                    </div>
                    <input type="checkbox" checked={flags.applePayEnabled} disabled className="size-4 accent-[#0A0060] rounded" />
                  </div>

                  <div className="flex items-center justify-between pt-3">
                    <div>
                      <p className="text-xs font-bold text-slate-900">Instant Refunds Auto-Approval (≤ GHS 500)</p>
                      <p className="text-[11px] text-slate-500">Auto-trigger Paystack refund for cancellations within free window</p>
                    </div>
                    <input type="checkbox" checked={flags.instantRefundsAutoApprove} disabled className="size-4 accent-[#0A0060] rounded" />
                  </div>
                </div>
              </div>
            )}

            {activeTab === "fx" && (
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-6">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Hourly FX Exchange Rate Defaults (Read-Only)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Managed in backend currency service. Contact the developer to adjust default spreads.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">USD to GHS</label>
                    <input type="number" value={fxRates.USD_GHS} disabled className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-700" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">EUR to GHS</label>
                    <input type="number" value={fxRates.EUR_GHS} disabled className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-700" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">GBP to GHS</label>
                    <input type="number" value={fxRates.GBP_GHS} disabled className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-700" />
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-700" />
                  <p>Live FX rates are fetched automatically by the API currency service.</p>
                </div>
              </div>
            )}

            {activeTab === "notifications" && (
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-6">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Notification Templates (Read-Only)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Managed in backend Resend email templates. Contact the developer to update wording.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Template: Booking Confirmation Email
                    </label>
                    <textarea
                      rows={4}
                      value="Dear {{traveler_name}}, your booking #{{booking_id}} for {{trip_title}} has been confirmed. Your official electronic ticket and travel voucher are attached."
                      disabled
                      className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Template: Flight Schedule Change Push Alert
                    </label>
                    <textarea
                      rows={3}
                      value="Flight Update: Your flight {{flight_number}} on {{flight_date}} has a revised departure time of {{departure_time}}. Tap to view updated boarding pass."
                      disabled
                      className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-mono"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </RoleGuard>
  );
}
