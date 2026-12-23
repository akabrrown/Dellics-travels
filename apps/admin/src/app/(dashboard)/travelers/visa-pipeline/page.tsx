"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  RefreshCw,
  Clock,
  AlertTriangle,
  Calendar,
  Edit3,
  Ban,
  Eye,
  X,
  CheckCircle2,
  AlertCircle,
  FileCheck2,
  Trash2,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import { useRole } from "@/lib/roles";
import { RoleGuard } from "@/components/role-guard";
import {
  PrivateAttachmentsField,
  PrivateAttachmentMeta,
} from "@/components/private-attachments-field";

const VISA_STAGES = [
  { key: "ENQUIRY", label: "Enquiry", color: "bg-slate-100 text-slate-800" },
  { key: "COLLECTING_DOCUMENTS", label: "Collecting documents", color: "bg-amber-100 text-amber-800" },
  { key: "APPLICATION_SUBMITTED", label: "Application submitted", color: "bg-blue-100 text-blue-800" },
  { key: "APPOINTMENT_BOOKED", label: "Appointment booked", color: "bg-indigo-100 text-indigo-800" },
  { key: "AWAITING_DECISION", label: "Awaiting decision", color: "bg-purple-100 text-purple-800" },
  { key: "APPROVED", label: "Approved", color: "bg-emerald-100 text-emerald-800" },
  { key: "REFUSED", label: "Refused", color: "bg-rose-100 text-rose-800" },
  { key: "WITHDRAWN", label: "Withdrawn", color: "bg-zinc-200 text-zinc-700" },
];

const VISA_TYPE_PRESETS = [
  "Tourist",
  "Student",
  "Business",
  "Transit",
  "Work",
  "Family / Visit",
  "Other",
];

interface VisaHistoryItem {
  id: string;
  fromStage?: string | null;
  toStage: string;
  note?: string | null;
  changedByName?: string | null;
  createdAt: string;
}

interface VisaCaseItem {
  id: string;
  isConsultRecord?: boolean;
  caseNumber: string;
  clientType: string;
  userId?: string | null;
  studyApplicationId?: string | null;
  clientName: string;
  clientEmail?: string | null;
  clientPhone?: string | null;
  passportMasked?: string | null;
  destinationCountry: string;
  visaType: string;
  purpose?: string | null;
  plannedTravelStart?: string | null;
  plannedTravelEnd?: string | null;
  applicationRef?: string | null;
  appointmentDate?: string | null;
  appointmentLocation?: string | null;
  embassyOrCentre?: string | null;
  feePaid: number;
  feeCurrency: string;
  linkedInvoiceId?: string | null;
  linkedReceiptId?: string | null;
  assignedStaffId?: string | null;
  assignedStaffName?: string | null;
  stage: string;
  status: string;
  voidReason?: string | null;
  source: string;
  sourceLabel: string;
  notes?: string | null;
  attachments: PrivateAttachmentMeta[];
  lastActivityAt: string;
  createdAt: string;
  history: VisaHistoryItem[];
}

export default function VisaPipelinePage() {
  const { checkPermission } = useRole();
  const canManage = checkPermission("visa.manage");
  const canVoid = checkPermission("visa.void");
  const canDelete = checkPermission("visa.delete");

  const [cases, setCases] = useState<VisaCaseItem[]>([]);
  const [upcomingAppts, setUpcomingAppts] = useState<VisaCaseItem[]>([]);
  const [staleCases, setStaleCases] = useState<VisaCaseItem[]>([]);
  const [customers, setCustomers] = useState<{ id: string; name: string; email: string; phone?: string }[]>([]);
  const [staffList, setStaffList] = useState<{ id: string; name: string; email: string }[]>([]);
  const [invoices, setInvoices] = useState<{ id: string; invoiceNumber: string; customerName: string }[]>([]);
  const [receipts, setReceipts] = useState<{ id: string; receiptNumber: string; customerName: string }[]>([]);

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [countryFilter, setCountryFilter] = useState("ALL");
  const [visaTypeFilter, setVisaTypeFilter] = useState("ALL");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCase, setEditingCase] = useState<VisaCaseItem | null>(null);
  const [clientType, setClientType] = useState("CUSTOMER");
  const [userId, setUserId] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [destinationCountry, setDestinationCountry] = useState("");
  const [visaTypePreset, setVisaTypePreset] = useState("Tourist");
  const [customVisaType, setCustomVisaType] = useState("");
  const [purpose, setPurpose] = useState("");
  const [plannedTravelStart, setPlannedTravelStart] = useState("");
  const [plannedTravelEnd, setPlannedTravelEnd] = useState("");
  const [applicationRef, setApplicationRef] = useState("");
  const [appointmentDate, setAppointmentDate] = useState("");
  const [appointmentLocation, setAppointmentLocation] = useState("");
  const [embassyOrCentre, setEmbassyOrCentre] = useState("");
  const [feePaid, setFeePaid] = useState("0");
  const [feeCurrency, setFeeCurrency] = useState("GHS");
  const [linkedInvoiceId, setLinkedInvoiceId] = useState("");
  const [linkedReceiptId, setLinkedReceiptId] = useState("");
  const [assignedStaffId, setAssignedStaffId] = useState("");
  const [assignedStaffName, setAssignedStaffName] = useState("");
  const [stage, setStage] = useState("ENQUIRY");
  const [notes, setNotes] = useState("");
  const [attachments, setAttachments] = useState<PrivateAttachmentMeta[]>([]);
  const [saving, setSaving] = useState(false);

  // View / History / Void modals
  const [viewCase, setViewCase] = useState<VisaCaseItem | null>(null);
  const [voidTarget, setVoidTarget] = useState<VisaCaseItem | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidSaving, setVoidSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<VisaCaseItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const showToast = useCallback((msg: string, type: "success" | "error" = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (stageFilter !== "ALL") params.set("stage", stageFilter);
      if (countryFilter !== "ALL") params.set("country", countryFilter);
      if (visaTypeFilter !== "ALL") params.set("visaType", visaTypeFilter);
      if (sourceFilter !== "ALL") params.set("source", sourceFilter);
      if (search.trim()) params.set("search", search.trim());

      const [visaRes, custRes, staffRes, invRes, rctRes] = await Promise.allSettled([
        adminApi.get<{
          status: string;
          data: {
            cases: VisaCaseItem[];
            reminders: { upcomingAppointments: VisaCaseItem[]; staleCases: VisaCaseItem[] };
          };
        }>(`/visa-cases?${params.toString()}`),
        adminApi.get<{ data: { id: string; name: string; email: string; phone?: string }[] }>(
          "/crm/customers?limit=100",
        ),
        adminApi.get<{ data: { id: string; name: string; email: string }[] }>(
          "/auth/admin/users",
        ),
        adminApi.get<{ data: { id: string; invoiceNumber: string; customerName: string }[] }>(
          "/invoices",
        ),
        adminApi.get<{ data: { id: string; receiptNumber: string; customerName: string }[] }>(
          "/receipts",
        ),
      ]);

      if (visaRes.status === "fulfilled") {
        setCases(visaRes.value.data?.cases || []);
        setUpcomingAppts(visaRes.value.data?.reminders?.upcomingAppointments || []);
        setStaleCases(visaRes.value.data?.reminders?.staleCases || []);
      }
      if (custRes.status === "fulfilled") setCustomers(custRes.value.data || []);
      if (staffRes.status === "fulfilled") setStaffList(staffRes.value.data || []);
      if (invRes.status === "fulfilled") setInvoices(invRes.value.data || []);
      if (rctRes.status === "fulfilled") setReceipts(rctRes.value.data || []);
    } catch (err: any) {
      showToast(err?.message || "Failed to load visa pipeline.", "error");
    } finally {
      setLoading(false);
    }
  }, [stageFilter, countryFilter, visaTypeFilter, sourceFilter, search, showToast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const distinctCountries = useMemo(
    () => Array.from(new Set(cases.map((c) => c.destinationCountry).filter(Boolean))),
    [cases],
  );

  const openCreate = () => {
    setEditingCase(null);
    setClientType("CUSTOMER");
    setUserId("");
    setClientName("");
    setClientEmail("");
    setClientPhone("");
    setDestinationCountry("");
    setVisaTypePreset("Tourist");
    setCustomVisaType("");
    setPurpose("");
    setPlannedTravelStart("");
    setPlannedTravelEnd("");
    setApplicationRef("");
    setAppointmentDate("");
    setAppointmentLocation("");
    setEmbassyOrCentre("");
    setFeePaid("0");
    setFeeCurrency("GHS");
    setLinkedInvoiceId("");
    setLinkedReceiptId("");
    setAssignedStaffId("");
    setAssignedStaffName("");
    setStage("ENQUIRY");
    setNotes("");
    setAttachments([]);
    setModalOpen(true);
  };

  const openEdit = (c: VisaCaseItem) => {
    setEditingCase(c);
    setClientType(c.clientType || "CUSTOMER");
    setUserId(c.userId || "");
    setClientName(c.clientName);
    setClientEmail(c.clientEmail || "");
    setClientPhone(c.clientPhone || "");
    setDestinationCountry(c.destinationCountry);
    if (VISA_TYPE_PRESETS.includes(c.visaType)) {
      setVisaTypePreset(c.visaType);
      setCustomVisaType("");
    } else {
      setVisaTypePreset("Other");
      setCustomVisaType(c.visaType);
    }
    setPurpose(c.purpose || "");
    setPlannedTravelStart(c.plannedTravelStart ? String(c.plannedTravelStart).slice(0, 10) : "");
    setPlannedTravelEnd(c.plannedTravelEnd ? String(c.plannedTravelEnd).slice(0, 10) : "");
    setApplicationRef(c.applicationRef || "");
    setAppointmentDate(c.appointmentDate ? String(c.appointmentDate).slice(0, 16) : "");
    setAppointmentLocation(c.appointmentLocation || "");
    setEmbassyOrCentre(c.embassyOrCentre || "");
    setFeePaid(String(c.feePaid || 0));
    setFeeCurrency(c.feeCurrency || "GHS");
    setLinkedInvoiceId(c.linkedInvoiceId || "");
    setLinkedReceiptId(c.linkedReceiptId || "");
    setAssignedStaffId(c.assignedStaffId || "");
    setAssignedStaffName(c.assignedStaffName || "");
    setStage(c.stage);
    setNotes(c.notes || "");
    setAttachments(Array.isArray(c.attachments) ? c.attachments : []);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalVisaType =
      visaTypePreset === "Other" && customVisaType.trim()
        ? customVisaType.trim()
        : visaTypePreset;
    if (!clientName.trim() || !destinationCountry.trim() || !finalVisaType) {
      showToast("Client name, destination country, and visa type are required.", "error");
      return;
    }

    try {
      setSaving(true);
      const payload = {
        clientType,
        userId: userId || undefined,
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim() || undefined,
        clientPhone: clientPhone.trim() || undefined,
        destinationCountry: destinationCountry.trim(),
        visaType: finalVisaType,
        purpose: purpose.trim() || undefined,
        plannedTravelStart: plannedTravelStart || undefined,
        plannedTravelEnd: plannedTravelEnd || undefined,
        applicationRef: applicationRef.trim() || undefined,
        appointmentDate: appointmentDate || undefined,
        appointmentLocation: appointmentLocation.trim() || undefined,
        embassyOrCentre: embassyOrCentre.trim() || undefined,
        feePaid: Number(feePaid || 0),
        feeCurrency,
        linkedInvoiceId: linkedInvoiceId || undefined,
        linkedReceiptId: linkedReceiptId || undefined,
        assignedStaffId: assignedStaffId || undefined,
        assignedStaffName: assignedStaffName.trim() || undefined,
        stage,
        notes: notes.trim() || undefined,
        attachments,
      };

      if (editingCase) {
        await adminApi.patch(`/visa-cases/${editingCase.id}`, payload);
        showToast(`Visa case ${editingCase.caseNumber} updated.`);
      } else {
        await adminApi.post("/visa-cases", payload);
        showToast("Visa case added.");
      }
      setModalOpen(false);
      await fetchAll();
    } catch (err: any) {
      showToast(err?.message || "Failed to save visa case.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleStageChange = async (c: VisaCaseItem, newStage: string) => {
    if (c.isConsultRecord) {
      showToast("Convert or create a tracked Visa Case to manage embassy stages.", "error");
      return;
    }
    try {
      await adminApi.post(`/visa-cases/${c.id}/stage`, { stage: newStage });
      showToast(`Stage updated to ${newStage.replace(/_/g, " ")}.`);
      await fetchAll();
    } catch (err: any) {
      showToast(err?.message || "Failed to update stage.", "error");
    }
  };

  const handleVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget || !voidReason.trim()) return;
    try {
      setVoidSaving(true);
      await adminApi.post(`/visa-cases/${voidTarget.id}/void`, {
        reason: voidReason.trim(),
      });
      showToast(`Visa case ${voidTarget.caseNumber} voided.`);
      setVoidTarget(null);
      setVoidReason("");
      await fetchAll();
    } catch (err: any) {
      showToast(err?.message || "Failed to void visa case.", "error");
    } finally {
      setVoidSaving(false);
    }
  };

  return (
    <RoleGuard permission="visa.view" moduleName="Visa Pipeline">
      <div className="space-y-6 pb-12">
        {toast && (
          <div
            className={`fixed top-5 right-5 z-[90] flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-bold shadow-xl ${
              toast.type === "error" ? "bg-rose-600 text-white" : "bg-emerald-700 text-white"
            }`}
          >
            {toast.type === "error" ? (
              <AlertCircle className="size-4" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            <span>{toast.msg}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0A0060] flex items-center gap-2.5">
              <FileCheck2 className="size-6 text-[#F4740D]" />
              <span>Visa Pipeline (Travel &amp; Study)</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Track tourist, business, work, family, and study visas from enquiry through embassy decision.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-full bg-[#0A0060] hover:bg-[#120088] px-5 py-2.5 text-xs font-bold text-white shadow-sm"
            >
              <Plus className="size-4" />
              <span>Add visa case</span>
            </button>
          )}
        </div>

        {/* Reminders */}
        {(upcomingAppts.length > 0 || staleCases.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
                <Calendar className="size-4 text-indigo-600" />
                <span>Upcoming Appointments (Next 7 Days): {upcomingAppts.length}</span>
              </div>
              {upcomingAppts.slice(0, 4).map((a) => (
                <div key={a.id} className="text-xs text-indigo-800 flex justify-between">
                  <span>
                    <strong>{a.clientName}</strong> ({a.destinationCountry})
                  </span>
                  <span>{a.appointmentDate ? new Date(a.appointmentDate).toLocaleDateString() : ""}</span>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <AlertTriangle className="size-4 text-amber-600" />
                <span>Needs Follow-up (No update for 14+ days): {staleCases.length}</span>
              </div>
              {staleCases.slice(0, 4).map((s) => (
                <div key={s.id} className="text-xs text-amber-800 flex justify-between">
                  <span>
                    <strong>{s.clientName}</strong> ({s.destinationCountry})
                  </span>
                  <span>Last: {new Date(s.lastActivityAt).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="lg:col-span-2 relative">
            <Search className="size-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search client, country, ref..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200"
            />
          </div>
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="ALL">All Stages</option>
            {VISA_STAGES.map((st) => (
              <option key={st.key} value={st.key}>
                {st.label}
              </option>
            ))}
          </select>
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="ALL">All Countries</option>
            {distinctCountries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={visaTypeFilter}
            onChange={(e) => setVisaTypeFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="ALL">All Visa Types</option>
            {VISA_TYPE_PRESETS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
            >
              <option value="ALL">All Sources</option>
              <option value="MANUAL">Manual</option>
              <option value="CONSULT">Consult</option>
              <option value="WEBSITE">Website</option>
            </select>
            <button
              type="button"
              onClick={fetchAll}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50"
            >
              <RefreshCw className={`size-4 text-slate-600 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Cases Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Case</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Destination &amp; Type</th>
                  <th className="px-4 py-3">Appointment</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      Loading visa cases...
                    </td>
                  </tr>
                ) : cases.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      No visa cases found.
                    </td>
                  </tr>
                ) : (
                  cases.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold text-[#0A0060] whitespace-nowrap">
                        <div>{c.caseNumber}</div>
                        {c.applicationRef && (
                          <div className="text-[11px] font-normal text-slate-500">
                            Ref: {c.applicationRef}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{c.clientName}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.clientEmail || c.clientPhone || "—"}
                        </div>
                        {c.passportMasked && (
                          <div className="text-[11px] text-slate-400">
                            Passport: {c.passportMasked}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{c.destinationCountry}</div>
                        <div className="text-[11px] text-slate-500">{c.visaType}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {c.appointmentDate ? (
                          <div>
                            <div>{new Date(c.appointmentDate).toLocaleString()}</div>
                            {c.appointmentLocation && (
                              <div className="text-[11px] text-slate-400">{c.appointmentLocation}</div>
                            )}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {canManage && !c.isConsultRecord ? (
                          <select
                            value={c.stage}
                            onChange={(e) => handleStageChange(c, e.target.value)}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold"
                          >
                            {VISA_STAGES.map((st) => (
                              <option key={st.key} value={st.key}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold">
                            {c.stage.replace(/_/g, " ")}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            c.source === "CONSULT"
                              ? "bg-teal-50 text-teal-800"
                              : c.source === "WEBSITE"
                              ? "bg-blue-50 text-blue-700"
                              : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {c.sourceLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewCase(c)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
                            title="View details & history"
                          >
                            <Eye className="size-4" />
                          </button>
                          {canManage && !c.isConsultRecord && (
                            <button
                              type="button"
                              onClick={() => openEdit(c)}
                              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
                              title="Edit visa case"
                            >
                              <Edit3 className="size-4" />
                            </button>
                          )}
                          {canVoid && !c.isConsultRecord && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidTarget(c);
                                setVoidReason("");
                              }}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600"
                              title="Void visa case"
                            >
                              <Ban className="size-4" />
                            </button>
                          )}
                          {canDelete && !c.isConsultRecord && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(c)}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-700"
                              title="Delete visa case permanently"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Create / Edit Modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
            <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-[#0A0060]">
                  {editingCase ? `Edit ${editingCase.caseNumber}` : "Add Visa Case"}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100"
                >
                  <X className="size-5 text-slate-500" />
                </button>
              </div>

              <form onSubmit={handleSave} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Existing Customer (Optional)
                    </label>
                    <select
                      value={userId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setUserId(id);
                        const found = customers.find((x) => x.id === id);
                        if (found) {
                          setClientName(found.name);
                          setClientEmail(found.email);
                          setClientPhone(found.phone || "");
                        }
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white"
                    >
                      <option value="">-- Enter manually --</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.email})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Client Name *</label>
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Client Email</label>
                    <input
                      type="email"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Client Phone</label>
                    <input
                      type="text"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Destination Country *
                    </label>
                    <input
                      type="text"
                      required
                      value={destinationCountry}
                      onChange={(e) => setDestinationCountry(e.target.value)}
                      placeholder="e.g. United Kingdom, Canada, USA"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Visa Type *</label>
                    <select
                      value={visaTypePreset}
                      onChange={(e) => setVisaTypePreset(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white"
                    >
                      {VISA_TYPE_PRESETS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    {visaTypePreset === "Other" && (
                      <input
                        type="text"
                        value={customVisaType}
                        onChange={(e) => setCustomVisaType(e.target.value)}
                        placeholder="Type custom visa type"
                        className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Purpose</label>
                    <input
                      type="text"
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Planned Travel Start
                    </label>
                    <input
                      type="date"
                      value={plannedTravelStart}
                      onChange={(e) => setPlannedTravelStart(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Planned Travel End
                    </label>
                    <input
                      type="date"
                      value={plannedTravelEnd}
                      onChange={(e) => setPlannedTravelEnd(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Application / Ref No.
                    </label>
                    <input
                      type="text"
                      value={applicationRef}
                      onChange={(e) => setApplicationRef(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Appointment Date &amp; Time
                    </label>
                    <input
                      type="datetime-local"
                      value={appointmentDate}
                      onChange={(e) => setAppointmentDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Appointment Location
                    </label>
                    <input
                      type="text"
                      value={appointmentLocation}
                      onChange={(e) => setAppointmentLocation(e.target.value)}
                      placeholder="e.g. VFS Global Accra"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Embassy / Visa Centre
                    </label>
                    <input
                      type="text"
                      value={embassyOrCentre}
                      onChange={(e) => setEmbassyOrCentre(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Fee Paid ({feeCurrency})
                    </label>
                    <div className="flex gap-1.5">
                      <select
                        value={feeCurrency}
                        onChange={(e) => setFeeCurrency(e.target.value)}
                        className="rounded-xl border border-slate-200 px-2 py-2 bg-white"
                      >
                        {["GHS", "USD", "GBP", "EUR"].map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={feePaid}
                        onChange={(e) => setFeePaid(e.target.value)}
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-2"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Assigned Staff
                    </label>
                    <select
                      value={assignedStaffId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setAssignedStaffId(id);
                        const st = staffList.find((x) => x.id === id);
                        setAssignedStaffName(st ? st.name : "");
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white"
                    >
                      <option value="">-- Unassigned --</option>
                      {staffList.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.email})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Linked Invoice (Optional)
                    </label>
                    <select
                      value={linkedInvoiceId}
                      onChange={(e) => setLinkedInvoiceId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white"
                    >
                      <option value="">-- None --</option>
                      {invoices.map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.invoiceNumber} — {inv.customerName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Linked Receipt (Optional)
                    </label>
                    <select
                      value={linkedReceiptId}
                      onChange={(e) => setLinkedReceiptId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white"
                    >
                      <option value="">-- None --</option>
                      {receipts.map((rct) => (
                        <option key={rct.id} value={rct.id}>
                          {rct.receiptNumber} — {rct.customerName}
                        </option>
                      ))}
                    </select>
                  </div>
                  {!editingCase && (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Initial Stage</label>
                      <select
                        value={stage}
                        onChange={(e) => setStage(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white"
                      >
                        {VISA_STAGES.map((st) => (
                          <option key={st.key} value={st.key}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>

                <PrivateAttachmentsField
                  entityType="VISA_CASE"
                  entityId={editingCase?.id || "draft"}
                  value={attachments}
                  onChange={setAttachments}
                  label="Visa Documents (passport, photos, bank statements, letters — private bucket)"
                />

                <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#0A0060] px-5 py-2 font-bold text-white disabled:opacity-50"
                  >
                    {saving ? "Saving..." : editingCase ? "Save Changes" : "Create Visa Case"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* View Case & Stage History Modal */}
        {viewCase && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
              <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#0A0060]">
                    {viewCase.caseNumber} — {viewCase.clientName}
                  </h2>
                  <p className="text-slate-500">
                    {viewCase.destinationCountry} • {viewCase.visaType} • {viewCase.sourceLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewCase(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100"
                >
                  <X className="size-5 text-slate-500" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
                <div><strong>Email:</strong> {viewCase.clientEmail || "—"}</div>
                <div><strong>Phone:</strong> {viewCase.clientPhone || "—"}</div>
                <div><strong>Passport:</strong> {viewCase.passportMasked || "—"}</div>
                <div><strong>App Ref:</strong> {viewCase.applicationRef || "—"}</div>
                <div><strong>Embassy/Centre:</strong> {viewCase.embassyOrCentre || "—"}</div>
                <div><strong>Assigned Staff:</strong> {viewCase.assignedStaffName || "—"}</div>
              </div>

              {viewCase.notes && (
                <div>
                  <div className="font-bold text-slate-700 mb-1">Notes</div>
                  <p className="rounded-xl border border-slate-200 p-3 text-slate-700">{viewCase.notes}</p>
                </div>
              )}

              {viewCase.attachments?.length > 0 && (
                <PrivateAttachmentsField
                  entityType="VISA_CASE"
                  entityId={viewCase.id}
                  value={viewCase.attachments}
                  readOnly
                />
              )}

              <div className="space-y-2">
                <div className="font-bold text-slate-700 flex items-center gap-1.5">
                  <Clock className="size-4" />
                  <span>Stage History</span>
                </div>
                {viewCase.history.length === 0 ? (
                  <p className="text-slate-400">No stage transitions logged yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {viewCase.history.map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2"
                      >
                        <div>
                          <span className="font-semibold">
                            {h.fromStage ? `${h.fromStage} → ` : ""}
                            {h.toStage}
                          </span>
                          {h.note && <span className="text-slate-500"> · {h.note}</span>}
                        </div>
                        <div className="text-slate-400">
                          {h.changedByName || "Staff"} • {new Date(h.createdAt).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Void Modal */}
        {voidTarget && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
              <h3 className="text-base font-bold text-slate-900">
                Void Visa Case {voidTarget.caseNumber}
              </h3>
              <form onSubmit={handleVoid} className="space-y-4">
                <input
                  type="text"
                  required
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="Reason for voiding *"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setVoidTarget(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={voidSaving || !voidReason.trim()}
                    className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white"
                  >
                    {voidSaving ? "Voiding..." : "Confirm Void"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Delete Modal */}
        {deleteTarget && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
              <h3 className="text-base font-bold text-rose-700">
                Delete Visa Case {deleteTarget.caseNumber}?
              </h3>
              <p className="text-slate-600">
                This will permanently delete <strong>{deleteTarget.clientName}</strong>&apos;s visa case ({deleteTarget.destinationCountry} · {deleteTarget.visaType}), its stage history, and any private attached files. This action is logged in the Audit Log and cannot be undone.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    try {
                      setDeleting(true);
                      await adminApi.delete(`/visa-cases/${deleteTarget.id}`);
                      showToast(`Visa case ${deleteTarget.caseNumber} deleted.`);
                      setDeleteTarget(null);
                      await fetchAll();
                    } catch (err: any) {
                      showToast(err?.message || "Delete failed.", "error");
                    } finally {
                      setDeleting(false);
                    }
                  }}
                  className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white disabled:opacity-50"
                >
                  {deleting ? "Deleting..." : "Delete Permanently"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </RoleGuard>
  );
}
