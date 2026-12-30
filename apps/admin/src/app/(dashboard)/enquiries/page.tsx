"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus,
  LayoutGrid,
  List,
  RefreshCw,
  FileText,
  Download,
  Send,
  ArrowRightCircle,
  Trash2,
  Edit2,
  Clock,
  AlertCircle,
  X,
  History,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import { ADMIN_CONFIG, sanitizeApiUrl } from "@/lib/config";
import { getAdminSession } from "@/lib/auth";
import { useRole } from "@/lib/roles";
import {
  QuickFormModal,
  StepWizardModal,
  FormLabel,
  SearchableSelectWithCreate,
} from "@/components/CrmFormModals";

const STAGES = [
  { id: "NEW", label: "New", color: "bg-slate-100 text-slate-800" },
  { id: "CONTACTED", label: "Contacted", color: "bg-blue-100 text-blue-800" },
  { id: "QUOTATION_SENT", label: "Quotation Sent", color: "bg-indigo-100 text-indigo-800" },
  { id: "CONFIRMED", label: "Confirmed", color: "bg-amber-100 text-amber-800" },
  { id: "CLOSED_DEALS", label: "Closed Deals", color: "bg-emerald-100 text-emerald-800" },
  { id: "LOST", label: "Lost", color: "bg-rose-100 text-rose-800" },
];

const stageLabel = (raw?: string | null) =>
  STAGES.find((s) => s.id === raw)?.label || String(raw || "New").replace(/_/g, " ");

const LOST_REASONS = [
  "Price too high",
  "No response",
  "Chose another agency",
  "Visa refused",
  "Changed plans",
  "Other",
];

function authHeader(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token = getAdminSession()?.token || localStorage.getItem("dellics_admin_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function EnquiriesPage() {
  const { checkPermission } = useRole();
  const canManage = checkPermission("crm.enquiries.manage");
  const canDelete = checkPermission("crm.enquiries.delete");

  const [view, setView] = useState<"BOARD" | "LIST">("BOARD");
  const [tab, setTab] = useState<"ALL" | "MINE" | "FOLLOWUP">("ALL");
  const [serviceFilter, setServiceFilter] = useState("ALL");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [staffFilter, setStaffFilter] = useState("");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  // Quick New/Edit Enquiry modal + inline Add Customer
  const [enqModalOpen, setEnqModalOpen] = useState(false);
  const [editingEnqId, setEditingEnqId] = useState<string | null>(null);
  const [enqCustomerId, setEnqCustomerId] = useState("");
  const [enqName, setEnqName] = useState("");
  const [enqEmail, setEnqEmail] = useState("");
  const [enqPhone, setEnqPhone] = useState("");
  const [enqService, setEnqService] = useState("flight");
  const [enqBusiness, setEnqBusiness] = useState("TRAVELS");
  const [enqDest, setEnqDest] = useState("");
  const [enqDates, setEnqDates] = useState("");
  const [enqPeople, setEnqPeople] = useState("1");
  const [enqValue, setEnqValue] = useState("");
  const [enqSource, setEnqSource] = useState("WHATSAPP");
  const [enqStaff, setEnqStaff] = useState("");
  const [enqFollowup, setEnqFollowup] = useState("");
  const [enqNotes, setEnqNotes] = useState("");

  // Wizard: New Enquiry with Quotation
  const [wizOpen, setWizOpen] = useState(false);
  const [wizStep, setWizStep] = useState(0);
  const [wizDesc, setWizDesc] = useState("");
  const [wizPrice, setWizPrice] = useState("");

  // Inline Quick Add Customer
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [qcName, setQcName] = useState("");
  const [qcEmail, setQcEmail] = useState("");
  const [qcPhone, setQcPhone] = useState("");

  // Quotation modal
  const [quoteEnq, setQuoteEnq] = useState<any>(null);
  const [qDesc, setQDesc] = useState("");
  const [qType, setQType] = useState("FLIGHT");
  const [qQty, setQQty] = useState("1");
  const [qPrice, setQPrice] = useState("");
  const [qValid, setQValid] = useState("");

  // Lost modal & History modal & Convert modal
  const [lostTarget, setLostTarget] = useState<any>(null);
  const [lostReason, setLostReason] = useState("Price too high");
  const [lostNote, setLostNote] = useState("");
  const [historyTarget, setHistoryTarget] = useState<any>(null);
  const [convertTarget, setConvertTarget] = useState<any>(null);
  const [convCost, setConvCost] = useState("");
  const [convSupplier, setConvSupplier] = useState("");
  const [convPaid, setConvPaid] = useState(true);

  const [staffOptions, setStaffOptions] = useState<Array<{ id: string; name: string; email: string }>>([]);
  const [followupTarget, setFollowupTarget] = useState<any>(null);
  const [followupStageAfter, setFollowupStageAfter] = useState<string | null>(null);
  const [followupDt, setFollowupDt] = useState("");
  const [followupNote, setFollowupNote] = useState("");

  const notify = (type: "success" | "error", text: string) => setToast({ type, text });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set("tab", tab);
      if (serviceFilter !== "ALL") qs.set("service", serviceFilter);
      if (sourceFilter !== "ALL") qs.set("source", sourceFilter);
      if (staffFilter.trim()) qs.set("staff", staffFilter.trim());
      if (search.trim()) qs.set("search", search.trim());
      const [eRes, cRes, sRes] = await Promise.all([
        adminApi.get<{ data: any }>(`/crm/enquiries?${qs.toString()}`),
        adminApi.get<{ customers: any[] }>("/crm/customers?limit=100").catch(() => ({ customers: [] })),
        adminApi.get<{ data: any[] }>("/crm/enquiries/staff-options").catch(() => ({ data: [] })),
      ]);
      setData(eRes?.data || null);
      setCustomers(Array.isArray((cRes as any)?.customers) ? (cRes as any).customers : Array.isArray((cRes as any)?.data) ? (cRes as any).data : []);
      setStaffOptions(Array.isArray(sRes?.data) ? sRes.data : []);
    } catch (err: any) {
      notify("error", err?.message || "Failed to load enquiries.");
    } finally {
      setLoading(false);
    }
  }, [tab, serviceFilter, sourceFilter, staffFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  const openFollowupPrompt = (item: any, targetStage?: string) => {
    setFollowupTarget(item);
    setFollowupStageAfter(targetStage || null);
    const d = item.next_followup ? new Date(item.next_followup) : new Date(Date.now() + 2 * 86400000);
    const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setFollowupDt(localIso);
    setFollowupNote(item.followup_note || "");
  };

  const handleStageSelect = (item: any, nextStage: string) => {
    if (!nextStage || nextStage === item.displayStage) return;
    if (nextStage === "LOST") {
      setLostTarget(item);
      return;
    }
    if (nextStage === "QUOTATION_SENT") {
      openFollowupPrompt(item, "QUOTATION_SENT");
      return;
    }
    moveStage(item.id, nextStage);
  };

  const assignStaff = async (leadId: string, assignedAgent: string) => {
    try {
      await adminApi.patch(`/crm/enquiries/${leadId}/assign`, { assignedAgent });
      notify("success", assignedAgent ? `Assigned to ${assignedAgent}.` : "Unassigned.");
      load();
    } catch (err: any) {
      notify("error", err?.message || "Could not assign staff.");
    }
  };

  const moveStage = async (leadId: string, stage: string, reason?: string) => {
    try {
      await adminApi.patch(`/crm/enquiries/${leadId}/stage`, { stage, lostReason: reason });
      notify("success", `Moved to ${stageLabel(stage)}.`);
      load();
    } catch (err: any) {
      notify("error", err?.message || "Could not move enquiry.");
    }
  };

  const downloadQuotePdf = async (quoteId: string, quoteNumber: string) => {
    const apiBase = sanitizeApiUrl(ADMIN_CONFIG.apiUrl);
    const res = await fetch(`${apiBase}/crm/quotations/${quoteId}/pdf`, { headers: authHeader() });
    if (!res.ok) return notify("error", "Failed to download quotation PDF.");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${quoteNumber}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Enquiry Pipeline</h1>
          <p className="text-xs text-slate-500 mt-1">
            Track travel &amp; study enquiries from New to Quotation Sent, Confirmed, and Closed Deals.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingEnqId(null);
                  setEnqCustomerId("");
                  setEnqName("");
                  setEnqEmail("");
                  setEnqPhone("");
                  setEnqDest("");
                  setEnqValue("");
                  setEnqModalOpen(true);
                }}
                className="px-4 py-2 bg-indigo-600 text-white font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="size-3.5" /> New Enquiry
              </button>
              <button
                type="button"
                onClick={() => {
                  setWizStep(0);
                  setEnqName("");
                  setEnqEmail("");
                  setWizDesc("");
                  setWizPrice("");
                  setWizOpen(true);
                }}
                className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="size-3.5" /> Enquiry + Quotation Wizard
              </button>
            </>
          )}
          <button type="button" onClick={load} className="px-3 py-2 border border-slate-200 bg-white rounded-xl font-bold inline-flex items-center gap-1 cursor-pointer">
            <RefreshCw className="size-3.5" /> Refresh
          </button>
        </div>
      </div>

      {toast && (
        <div className={`p-3 rounded-xl font-semibold flex items-center justify-between ${toast.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-800 border border-rose-200"}`}>
          <span>{toast.text}</span>
          <button onClick={() => setToast(null)} className="cursor-pointer"><X className="size-4" /></button>
        </div>
      )}

      {/* Stage KPIs & Conversion Rate */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {STAGES.map((st) => (
            <div key={st.id} className="p-3 rounded-2xl bg-white border border-slate-200">
              <div className="text-[10px] font-bold text-slate-500 uppercase">{st.label}</div>
              <div className="text-lg font-extrabold text-slate-900 mt-0.5">{data.stageCounts?.[st.id] || 0}</div>
              <div className="text-[10px] text-slate-500">GHS {Number(data.stageValues?.[st.id] || 0).toFixed(0)}</div>
            </div>
          ))}
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
            <div className="text-[10px] font-bold text-emerald-800 uppercase">Conversion Rate</div>
            <div className="text-lg font-extrabold text-emerald-900 mt-0.5">{data.conversionRate || 0}%</div>
            <div className="text-[10px] text-emerald-700">{data.total || 0} total</div>
          </div>
        </div>
      )}

      {/* Tabs + Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(["ALL", "MINE", "FOLLOWUP"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${tab === t ? "bg-[#0A0060] text-white" : "bg-slate-100 text-slate-600"}`}
            >
              {t === "ALL" ? "All" : t === "MINE" ? "Assigned to me" : "Needs follow-up"}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="px-3 py-1.5 border border-slate-200 rounded-xl w-40" />
          <input value={staffFilter} onChange={(e) => setStaffFilter(e.target.value)} placeholder="Staff..." className="px-3 py-1.5 border border-slate-200 rounded-xl w-28" />
          <select value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-xl bg-white">
            <option value="ALL">All Services</option>
            <option value="flight">Flights</option>
            <option value="hotel">Hotels</option>
            <option value="tour">Tours</option>
            <option value="visa">Visas</option>
            <option value="study">Study Abroad</option>
          </select>
          <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-xl bg-white">
            <option value="ALL">All Sources</option>
            <option value="WHATSAPP">WhatsApp</option>
            <option value="PHONE_CALL">Phone</option>
            <option value="WALK_IN">Walk-in</option>
            <option value="SOCIAL_MEDIA">Social Media</option>
            <option value="REFERRAL">Referral</option>
          </select>
          <div className="flex border border-slate-200 rounded-xl overflow-hidden">
            <button type="button" onClick={() => setView("BOARD")} className={`px-2.5 py-1.5 ${view === "BOARD" ? "bg-indigo-600 text-white" : "bg-white text-slate-600"}`}><LayoutGrid className="size-3.5" /></button>
            <button type="button" onClick={() => setView("LIST")} className={`px-2.5 py-1.5 ${view === "LIST" ? "bg-indigo-600 text-white" : "bg-white text-slate-600"}`}><List className="size-3.5" /></button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-400">Loading Enquiry Pipeline...</div>
      ) : view === "BOARD" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {STAGES.map((st) => {
            const items = data?.board?.[st.id] || [];
            return (
              <div
                key={st.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (!dragId || !canManage) return;
                  const card = (data?.items || []).find((x: any) => x.id === dragId);
                  if (!card || card.displayStage === st.id) return;
                  if (st.id === "LOST") {
                    setLostTarget(card);
                  } else {
                    moveStage(dragId, st.id);
                  }
                  setDragId(null);
                }}
                className="bg-slate-50 rounded-2xl border border-slate-200 p-3 min-h-[320px] space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${st.color}`}>{st.label}</span>
                  <span className="text-[11px] font-bold text-slate-500">{items.length}</span>
                </div>

                {items.length === 0 ? (
                  <div className="py-8 text-center text-[11px] text-slate-400">No enquiries</div>
                ) : (
                  items.map((item: any) => (
                    <div
                      key={item.id}
                      draggable={canManage}
                      onDragStart={() => setDragId(item.id)}
                      className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-1">
                        <div className="font-bold text-slate-900">{item.contact_name || item.user?.name || "Enquiry"}</div>
                        <span className="text-[10px] text-slate-400 inline-flex items-center gap-0.5 shrink-0">
                          <Clock className="size-2.5" /> {item.daysInStage}d
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.interest || "Service"} {item.destination ? `· ${item.destination}` : ""}
                      </div>
                      {item.estimated_value > 0 && (
                        <div className="font-bold text-[#0A0060]">{item.currency} {Number(item.estimated_value).toFixed(2)}</div>
                      )}
                      {item.followupDue && (
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                          <AlertCircle className="size-3" /> Follow-up due
                        </div>
                      )}
                      {item.next_followup && (
                        <div className="text-[10px] text-slate-500">
                          Follow-up: {new Date(item.next_followup).toLocaleString()}
                          {item.followup_note ? ` — ${item.followup_note}` : ""}
                        </div>
                      )}
                      {canManage && (
                        <div className="grid grid-cols-2 gap-1 pt-0.5">
                          <select
                            aria-label="Move to stage"
                            value={item.displayStage}
                            onChange={(e) => handleStageSelect(item, e.target.value)}
                            className="px-1.5 py-1 border border-slate-200 rounded text-[10px] bg-slate-50 font-semibold text-slate-700"
                          >
                            {STAGES.map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </select>
                          <select
                            aria-label="Assign staff"
                            value={item.assigned_agent || ""}
                            onChange={(e) => assignStaff(item.id, e.target.value)}
                            className="px-1.5 py-1 border border-slate-200 rounded text-[10px] bg-slate-50 font-semibold text-slate-700"
                          >
                            <option value="">Assign staff...</option>
                            {staffOptions.map((st) => (
                              <option key={st.id} value={st.name}>{st.name}</option>
                            ))}
                          </select>
                        </div>
                      )}
                      {(item.quotations || []).length > 0 && (
                        <div className="space-y-1 pt-1 border-t border-slate-100">
                          {item.quotations.slice(0, 2).map((q: any) => (
                            <div key={q.id} className="flex items-center justify-between text-[10px] bg-indigo-50 px-2 py-1 rounded">
                              <span className="font-bold text-indigo-900">{q.quote_number}</span>
                              <div className="flex items-center gap-1.5">
                                <button type="button" onClick={() => downloadQuotePdf(q.id, q.quote_number)} className="text-indigo-700 cursor-pointer" title="Download PDF"><Download className="size-3" /></button>
                                {canManage && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await adminApi.post(`/crm/quotations/${q.id}/email`, {});
                                        notify("success", "Quotation emailed.");
                                        openFollowupPrompt(item);
                                        load();
                                      } catch (err: any) {
                                        notify("error", err?.message || "Failed to email quotation.");
                                      }
                                    }}
                                    className="text-emerald-700 cursor-pointer"
                                    title="Email Quotation"
                                  >
                                    <Send className="size-3" />
                                  </button>
                                )}
                                {canDelete && q.status !== "ACCEPTED" && !item.won_booking_id && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!confirm(`Delete quotation ${q.quote_number}?`)) return;
                                      try {
                                        await adminApi.delete(`/crm/quotations/${q.id}`);
                                        notify("success", "Quotation deleted.");
                                        load();
                                      } catch (err: any) {
                                        notify("error", err?.message || "Could not delete quotation.");
                                      }
                                    }}
                                    className="text-rose-600 cursor-pointer"
                                    title="Delete Quotation"
                                  >
                                    <Trash2 className="size-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-100">
                        <button type="button" onClick={() => setHistoryTarget(item)} className="px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-semibold cursor-pointer inline-flex items-center gap-0.5">
                          <History className="size-2.5" /> Details
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openFollowupPrompt(item)}
                              className="px-1.5 py-0.5 bg-amber-50 text-amber-800 rounded text-[10px] font-semibold cursor-pointer"
                              title="Edit follow-up date"
                            >
                              Follow-up
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEnqId(item.id);
                                setEnqName(item.contact_name || item.user?.name || "");
                                setEnqEmail(item.contact_email || item.user?.email || "");
                                setEnqPhone(item.contact_phone || item.user?.phone || "");
                                setEnqService(item.interest || "flight");
                                setEnqDest(item.destination || "");
                                setEnqValue(item.estimated_value ? String(item.estimated_value) : "");
                                setEnqStaff(item.assigned_agent || "");
                                setEnqFollowup(item.next_followup ? String(item.next_followup).slice(0, 10) : "");
                                setEnqNotes(item.notes || "");
                                setEnqModalOpen(true);
                              }}
                              className="px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-semibold cursor-pointer"
                            >
                              <Edit2 className="size-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setQuoteEnq(item);
                                setQDesc(item.destination ? `${item.interest || "Travel"} — ${item.destination}` : "");
                                setQPrice(item.estimated_value ? String(item.estimated_value) : "");
                              }}
                              className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 rounded text-[10px] font-bold cursor-pointer"
                            >
                              + Quote
                            </button>
                            {!item.won_booking_id && (
                              <button
                                type="button"
                                onClick={() => {
                                  setConvertTarget(item);
                                  setConvCost("");
                                  setConvSupplier("");
                                  setConvPaid(true);
                                }}
                                className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 rounded text-[10px] font-bold cursor-pointer inline-flex items-center gap-0.5"
                              >
                                <ArrowRightCircle className="size-2.5" /> Book
                              </button>
                            )}
                          </>
                        )}
                        {canDelete && !item.won_booking_id && (
                          <button
                            type="button"
                            onClick={async () => {
                              const qCount = (item.quotations || []).length;
                              const msg = qCount > 0
                                ? `Delete enquiry "${item.contact_name}" and its ${qCount} unaccepted quotation(s)?`
                                : `Are you sure you want to delete enquiry "${item.contact_name}"?`;
                              if (!confirm(msg)) return;
                              try {
                                await adminApi.delete(`/crm/enquiries/${item.id}`);
                                notify("success", "Enquiry deleted.");
                                load();
                              } catch (err: any) {
                                notify("error", err?.message || "Could not delete enquiry.");
                              }
                            }}
                            className="px-1.5 py-0.5 bg-rose-50 text-rose-600 rounded text-[10px] cursor-pointer ml-auto"
                            title="Delete Enquiry"
                          >
                            <Trash2 className="size-2.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left min-w-[880px]">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Service / Dest</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Value</th>
                <th className="px-4 py-3">Staff</th>
                <th className="px-4 py-3">Days</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.items || []).map((item: any) => (
                <tr key={item.id}>
                  <td className="px-4 py-2.5 font-bold">
                    {item.contact_name || item.user?.name}
                    {item.followupDue && (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px]">Follow-up due</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">{item.interest} {item.destination ? `· ${item.destination}` : ""}</td>
                  <td className="px-4 py-2.5 font-semibold">
                    {canManage ? (
                      <select
                        value={item.displayStage}
                        onChange={(e) => handleStageSelect(item, e.target.value)}
                        className="px-2 py-1 border border-slate-200 rounded-lg text-[11px] bg-white font-semibold"
                      >
                        {STAGES.map((s) => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                    ) : (
                      stageLabel(item.displayStage)
                    )}
                  </td>
                  <td className="px-4 py-2.5">{item.currency} {Number(item.estimated_value || 0).toFixed(2)}</td>
                  <td className="px-4 py-2.5">
                    {canManage ? (
                      <select
                        value={item.assigned_agent || ""}
                        onChange={(e) => assignStaff(item.id, e.target.value)}
                        className="px-2 py-1 border border-slate-200 rounded-lg text-[11px] bg-white"
                      >
                        <option value="">Unassigned</option>
                        {staffOptions.map((st) => (
                          <option key={st.id} value={st.name}>{st.name}</option>
                        ))}
                      </select>
                    ) : (
                      item.assigned_agent || "Unassigned"
                    )}
                  </td>
                  <td className="px-4 py-2.5">{item.daysInStage}d</td>
                  <td className="px-4 py-2.5 text-right space-x-1">
                    <button type="button" onClick={() => setHistoryTarget(item)} className="px-2 py-1 bg-slate-100 rounded text-[11px] font-semibold">Details</button>
                    {canDelete && !item.won_booking_id && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirm(`Delete enquiry "${item.contact_name}"?`)) return;
                          try {
                            await adminApi.delete(`/crm/enquiries/${item.id}`);
                            notify("success", "Enquiry deleted.");
                            load();
                          } catch (err: any) {
                            notify("error", err?.message || "Could not delete enquiry.");
                          }
                        }}
                        className="px-2 py-1 bg-rose-50 text-rose-600 rounded text-[11px] font-semibold"
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Quick New/Edit Enquiry Modal */}
      <QuickFormModal
        open={enqModalOpen}
        title={editingEnqId ? "Edit Enquiry" : "New Enquiry"}
        description="Log a travel or study enquiry and link or create the customer."
        onClose={() => setEnqModalOpen(false)}
        onSubmit={async (e) => {
          e.preventDefault();
          const payload = {
            userId: enqCustomerId || undefined,
            contactName: enqName,
            contactEmail: enqEmail,
            contactPhone: enqPhone,
            interest: enqService,
            business: enqBusiness,
            destination: enqDest,
            travelDates: enqDates,
            peopleCount: Number(enqPeople) || 1,
            estimatedValue: enqValue ? Number(enqValue) : undefined,
            source: enqSource,
            assignedAgent: enqStaff,
            nextFollowup: enqFollowup || undefined,
            notes: enqNotes,
          };
          if (editingEnqId) {
            await adminApi.patch(`/crm/pipeline/${editingEnqId}/details`, payload);
            notify("success", "Enquiry updated.");
          } else {
            await adminApi.post("/crm/enquiries", payload);
            notify("success", "Enquiry created.");
          }
          setEnqModalOpen(false);
          load();
        }}
        submitLabel={editingEnqId ? "Update Enquiry" : "Save Enquiry"}
      >
        <SearchableSelectWithCreate
          label="Existing Customer (Optional)"
          placeholder="Search customers by name or email..."
          emptyLabel="No customers found"
          addNewLabel="+ Add new customer"
          options={customers.map((c) => ({ id: c.id, label: c.name || c.email, sublabel: c.email }))}
          value={enqCustomerId}
          onChange={(id) => {
            setEnqCustomerId(id);
            const c = customers.find((x) => x.id === id);
            if (c) {
              setEnqName(c.name || "");
              setEnqEmail(c.email || "");
              setEnqPhone(c.phone || "");
            }
          }}
          onAddNew={(q) => {
            setQcName(q);
            setQuickCustOpen(true);
          }}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <FormLabel label="Customer Name" required />
            <input required value={enqName} onChange={(e) => setEnqName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <FormLabel label="Email" />
            <input type="email" value={enqEmail} onChange={(e) => setEnqEmail(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <FormLabel label="Phone" />
            <input value={enqPhone} onChange={(e) => setEnqPhone(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <FormLabel label="Service Wanted" required />
            <input required value={enqService} onChange={(e) => setEnqService(e.target.value)} placeholder="flight, hotel, visa, study..." className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <FormLabel label="Destination" />
            <input value={enqDest} onChange={(e) => setEnqDest(e.target.value)} placeholder="e.g. London, Dubai" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <FormLabel label="Estimated Value (GHS)" />
            <input type="number" step="0.01" value={enqValue} onChange={(e) => setEnqValue(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <FormLabel label="Source" />
            <select value={enqSource} onChange={(e) => setEnqSource(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
              <option value="WHATSAPP">WhatsApp</option>
              <option value="PHONE_CALL">Phone</option>
              <option value="WALK_IN">Walk-in</option>
              <option value="SOCIAL_MEDIA">Facebook / Instagram</option>
              <option value="REFERRAL">Referral</option>
              <option value="MANUAL_ADMIN">Other</option>
            </select>
          </div>
          <div>
            <FormLabel label="Assigned to" />
            <select value={enqStaff} onChange={(e) => setEnqStaff(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
              <option value="">Unassigned</option>
              {staffOptions.map((st) => (
                <option key={st.id} value={st.name}>{st.name} ({st.email})</option>
              ))}
            </select>
          </div>
          <div>
            <FormLabel label="Next Follow-up Date &amp; Time" />
            <input type="datetime-local" value={enqFollowup} onChange={(e) => setEnqFollowup(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
        </div>
      </QuickFormModal>

      {/* Inline Quick Add Customer */}
      <QuickFormModal
        open={quickCustOpen}
        title="Add New Customer"
        description="Creates a customer profile and selects it immediately."
        onClose={() => setQuickCustOpen(false)}
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await adminApi.post<{ data: any }>("/crm/customers", { name: qcName, email: qcEmail, phone: qcPhone });
          if (res?.data) {
            setCustomers((prev) => [res.data, ...prev]);
            setEnqCustomerId(res.data.id);
            setEnqName(res.data.name || "");
            setEnqEmail(res.data.email || "");
            setEnqPhone(res.data.phone || "");
          }
          setQuickCustOpen(false);
          notify("success", "Customer added.");
        }}
        submitLabel="Create Customer"
      >
        <div>
          <FormLabel label="Full Name" required />
          <input required value={qcName} onChange={(e) => setQcName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        </div>
        <div>
          <FormLabel label="Email" required />
          <input required type="email" value={qcEmail} onChange={(e) => setQcEmail(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        </div>
        <div>
          <FormLabel label="Phone" />
          <input value={qcPhone} onChange={(e) => setQcPhone(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        </div>
      </QuickFormModal>

      {/* Add Quotation Modal */}
      <QuickFormModal
        open={Boolean(quoteEnq)}
        title={`Add Quotation: ${quoteEnq?.contact_name || ""}`}
        description="Generates a Quotation PDF and moves the enquiry to Quotation Sent."
        onClose={() => setQuoteEnq(null)}
        onSubmit={async (e) => {
          e.preventDefault();
          await adminApi.post(`/crm/enquiries/${quoteEnq.id}/quotations`, {
            validUntil: qValid || undefined,
            items: [{ itemType: qType, description: qDesc, quantity: Number(qQty) || 1, unitPrice: Number(qPrice) || 0 }],
          });
          notify("success", "Quotation created.");
          setQuoteEnq(null);
          load();
        }}
        submitLabel="Create Quotation"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <FormLabel label="Item Type" required />
            <select value={qType} onChange={(e) => setQType(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
              <option value="FLIGHT">Flight</option>
              <option value="HOTEL">Hotel</option>
              <option value="TOUR">Tour</option>
              <option value="VISA">Visa Service</option>
              <option value="STUDY_ABROAD">Study Abroad</option>
            </select>
          </div>
          <div>
            <FormLabel label="Valid Until" />
            <input type="date" value={qValid} onChange={(e) => setQValid(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
        </div>
        <div>
          <FormLabel label="Description" required />
          <input required value={qDesc} onChange={(e) => setQDesc(e.target.value)} placeholder="e.g. ACC-LHR return flight" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <FormLabel label="Quantity" required />
            <input required type="number" min="1" value={qQty} onChange={(e) => setQQty(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <FormLabel label="Unit Price (GHS)" required />
            <input required type="number" step="0.01" min="0" value={qPrice} onChange={(e) => setQPrice(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
        </div>
      </QuickFormModal>

      {/* Convert to Booking Modal */}
      <QuickFormModal
        open={Boolean(convertTarget)}
        title={`Convert to Booking: ${convertTarget?.contact_name || ""}`}
        description="Creates a Booking without retyping customer details."
        onClose={() => setConvertTarget(null)}
        onSubmit={async (e) => {
          e.preventDefault();
          await adminApi.post(`/crm/enquiries/${convertTarget.id}/convert-booking`, {
            costAmount: convCost ? Number(convCost) : undefined,
            supplierName: convSupplier || undefined,
            markPaid: convPaid,
          });
          notify("success", convPaid ? "Converted to Paid Booking (counted in Sales & Profit)." : "Converted to Confirmed Booking.");
          setConvertTarget(null);
          load();
        }}
        submitLabel="Convert to Booking"
      >
        <div>
          <FormLabel label="Supplier Cost (GHS, Optional)" />
          <input type="number" step="0.01" value={convCost} onChange={(e) => setConvCost(e.target.value)} placeholder="Leave blank if cost not known yet" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        </div>
        <div>
          <FormLabel label="Supplier Name" />
          <input value={convSupplier} onChange={(e) => setConvSupplier(e.target.value)} placeholder="e.g. Amadeus / British Airways" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        </div>
        <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
          <input type="checkbox" checked={convPaid} onChange={(e) => setConvPaid(e.target.checked)} />
          Mark booking as Paid (Closed Deal) immediately
        </label>
      </QuickFormModal>

      {/* Lost Reason Modal */}
      <QuickFormModal
        open={Boolean(lostTarget)}
        title="Mark Enquiry as Lost"
        description="Select why this enquiry was lost."
        onClose={() => setLostTarget(null)}
        onSubmit={async (e) => {
          e.preventDefault();
          await moveStage(lostTarget.id, "LOST", lostNote ? `${lostReason}: ${lostNote}` : lostReason);
          setLostTarget(null);
          setLostNote("");
        }}
        submitLabel="Confirm Lost"
      >
        <div>
          <FormLabel label="Lost Reason" required />
          <select value={lostReason} onChange={(e) => setLostReason(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
            {LOST_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div>
          <FormLabel label="Note" />
          <input value={lostNote} onChange={(e) => setLostNote(e.target.value)} placeholder="Optional details..." className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        </div>
      </QuickFormModal>

      {/* Stage History & Detail Modal */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-bold text-sm">Enquiry Details &amp; History: {historyTarget.contact_name}</h3>
              <button onClick={() => setHistoryTarget(null)}><X className="size-4" /></button>
            </div>
            {canManage && (
              <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <FormLabel label="Move to stage" />
                  <select
                    value={historyTarget.displayStage}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHistoryTarget(null);
                      handleStageSelect(historyTarget, val);
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-xs font-semibold"
                  >
                    {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>
                <div>
                  <FormLabel label="Assigned to" />
                  <select
                    value={historyTarget.assigned_agent || ""}
                    onChange={(e) => {
                      assignStaff(historyTarget.id, e.target.value);
                      setHistoryTarget(null);
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-xs font-semibold"
                  >
                    <option value="">Unassigned</option>
                    {staffOptions.map((st) => <option key={st.id} value={st.name}>{st.name}</option>)}
                  </select>
                </div>
              </div>
            )}
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {(historyTarget.stage_history || []).map((h: any) => (
                <div key={h.id} className="p-2.5 rounded-xl bg-slate-50">
                  <div className="font-bold">
                    {h.from_stage ? `${stageLabel(h.from_stage)} → ${stageLabel(h.to_stage)}` : stageLabel(h.to_stage)}
                  </div>
                  <div className="text-[11px] text-slate-500">{h.moved_by || "System"} · {new Date(h.created_at).toLocaleString()}</div>
                  {h.note && <div className="text-[11px] text-slate-700 mt-0.5">{h.note}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Follow-up Date/Time Modal */}
      <QuickFormModal
        open={Boolean(followupTarget)}
        title={`Schedule Follow-up: ${followupTarget?.contact_name || ""}`}
        description={followupStageAfter ? `Set a follow-up reminder before moving to ${stageLabel(followupStageAfter)}.` : "Update the next follow-up date and time."}
        onClose={() => { setFollowupTarget(null); setFollowupStageAfter(null); }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (followupStageAfter) {
            await adminApi.patch(`/crm/enquiries/${followupTarget.id}/stage`, {
              stage: followupStageAfter,
              nextFollowup: followupDt || null,
              followupNote,
            });
            notify("success", `Moved to ${stageLabel(followupStageAfter)} with follow-up reminder.`);
          } else {
            await adminApi.patch(`/crm/enquiries/${followupTarget.id}/followup`, {
              nextFollowup: followupDt || null,
              followupNote,
            });
            notify("success", "Follow-up date updated.");
          }
          setFollowupTarget(null);
          setFollowupStageAfter(null);
          load();
        }}
        submitLabel="Save Follow-up"
      >
        <div>
          <FormLabel label="Follow-up Date &amp; Time" required />
          <input required type="datetime-local" value={followupDt} onChange={(e) => setFollowupDt(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        </div>
        <div>
          <FormLabel label="Follow-up Note" />
          <input value={followupNote} onChange={(e) => setFollowupNote(e.target.value)} placeholder="e.g. Call to confirm ticket fare" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        </div>
      </QuickFormModal>

      {/* Multi-step Wizard: New Enquiry with Quotation */}
      <StepWizardModal
        open={wizOpen}
        title="New Enquiry with Quotation"
        description="Step-by-step enquiry & quotation builder."
        steps={[
          { id: "cust", label: "Customer & Trip" },
          { id: "quote", label: "Quotation Item" },
          { id: "review", label: "Review" },
        ]}
        currentStep={wizStep}
        onStepChange={setWizStep}
        onClose={() => setWizOpen(false)}
        canContinue={wizStep === 0 ? Boolean(enqName.trim()) : wizStep === 1 ? Boolean(wizDesc.trim() && wizPrice) : true}
        onSubmit={async () => {
          await adminApi.post("/crm/enquiries", {
            contactName: enqName,
            contactEmail: enqEmail,
            contactPhone: enqPhone,
            interest: enqService,
            destination: enqDest,
            quotationItems: [{ itemType: "FLIGHT", description: wizDesc, quantity: 1, unitPrice: Number(wizPrice) || 0 }],
          });
          notify("success", "Enquiry & quotation created.");
          setWizOpen(false);
          load();
        }}
        submitLabel="Create Enquiry & Quotation"
      >
        {wizStep === 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><FormLabel label="Customer Name" required /><input value={enqName} onChange={(e) => setEnqName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            <div><FormLabel label="Email" /><input type="email" value={enqEmail} onChange={(e) => setEnqEmail(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            <div><FormLabel label="Service" /><input value={enqService} onChange={(e) => setEnqService(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            <div><FormLabel label="Destination" /><input value={enqDest} onChange={(e) => setEnqDest(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
          </div>
        )}
        {wizStep === 1 && (
          <div className="space-y-3">
            <div><FormLabel label="Quotation Line Description" required /><input value={wizDesc} onChange={(e) => setWizDesc(e.target.value)} placeholder="e.g. Return flight ACC–DXB" className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            <div><FormLabel label="Amount (GHS)" required /><input type="number" step="0.01" value={wizPrice} onChange={(e) => setWizPrice(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
          </div>
        )}
        {wizStep === 2 && (
          <div className="p-4 rounded-2xl bg-slate-50 space-y-1.5">
            <div>Customer: <strong>{enqName}</strong> ({enqEmail || "No email"})</div>
            <div>Service: <strong>{enqService}</strong> · Destination: <strong>{enqDest || "—"}</strong></div>
            <div>Quotation: <strong>{wizDesc}</strong> — <strong>GHS {Number(wizPrice || 0).toFixed(2)}</strong></div>
          </div>
        )}
      </StepWizardModal>
    </div>
  );
}
