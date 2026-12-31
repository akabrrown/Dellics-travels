"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  Download,
  Send,
  Copy,
  Trash2,
  Edit2,
  FileCheck,
  Archive,
  X,
  ArrowLeft,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import { ADMIN_CONFIG, sanitizeApiUrl } from "@/lib/config";
import { getAdminSession } from "@/lib/auth";
import { useRole } from "@/lib/roles";
import { RoleGuard } from "@/components/role-guard";

const STEPS = [
  "01 Travel Brief",
  "02 Routing & Transport",
  "03 Trip at a Glance",
  "04 Hotels & Suppliers",
  "05 Detailed Itinerary",
  "06 Costing & Pricing",
  "07 Inclusions & Terms",
  "08 QA & Approval",
];

const DEFAULT_COST_COMPONENTS = [
  "Flights / rail",
  "Accommodation",
  "Transfers / transport",
  "Tours / attractions",
  "Meals / refreshments",
  "Guide / DMC fees",
  "Visa support / fees",
  "Insurance / other",
  "Taxes / payment fees",
  "Contingency / FX buffer",
];

const QA_ITEMS = [
  "Dates / nights / routing consistent",
  "All travellers and rooming reconciled",
  "Supplier rates / availability verified",
  "Transfers / activities feasible",
  "Flight baggage and fare rules checked",
  "Opening hours / closures checked",
  "Visa / entry requirements verified",
  "Safety / insurance needs reviewed",
  "Accessibility / dietary needs addressed",
  "Cancellation terms clearly stated",
  "FX / margin / taxes reviewed",
  "No confidential costs in client copy",
  "Supplier status accurately disclosed",
  "Quote expiry / payment dates stated",
  "Emergency contacts / plan documented",
  "Customer copy proofread",
];

function authHeader(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token = getAdminSession()?.token || localStorage.getItem("dellics_admin_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function TourPackagesContent() {
  const searchParams = useSearchParams();
  const initialLeadId = searchParams?.get("leadId") || "";
  const { checkPermission } = useRole();
  const canManage = checkPermission("crm.packages.manage");
  const canViewCosting = checkPermission("crm.packages.view_costing");

  const [packages, setPackages] = useState<any[]>([]);
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  // Builder state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);

  // Step 1: Travel Brief
  const [leadId, setLeadId] = useState(initialLeadId);
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState("DRAFT");
  const [version, setVersion] = useState("v1.0");
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [departureDate, setDepartureDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [daysCount, setDaysCount] = useState("3");
  const [nightsCount, setNightsCount] = useState("2");
  const [adults, setAdults] = useState("2");
  const [children, setChildren] = useState("0");
  const [infants, setInfants] = useState("0");
  const [currency, setCurrency] = useState("GHS");
  const [preferences, setPreferences] = useState("");

  // Step 2: Routing
  const [sectors, setSectors] = useState<any[]>([{ dateTime: "", origin: "", destination: "", carrier: "", baggage: "" }]);
  const [transfers, setTransfers] = useState<any[]>([{ dateLeg: "", pickupDropoff: "", vehicle: "", provider: "" }]);
  const [routingChecks, setRoutingChecks] = useState<string[]>([]);
  const [routingNotes, setRoutingNotes] = useState("");

  // Step 3: Outline
  const [outlineDays, setOutlineDays] = useState<any[]>([{ dayNumber: 1, date: "", city: "", activities: "", meals: "" }]);

  // Step 4: Suppliers
  const [hotels, setHotels] = useState<any[]>([{ city: "", hotel: "", checkInOut: "", roomType: "", supplierRef: "" }]);
  const [activities, setActivities] = useState<any[]>([{ service: "", dateTimePax: "", supplierRef: "", priceStatus: "" }]);
  const [supplierTerms, setSupplierTerms] = useState("");

  // Step 5: Detailed Daily Itinerary
  const [dailyItinerary, setDailyItinerary] = useState<any[]>([
    { dayNumber: 1, date: "", city: "", title: "", hotel: "", meals: "", schedule: [{ start: "09:00", activity: "", location: "" }], narrative: "", opsNotes: "" },
  ]);

  // Step 6: Costing & Pricing
  const [costLines, setCostLines] = useState<any[]>(
    DEFAULT_COST_COMPONENTS.map((c) => ({ component: c, qty: 1, unitCost: 0, notes: "" })),
  );
  const [markupAmount, setMarkupAmount] = useState("0");
  const [payingPax, setPayingPax] = useState("2");
  const [quoteValidUntil, setQuoteValidUntil] = useState("");
  const [dueDates, setDueDates] = useState("");

  // Step 7: Inclusions & Terms
  const [included, setIncluded] = useState("");
  const [excluded, setExcluded] = useState("");
  const [upgrades, setUpgrades] = useState("");
  const [upgradeItems, setUpgradeItems] = useState<{ title: string; price: string; notes: string }[]>([]);
  const [paymentTerms, setPaymentTerms] = useState("");
  const [entryRequirements, setEntryRequirements] = useState("");

  // Step 8: QA & Approval
  const [qaChecked, setQaChecked] = useState<string[]>([]);
  const [qaNotes, setQaNotes] = useState("");

  const notify = (type: "success" | "error", text: string) => setToast({ type, text });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [pkgRes, enqRes] = await Promise.all([
        adminApi.get<{ data: any[] }>(`/crm/tour-packages?includeArchived=${showArchived ? "true" : "false"}`),
        adminApi.get<{ data: { items: any[] } }>("/crm/enquiries").catch(() => ({ data: { items: [] } })),
      ]);
      setPackages(Array.isArray(pkgRes?.data) ? pkgRes.data : []);
      setEnquiries(Array.isArray(enqRes?.data?.items) ? enqRes.data.items : []);
    } catch (err: any) {
      notify("error", err?.message || "Failed to load tour packages.");
    } finally {
      setLoading(false);
    }
  }, [showArchived]);

  useEffect(() => {
    load();
  }, [load]);

  const openBuilder = (pkg?: any) => {
    setStep(1);
    if (!pkg) {
      setEditingId(null);
      setLeadId(initialLeadId);
      const linked = enquiries.find((e) => e.id === initialLeadId);
      setTitle(linked ? `${linked.destination || "Custom"} Tour Package` : "");
      setStatus("DRAFT");
      setVersion("v1.0");
      setClientName(linked?.contact_name || "");
      setClientEmail(linked?.contact_email || "");
      setClientPhone(linked?.contact_phone || "");
      setOrigin("");
      setDestination(linked?.destination || "");
      setDepartureDate("");
      setReturnDate("");
      setDaysCount("3");
      setNightsCount("2");
      setAdults(String(linked?.people_count || 2));
      setChildren("0");
      setInfants("0");
      setCurrency(linked?.currency || "GHS");
      setPreferences(linked?.notes || "");
      setSectors([{ dateTime: "", origin: "", destination: "", carrier: "", baggage: "" }]);
      setTransfers([{ dateLeg: "", pickupDropoff: "", vehicle: "", provider: "" }]);
      setRoutingChecks([]);
      setRoutingNotes("");
      setOutlineDays([{ dayNumber: 1, date: "", city: "", activities: "", meals: "" }]);
      setHotels([{ city: "", hotel: "", checkInOut: "", roomType: "", supplierRef: "" }]);
      setActivities([{ service: "", dateTimePax: "", supplierRef: "", priceStatus: "" }]);
      setSupplierTerms("");
      setDailyItinerary([{ dayNumber: 1, date: "", city: "", title: "", hotel: "", meals: "", schedule: [{ start: "09:00", activity: "", location: "" }], narrative: "", opsNotes: "" }]);
      setCostLines(DEFAULT_COST_COMPONENTS.map((c) => ({ component: c, qty: 1, unitCost: 0, notes: "" })));
      setMarkupAmount("0");
      setPayingPax(String(linked?.people_count || 2));
      setQuoteValidUntil("");
      setDueDates("");
      setIncluded("");
      setExcluded("");
      setUpgrades("");
      setUpgradeItems([]);
      setPaymentTerms("");
      setEntryRequirements("");
      setQaChecked([]);
      setQaNotes("");
      setBuilderOpen(true);
      return;
    }

    setEditingId(pkg.id);
    setLeadId(pkg.lead_id || "");
    setTitle(pkg.title || "");
    setStatus(pkg.status || "DRAFT");
    setVersion(pkg.version || "v1.0");
    setClientName(pkg.client_name || "");
    setClientEmail(pkg.client_email || "");
    setClientPhone(pkg.client_phone || "");
    setOrigin(pkg.origin || "");
    setDestination(pkg.destination || "");
    setDepartureDate(pkg.departure_date ? String(pkg.departure_date).slice(0, 10) : "");
    setReturnDate(pkg.return_date ? String(pkg.return_date).slice(0, 10) : "");
    setDaysCount(String(pkg.days_count || 1));
    setNightsCount(String(pkg.nights_count || 0));
    setAdults(String(pkg.adults || 1));
    setChildren(String(pkg.children || 0));
    setInfants(String(pkg.infants || 0));
    setCurrency(pkg.currency || "GHS");
    setPreferences(pkg.brief_data?.preferences || "");
    setSectors(Array.isArray(pkg.routing_data?.sectors) && pkg.routing_data.sectors.length > 0 ? pkg.routing_data.sectors : [{ dateTime: "", origin: "", destination: "", carrier: "", baggage: "" }]);
    setTransfers(Array.isArray(pkg.routing_data?.transfers) && pkg.routing_data.transfers.length > 0 ? pkg.routing_data.transfers : [{ dateLeg: "", pickupDropoff: "", vehicle: "", provider: "" }]);
    setRoutingChecks(Array.isArray(pkg.routing_data?.checks) ? pkg.routing_data.checks : []);
    setRoutingNotes(pkg.routing_data?.notes || "");
    setOutlineDays(Array.isArray(pkg.outline_days) && pkg.outline_days.length > 0 ? pkg.outline_days : [{ dayNumber: 1, date: "", city: "", activities: "", meals: "" }]);
    setHotels(Array.isArray(pkg.suppliers_data?.hotels) && pkg.suppliers_data.hotels.length > 0 ? pkg.suppliers_data.hotels : [{ city: "", hotel: "", checkInOut: "", roomType: "", supplierRef: "" }]);
    setActivities(Array.isArray(pkg.suppliers_data?.activities) && pkg.suppliers_data.activities.length > 0 ? pkg.suppliers_data.activities : [{ service: "", dateTimePax: "", supplierRef: "", priceStatus: "" }]);
    setSupplierTerms(pkg.suppliers_data?.terms || "");
    setDailyItinerary(Array.isArray(pkg.daily_itinerary) && pkg.daily_itinerary.length > 0 ? pkg.daily_itinerary : [{ dayNumber: 1, date: "", city: "", title: "", hotel: "", meals: "", schedule: [{ start: "09:00", activity: "", location: "" }], narrative: "", opsNotes: "" }]);
    setCostLines(Array.isArray(pkg.costing_data?.lines) && pkg.costing_data.lines.length > 0 ? pkg.costing_data.lines : DEFAULT_COST_COMPONENTS.map((c) => ({ component: c, qty: 1, unitCost: 0, notes: "" })));
    setMarkupAmount(String(pkg.markup_amount ?? 0));
    setPayingPax(String(pkg.costing_data?.payingPax || pkg.adults || 1));
    setQuoteValidUntil(pkg.costing_data?.quoteValidUntil || "");
    setDueDates(pkg.costing_data?.dueDates || "");
    setIncluded(pkg.inclusions_data?.included || "");
    setExcluded(pkg.inclusions_data?.excluded || "");
    const rawUpgrades = pkg.inclusions_data?.upgrades || "";
    setUpgrades(rawUpgrades);
    if (Array.isArray(pkg.inclusions_data?.upgradeItems)) {
      setUpgradeItems(
        pkg.inclusions_data.upgradeItems.map((u: any) => ({
          title: String(u?.title || ""),
          price: u?.price !== undefined && u?.price !== null ? String(u.price) : "",
          notes: String(u?.notes || ""),
        })),
      );
    } else if (typeof rawUpgrades === "string" && rawUpgrades.trim()) {
      setUpgradeItems(
        rawUpgrades
          .split(/\r?\n/)
          .map((line: string) => line.trim())
          .filter(Boolean)
          .map((line: string) => ({ title: line, price: "", notes: "" })),
      );
    } else {
      setUpgradeItems([]);
    }
    setPaymentTerms(pkg.inclusions_data?.paymentTerms || "");
    setEntryRequirements(pkg.inclusions_data?.entryRequirements || "");
    setQaChecked(Array.isArray(pkg.qa_data?.checked) ? pkg.qa_data.checked : []);
    setQaNotes(pkg.qa_data?.notes || "");
    setBuilderOpen(true);
  };

  useEffect(() => {
    if (initialLeadId && !loading && enquiries.length > 0 && !builderOpen) {
      openBuilder();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLeadId, loading]);

  const addonsTotal = upgradeItems.reduce((s, u) => s + (Number(u.price) || 0), 0);
  const totalCost = costLines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unitCost) || 0), 0);
  const markupNum = Number(markupAmount) || 0;
  const sellingPrice = totalCost + markupNum;
  const grossProfit = sellingPrice - totalCost;
  const marginPct = sellingPrice > 0 ? (grossProfit / sellingPrice) * 100 : 0;
  const paxDiv = Math.max(1, Number(payingPax) || 1);
  const pricePerPax = sellingPrice / paxDiv;

  const savePackage = async (overrideStatus?: string) => {
    if (!title.trim()) {
      notify("error", "Package title is required (Step 01).");
      setStep(1);
      return;
    }
    setSaving(true);
    try {
      const payload: any = {
        leadId: leadId || undefined,
        title: title.trim(),
        status: overrideStatus || status,
        version,
        clientName,
        clientEmail,
        clientPhone,
        origin,
        destination,
        departureDate: departureDate || undefined,
        returnDate: returnDate || undefined,
        daysCount: Number(daysCount) || 1,
        nightsCount: Number(nightsCount) || 0,
        adults: Number(adults) || 1,
        children: Number(children) || 0,
        infants: Number(infants) || 0,
        currency,
        briefData: { preferences },
        routingData: { sectors, transfers, checks: routingChecks, notes: routingNotes },
        outlineDays,
        suppliersData: { hotels, activities, terms: supplierTerms },
        dailyItinerary,
        inclusionsData: {
          included,
          excluded,
          upgrades:
            upgradeItems.length > 0
              ? upgradeItems
                  .filter((u) => u.title.trim() || u.price || u.notes.trim())
                  .map((u) =>
                    [u.title.trim(), u.price ? `${currency} ${Number(u.price).toFixed(2)}` : "", u.notes.trim()]
                      .filter(Boolean)
                      .join(" — "),
                  )
                  .join("\n")
              : upgrades,
          upgradeItems,
          paymentTerms,
          entryRequirements,
        },
        qaData: { checked: qaChecked, notes: qaNotes },
      };
      if (canViewCosting) {
        payload.costingData = {
          lines: costLines,
          markupAmount: markupNum,
          payingPax: paxDiv,
          quoteValidUntil,
          dueDates,
        };
      }
      if (editingId) {
        await adminApi.patch(`/crm/tour-packages/${editingId}`, payload);
        notify("success", "Tour package saved.");
      } else {
        const res = await adminApi.post<{ data: any }>("/crm/tour-packages", payload);
        if (res?.data?.id) setEditingId(res.data.id);
        notify("success", "Tour package created.");
      }
      load();
    } catch (err: any) {
      notify("error", err?.message || "Failed to save package.");
    } finally {
      setSaving(false);
    }
  };

  const downloadPdf = async (pkg: any) => {
    const apiBase = sanitizeApiUrl(ADMIN_CONFIG.apiUrl);
    const res = await fetch(`${apiBase}/crm/tour-packages/${pkg.id}/pdf`, { headers: authHeader() });
    if (!res.ok) return notify("error", "Failed to download Customer Copy PDF.");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${pkg.package_ref}-Customer-Copy.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <RoleGuard permission="crm.packages.view">
      <div className="space-y-6 text-xs">
        {toast && (
          <div className={`fixed top-4 right-4 z-[999] max-w-md p-3.5 rounded-xl font-semibold flex items-center justify-between gap-3 shadow-xl ${toast.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-800 border border-rose-200"}`}>
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)}><X className="size-4" /></button>
          </div>
        )}

        {!builderOpen ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">Itinerary &amp; Tour Package Builder</h1>
                <p className="text-slate-500">8-step tour workbook with private supplier costing and Customer Copy PDF (Pages 9–10).</p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                  <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
                  Show archived
                </label>
                {canManage && (
                  <button type="button" onClick={() => openBuilder()} className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer">
                    <Plus className="size-4" /> New Package
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left min-w-[820px]">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Ref</th>
                    <th className="px-4 py-3">Title &amp; Destination</th>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Days</th>
                    <th className="px-4 py-3">Selling Price</th>
                    {canViewCosting && <th className="px-4 py-3">Profit / Margin</th>}
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">Loading packages...</td></tr>
                  ) : packages.length === 0 ? (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">No tour packages yet. Click &ldquo;New Package&rdquo; to build one.</td></tr>
                  ) : (
                    packages.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-mono font-bold text-[#0A0060]">{p.package_ref}</td>
                        <td className="px-4 py-3"><div className="font-bold text-slate-900">{p.title}</div><div className="text-[11px] text-slate-500">{p.destination || "—"}</div></td>
                        <td className="px-4 py-3">{p.client_name || "—"}</td>
                        <td className="px-4 py-3">{p.days_count}d / {p.nights_count}n</td>
                        <td className="px-4 py-3 font-bold">{p.currency} {Number(p.selling_price || 0).toFixed(2)}</td>
                        {canViewCosting && <td className="px-4 py-3">{p.currency} {Number(p.gross_profit || 0).toFixed(2)} ({Number(p.margin_pct || 0).toFixed(1)}%)</td>}
                        <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full bg-slate-100 font-bold text-[10px]">{p.is_archived ? "ARCHIVED" : p.status}</span></td>
                        <td className="px-4 py-3 text-right space-x-1">
                          <button type="button" onClick={() => downloadPdf(p)} className="px-2 py-1 bg-slate-100 rounded font-bold inline-flex items-center gap-1 cursor-pointer" title="Customer Copy PDF"><Download className="size-3" /> PDF</button>
                          {canManage && (
                            <>
                              <button type="button" onClick={() => openBuilder(p)} className="px-2 py-1 bg-slate-100 rounded font-bold cursor-pointer" title="Edit"><Edit2 className="size-3" /></button>
                              <button type="button" onClick={async () => { await adminApi.post(`/crm/tour-packages/${p.id}/duplicate`, {}); notify("success", "Package duplicated."); load(); }} className="px-2 py-1 bg-slate-100 rounded font-bold cursor-pointer" title="Duplicate"><Copy className="size-3" /></button>
                              {p.lead_id && (
                                <button type="button" onClick={async () => { try { await adminApi.post(`/crm/tour-packages/${p.id}/convert-quotation`, {}); notify("success", "Converted to Quotation."); load(); } catch (e: any) { notify("error", e?.message || "Failed."); } }} className="px-2 py-1 bg-indigo-50 text-indigo-700 rounded font-bold cursor-pointer inline-flex items-center gap-1" title="Turn into Quotation"><FileCheck className="size-3" /> Quote</button>
                              )}
                              {p.client_email && (
                                <button type="button" onClick={async () => { try { await adminApi.post(`/crm/tour-packages/${p.id}/email`, {}); notify("success", "Customer Copy emailed."); } catch (e: any) { notify("error", e?.message || "Email failed."); } }} className="px-2 py-1 bg-emerald-50 text-emerald-700 rounded font-bold cursor-pointer" title="Email Customer Copy"><Send className="size-3" /></button>
                              )}
                              <button
                                type="button"
                                onClick={async () => {
                                  const msg = p.status !== "DRAFT" || p.quotation_id ? `Archive package ${p.package_ref}?` : `Are you sure you want to delete draft package ${p.package_ref}?`;
                                  if (!confirm(msg)) return;
                                  await adminApi.delete(`/crm/tour-packages/${p.id}`);
                                  notify("success", p.status !== "DRAFT" || p.quotation_id ? "Package archived." : "Draft deleted.");
                                  load();
                                }}
                                className="px-2 py-1 bg-rose-50 text-rose-600 rounded font-bold cursor-pointer"
                                title={p.status !== "DRAFT" || p.quotation_id ? "Archive" : "Delete"}
                              >
                                {p.status !== "DRAFT" || p.quotation_id ? <Archive className="size-3" /> : <Trash2 className="size-3" />}
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setBuilderOpen(false)} className="px-3 py-1.5 border border-slate-200 rounded-xl font-bold inline-flex items-center gap-1 cursor-pointer"><ArrowLeft className="size-3.5" /> Back</button>
                <h2 className="font-extrabold text-base text-[#0A0060]">{editingId ? `Edit Package: ${title}` : "New Tour Package Builder"}</h2>
              </div>
              <div className="flex gap-2">
                <button type="button" disabled={saving} onClick={() => savePackage("DRAFT")} className="px-3.5 py-2 border border-slate-200 rounded-xl font-bold cursor-pointer">Save Draft</button>
                <button type="button" disabled={saving} onClick={() => savePackage("APPROVED")} className="px-3.5 py-2 bg-[#0A0060] text-white rounded-xl font-bold cursor-pointer">Save &amp; Approve</button>
              </div>
            </div>

            {/* 8 Step Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {STEPS.map((lbl, idx) => {
                const n = idx + 1;
                if (n === 6 && !canViewCosting) return null;
                return (
                  <button key={n} type="button" onClick={() => setStep(n)} className={`px-3 py-2 rounded-xl font-bold text-[11px] border text-left cursor-pointer ${step === n ? "bg-[#0A0060] text-white border-[#0A0060]" : "bg-slate-50 text-slate-600 border-slate-200"}`}>
                    {lbl}
                  </button>
                );
              })}
            </div>

            {step === 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Linked Enquiry (Optional)</label>
                  <select value={leadId} onChange={(e) => {
                    const id = e.target.value; setLeadId(id);
                    const enq = enquiries.find((x) => x.id === id);
                    if (enq) { setClientName(enq.contact_name || ""); setClientEmail(enq.contact_email || ""); setClientPhone(enq.contact_phone || ""); setDestination(enq.destination || destination); }
                  }} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                    <option value="">-- Standalone Package --</option>
                    {enquiries.map((e) => <option key={e.id} value={e.id}>{e.contact_name} ({e.destination || e.interest})</option>)}
                  </select>
                </div>
                <div><label className="font-bold text-slate-600 block mb-1">Package Title *</label><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 7-Day Dubai Family Escape" className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
                <div><label className="font-bold text-slate-600 block mb-1">Client Name</label><input value={clientName} onChange={(e) => setClientName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
                <div><label className="font-bold text-slate-600 block mb-1">Client Email</label><input type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
                <div><label className="font-bold text-slate-600 block mb-1">Origin</label><input value={origin} onChange={(e) => setOrigin(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
                <div><label className="font-bold text-slate-600 block mb-1">Destination(s)</label><input value={destination} onChange={(e) => setDestination(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
                <div><label className="font-bold text-slate-600 block mb-1">Departure Date</label><input type="date" value={departureDate} onChange={(e) => setDepartureDate(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
                <div><label className="font-bold text-slate-600 block mb-1">Return Date</label><input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
                <div className="grid grid-cols-3 gap-2">
                  <div><label className="font-bold text-slate-600 block mb-1">Days</label><input type="number" min="1" value={daysCount} onChange={(e) => setDaysCount(e.target.value)} className="w-full px-2 py-2 border border-slate-200 rounded-xl" /></div>
                  <div><label className="font-bold text-slate-600 block mb-1">Nights</label><input type="number" min="0" value={nightsCount} onChange={(e) => setNightsCount(e.target.value)} className="w-full px-2 py-2 border border-slate-200 rounded-xl" /></div>
                  <div><label className="font-bold text-slate-600 block mb-1">Currency</label><select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full px-2 py-2 border border-slate-200 rounded-xl bg-white"><option>GHS</option><option>USD</option><option>GBP</option><option>EUR</option></select></div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div><label className="font-bold text-slate-600 block mb-1">Adults</label><input type="number" min="1" value={adults} onChange={(e) => setAdults(e.target.value)} className="w-full px-2 py-2 border border-slate-200 rounded-xl" /></div>
                  <div><label className="font-bold text-slate-600 block mb-1">Children</label><input type="number" min="0" value={children} onChange={(e) => setChildren(e.target.value)} className="w-full px-2 py-2 border border-slate-200 rounded-xl" /></div>
                  <div><label className="font-bold text-slate-600 block mb-1">Infants</label><input type="number" min="0" value={infants} onChange={(e) => setInfants(e.target.value)} className="w-full px-2 py-2 border border-slate-200 rounded-xl" /></div>
                </div>
                <div className="sm:col-span-2"><label className="font-bold text-slate-600 block mb-1">Preferences / Highlights</label><textarea rows={2} value={preferences} onChange={(e) => setPreferences(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div className="flex justify-between items-center"><h3 className="font-bold">Flight / Rail Sectors</h3><button type="button" onClick={() => setSectors([...sectors, { dateTime: "", origin: "", destination: "", carrier: "", baggage: "" }])} className="px-2.5 py-1 bg-slate-900 text-white rounded-lg font-bold cursor-pointer">+ Add Sector</button></div>
                {sectors.map((s, i) => (
                  <div key={i} className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-2.5 bg-slate-50 rounded-xl items-center">
                    <input placeholder="Date / time" value={s.dateTime} onChange={(e) => setSectors(sectors.map((x, idx) => idx === i ? { ...x, dateTime: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    <input placeholder="Origin" value={s.origin} onChange={(e) => setSectors(sectors.map((x, idx) => idx === i ? { ...x, origin: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    <input placeholder="Destination" value={s.destination} onChange={(e) => setSectors(sectors.map((x, idx) => idx === i ? { ...x, destination: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    <input placeholder="Carrier / class" value={s.carrier} onChange={(e) => setSectors(sectors.map((x, idx) => idx === i ? { ...x, carrier: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    <input placeholder="Baggage / status" value={s.baggage} onChange={(e) => setSectors(sectors.map((x, idx) => idx === i ? { ...x, baggage: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    <button
                      type="button"
                      title="Delete sector"
                      onClick={() => {
                        if (!window.confirm("Are you sure you want to delete this sector row?")) return;
                        setSectors(sectors.filter((_, idx) => idx !== i));
                      }}
                      className="justify-self-end px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 font-bold cursor-pointer"
                    >
                      <Trash2 className="size-3.5" /> Delete
                    </button>
                  </div>
                ))}
                <div className="flex flex-wrap gap-3">
                  {["Connection / transfer time checked", "Airport / terminal details verified", "Luggage capacity confirmed", "Local time zones checked"].map((c) => (
                    <label key={c} className="inline-flex items-center gap-1.5"><input type="checkbox" checked={routingChecks.includes(c)} onChange={() => setRoutingChecks((p) => p.includes(c) ? p.filter((x) => x !== c) : [...p, c])} /> {c}</label>
                  ))}
                </div>
                <textarea rows={2} placeholder="Routing exception / contingency..." value={routingNotes} onChange={(e) => setRoutingNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
            )}

            {step === 3 && (
              <div className="space-y-3">
                <div className="flex justify-between items-center"><h3 className="font-bold">Trip at a Glance (Day-by-Day Outline)</h3><button type="button" onClick={() => setOutlineDays([...outlineDays, { dayNumber: outlineDays.length + 1, date: "", city: "", activities: "", meals: "" }])} className="px-2.5 py-1 bg-slate-900 text-white rounded-lg font-bold cursor-pointer">+ Add Day</button></div>
                {outlineDays.map((d, i) => (
                  <div key={i} className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-2.5 bg-slate-50 rounded-xl items-center">
                    <input placeholder="Day / Date" value={d.date} onChange={(e) => setOutlineDays(outlineDays.map((x, idx) => idx === i ? { ...x, date: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    <input placeholder="City / overnight" value={d.city} onChange={(e) => setOutlineDays(outlineDays.map((x, idx) => idx === i ? { ...x, city: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    <input placeholder="Main activities / transfers" value={d.activities} onChange={(e) => setOutlineDays(outlineDays.map((x, idx) => idx === i ? { ...x, activities: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    <input placeholder="Meals / hotel ref" value={d.meals} onChange={(e) => setOutlineDays(outlineDays.map((x, idx) => idx === i ? { ...x, meals: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    <button
                      type="button"
                      title="Delete day"
                      onClick={() => {
                        if (!window.confirm(`Are you sure you want to delete Day ${i + 1}?`)) return;
                        setOutlineDays(outlineDays.filter((_, idx) => idx !== i).map((x, idx) => ({ ...x, dayNumber: idx + 1 })));
                      }}
                      className="justify-self-end px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 font-bold cursor-pointer"
                    >
                      <Trash2 className="size-3.5" /> Delete
                    </button>
                  </div>
                ))}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <div className="flex justify-between items-center"><h3 className="font-bold">Accommodation Plan</h3><button type="button" onClick={() => setHotels([...hotels, { city: "", hotel: "", checkInOut: "", roomType: "", supplierRef: "" }])} className="px-2.5 py-1 bg-slate-900 text-white rounded-lg font-bold cursor-pointer">+ Add Hotel</button></div>
                {hotels.map((h, i) => (
                  <div key={i} className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-2.5 bg-slate-50 rounded-xl items-center">
                    <input placeholder="City / hotel / category" value={h.hotel} onChange={(e) => setHotels(hotels.map((x, idx) => idx === i ? { ...x, hotel: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    <input placeholder="Check-in / out / nights" value={h.checkInOut} onChange={(e) => setHotels(hotels.map((x, idx) => idx === i ? { ...x, checkInOut: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    <input placeholder="Room type / qty / meals" value={h.roomType} onChange={(e) => setHotels(hotels.map((x, idx) => idx === i ? { ...x, roomType: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    <input placeholder="Supplier ref / status" value={h.supplierRef} onChange={(e) => setHotels(hotels.map((x, idx) => idx === i ? { ...x, supplierRef: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    <button
                      type="button"
                      title="Delete hotel"
                      onClick={() => {
                        if (!window.confirm("Are you sure you want to delete this hotel row?")) return;
                        setHotels(hotels.filter((_, idx) => idx !== i));
                      }}
                      className="justify-self-end px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 font-bold cursor-pointer"
                    >
                      <Trash2 className="size-3.5" /> Delete
                    </button>
                  </div>
                ))}
                <textarea rows={2} placeholder="Supplier terms & operational notes (expiry, cancellation, deadlines)..." value={supplierTerms} onChange={(e) => setSupplierTerms(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
            )}

            {step === 5 && (
              <div className="space-y-3">
                <div className="flex justify-between items-center"><h3 className="font-bold">Detailed Daily Itinerary (Customer Copy Days)</h3><button type="button" onClick={() => setDailyItinerary([...dailyItinerary, { dayNumber: dailyItinerary.length + 1, date: "", city: "", title: "", hotel: "", meals: "", schedule: [{ start: "09:00", activity: "", location: "" }], narrative: "", opsNotes: "" }])} className="px-2.5 py-1 bg-slate-900 text-white rounded-lg font-bold cursor-pointer">+ Add Day</button></div>
                {dailyItinerary.map((d, i) => (
                  <div key={i} className="p-3 bg-slate-50 rounded-xl space-y-2 border border-slate-200">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700">Day {i + 1}</span>
                      <button
                        type="button"
                        title="Delete itinerary day"
                        onClick={() => {
                          if (!window.confirm(`Are you sure you want to delete Day ${i + 1}?`)) return;
                          setDailyItinerary(dailyItinerary.filter((_, idx) => idx !== i).map((x, idx) => ({ ...x, dayNumber: idx + 1 })));
                        }}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 font-bold cursor-pointer"
                      >
                        <Trash2 className="size-3.5" /> Delete
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input placeholder="City" value={d.city} onChange={(e) => setDailyItinerary(dailyItinerary.map((x, idx) => idx === i ? { ...x, city: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                      <input placeholder="Day theme / title" value={d.title} onChange={(e) => setDailyItinerary(dailyItinerary.map((x, idx) => idx === i ? { ...x, title: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                      <input placeholder="Overnight hotel" value={d.hotel} onChange={(e) => setDailyItinerary(dailyItinerary.map((x, idx) => idx === i ? { ...x, hotel: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                      <input placeholder="Meals (B/L/D)" value={d.meals} onChange={(e) => setDailyItinerary(dailyItinerary.map((x, idx) => idx === i ? { ...x, meals: e.target.value } : x))} className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                    </div>
                    <textarea rows={2} placeholder="Customer-facing activities, timings & narrative..." value={d.narrative} onChange={(e) => setDailyItinerary(dailyItinerary.map((x, idx) => idx === i ? { ...x, narrative: e.target.value } : x))} className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                  </div>
                ))}
              </div>
            )}

            {step === 6 && canViewCosting && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-semibold">Internal Commercial Costing — Never shown on the Customer Copy PDF.</div>
                  <button
                    type="button"
                    onClick={() => setCostLines([...costLines, { component: "", qty: 1, unitCost: 0, notes: "" }])}
                    className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-bold cursor-pointer"
                  >
                    + Add Cost / Add-on Row
                  </button>
                </div>
                <table className="w-full text-left border border-slate-200 rounded-xl overflow-hidden">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr><th className="px-3 py-2">Cost Component / Add-on</th><th className="px-3 py-2">Qty</th><th className="px-3 py-2">Unit Cost ({currency})</th><th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2 text-right">Action</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {costLines.map((ln, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-1.5">
                          <input
                            placeholder="Component or add-on name"
                            value={ln.component}
                            onChange={(e) => setCostLines(costLines.map((x, i) => i === idx ? { ...x, component: e.target.value } : x))}
                            className="w-full px-2 py-1 border border-slate-200 rounded font-semibold"
                          />
                        </td>
                        <td className="px-3 py-1.5"><input type="number" min="0" value={ln.qty} onChange={(e) => setCostLines(costLines.map((x, i) => i === idx ? { ...x, qty: Number(e.target.value) || 0 } : x))} className="w-20 px-2 py-1 border border-slate-200 rounded" /></td>
                        <td className="px-3 py-1.5"><input type="number" step="0.01" min="0" value={ln.unitCost} onChange={(e) => setCostLines(costLines.map((x, i) => i === idx ? { ...x, unitCost: Number(e.target.value) || 0 } : x))} className="w-28 px-2 py-1 border border-slate-200 rounded" /></td>
                        <td className="px-3 py-1.5 text-right font-bold">{currency} {((Number(ln.qty) || 0) * (Number(ln.unitCost) || 0)).toFixed(2)}</td>
                        <td className="px-3 py-1.5 text-right">
                          <button
                            type="button"
                            title="Delete cost row"
                            onClick={() => {
                              if (!window.confirm(`Are you sure you want to delete "${ln.component || "this row"}"?`)) return;
                              setCostLines(costLines.filter((_, i) => i !== idx));
                            }}
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div><label className="font-bold text-slate-600 block mb-1">Markup Amount ({currency})</label><input type="number" step="0.01" min="0" value={markupAmount} onChange={(e) => setMarkupAmount(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
                  <div><label className="font-bold text-slate-600 block mb-1">Paying Travellers</label><input type="number" min="1" value={payingPax} onChange={(e) => setPayingPax(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
                  <div><label className="font-bold text-slate-600 block mb-1">Quote Valid Until</label><input type="date" value={quoteValidUntil} onChange={(e) => setQuoteValidUntil(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
                </div>
                <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 grid grid-cols-2 sm:grid-cols-5 gap-3 font-bold text-[#0A0060]">
                  <div>Cost: {currency} {totalCost.toFixed(2)}</div>
                  <div>Selling: {currency} {sellingPrice.toFixed(2)}</div>
                  <div>Profit: {currency} {grossProfit.toFixed(2)}</div>
                  <div>Margin: {marginPct.toFixed(2)}%</div>
                  <div>Per Pax: {currency} {pricePerPax.toFixed(2)}</div>
                </div>
              </div>
            )}

            {step === 7 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><label className="font-bold text-slate-600 block mb-1">Included Services</label><textarea rows={3} value={included} onChange={(e) => setIncluded(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
                <div><label className="font-bold text-slate-600 block mb-1">Excluded Services</label><textarea rows={3} value={excluded} onChange={(e) => setExcluded(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
                <div className="sm:col-span-2 space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-bold text-slate-700">Optional Upgrades / Add-ons</label>
                    <button
                      type="button"
                      onClick={() => setUpgradeItems([...upgradeItems, { title: "", price: "", notes: "" }])}
                      className="px-2.5 py-1 bg-slate-900 text-white rounded-lg font-bold cursor-pointer"
                    >
                      + Add Upgrade / Add-on
                    </button>
                  </div>
                  {upgradeItems.length === 0 ? (
                    <p className="text-slate-500">No optional upgrades or add-ons added yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {upgradeItems.map((u, idx) => (
                        <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2 rounded-xl border border-slate-200">
                          <input
                            placeholder="Upgrade / add-on name (e.g. Desert Safari VIP)"
                            value={u.title}
                            onChange={(e) => setUpgradeItems(upgradeItems.map((x, i) => i === idx ? { ...x, title: e.target.value } : x))}
                            className="sm:col-span-5 px-2.5 py-1.5 border border-slate-200 rounded-lg"
                          />
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder={`Price (${currency})`}
                            value={u.price}
                            onChange={(e) => setUpgradeItems(upgradeItems.map((x, i) => i === idx ? { ...x, price: e.target.value } : x))}
                            className="sm:col-span-2 px-2.5 py-1.5 border border-slate-200 rounded-lg"
                          />
                          <input
                            placeholder="Notes (optional)"
                            value={u.notes}
                            onChange={(e) => setUpgradeItems(upgradeItems.map((x, i) => i === idx ? { ...x, notes: e.target.value } : x))}
                            className="sm:col-span-4 px-2.5 py-1.5 border border-slate-200 rounded-lg"
                          />
                          <button
                            type="button"
                            title="Delete add-on"
                            onClick={() => {
                              if (!window.confirm(`Are you sure you want to delete "${u.title || "this add-on"}"?`)) return;
                              setUpgradeItems(upgradeItems.filter((_, i) => i !== idx));
                            }}
                            className="sm:col-span-1 justify-self-end p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex justify-end text-[11px] font-bold text-[#0A0060]">
                    Optional Add-ons Total: {currency} {addonsTotal.toFixed(2)}
                  </div>
                </div>
                <div><label className="font-bold text-slate-600 block mb-1">Payment, Deposit &amp; Cancellation Terms</label><textarea rows={2} value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
                <div><label className="font-bold text-slate-600 block mb-1">Passport / Visa / Health Entry Requirements</label><textarea rows={2} value={entryRequirements} onChange={(e) => setEntryRequirements(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              </div>
            )}

            {step === 8 && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {QA_ITEMS.map((item) => (
                    <label key={item} className="inline-flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                      <input type="checkbox" checked={qaChecked.includes(item)} onChange={() => setQaChecked((p) => p.includes(item) ? p.filter((x) => x !== item) : [...p, item])} />
                      <span>{item}</span>
                    </label>
                  ))}
                </div>
                <textarea rows={2} placeholder="Outstanding items / approval notes..." value={qaNotes} onChange={(e) => setQaNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
            )}
          </div>
        )}
      </div>
    </RoleGuard>
  );
}

export default function TourPackagesPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500">Loading Tour Package Builder...</div>}>
      <TourPackagesContent />
    </Suspense>
  );
}
