"use client";

import { RoleGuard } from "@/components/role-guard";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Target,
  RefreshCw,
  DollarSign,
  ExternalLink,
  Filter,
  ChevronRight,
  Calendar,
  User,
  CheckCircle2,
  Plus,
  UserPlus,
  Ban,
  Trash2,
  X,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import { useRole } from "@/lib/roles";
import {
  PrivateAttachmentsField,
  PrivateAttachmentMeta,
} from "@/components/private-attachments-field";

interface PipelineLead {
  id: string;
  stage: string;
  source: string;
  source_channel?: string | null;
  source_type?: string | null;
  created_by_name?: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  interest?: string | null;
  attachments?: PrivateAttachmentMeta[];
  estimated_value: number | null;
  currency: string;
  notes: string | null;
  next_followup: string | null;
  assigned_agent: string | null;
  created_at: string;
  user?: { id: string; name: string; email: string; phone: string | null; membership_tier: string } | null;
  inquiry?: { name: string; email: string; message: string } | null;
}

const PIPELINE_STAGES = ["NEW", "CONTACTED", "QUALIFIED", "PROPOSAL_SENT", "NEGOTIATING", "WON", "LOST", "DORMANT"] as const;

const STAGE_CONFIG: Record<string, { label: string; color: string; borderColor: string; dotColor: string }> = {
  NEW: { label: "New", color: "bg-amber-50", borderColor: "border-t-amber-400", dotColor: "bg-amber-400" },
  CONTACTED: { label: "Contacted", color: "bg-sky-50", borderColor: "border-t-sky-400", dotColor: "bg-sky-400" },
  QUALIFIED: { label: "Qualified", color: "bg-violet-50", borderColor: "border-t-violet-400", dotColor: "bg-violet-400" },
  PROPOSAL_SENT: { label: "Proposal Sent", color: "bg-indigo-50", borderColor: "border-t-indigo-400", dotColor: "bg-indigo-400" },
  NEGOTIATING: { label: "Negotiating", color: "bg-orange-50", borderColor: "border-t-orange-400", dotColor: "bg-orange-400" },
  WON: { label: "Won", color: "bg-emerald-50", borderColor: "border-t-emerald-400", dotColor: "bg-emerald-400" },
  LOST: { label: "Lost", color: "bg-rose-50", borderColor: "border-t-rose-400", dotColor: "bg-rose-400" },
  DORMANT: { label: "Dormant", color: "bg-slate-50", borderColor: "border-t-slate-300", dotColor: "bg-slate-400" },
};

const SOURCE_LABELS: Record<string, string> = {
  FLIGHT_SEARCH: "Flight",
  HOTEL_SEARCH: "Hotel",
  TOUR_INQUIRY: "Tour",
  ESIM_ORDER: "eSIM",
  VISA_REQUEST: "Visa",
  DIASPORA_PACKAGE: "Diaspora",
  CORPORATE_INQUIRY: "Corporate",
  TRANSFER_REQUEST: "Transfer",
  CAR_HIRE: "Car Hire",
  DIRECT_SIGNUP: "Direct",
  REFERRAL: "Referral",
  WALK_IN: "Walk-in",
};


const EMPTY_PIPELINE: Record<string, PipelineLead[]> = {
  NEW: [],
  CONTACTED: [],
  QUALIFIED: [],
  PROPOSAL_SENT: [],
  NEGOTIATING: [],
  WON: [],
  LOST: [],
  DORMANT: [],
};

function formatDate(d: string) {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function daysInStage(createdAt: string) {
  return Math.floor((Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24));
}

export default function LeadPipelineBoardPage() {
  const { checkPermission } = useRole();
  const canManage = checkPermission("travelers.manage");
  const canDeleteLead = checkPermission("leads.delete");
  const [pipeline, setPipeline] = useState<Record<string, PipelineLead[]>>(EMPTY_PIPELINE);
  const [loading, setLoading] = useState(false);
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [agentFilter, setAgentFilter] = useState("ALL");

  const [addOpen, setAddOpen] = useState(false);
  const [leadName, setLeadName] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  const [leadInterest, setLeadInterest] = useState("flight");
  const [leadSource, setLeadSource] = useState("WALK_IN");
  const [leadChannel, setLeadChannel] = useState("Walk-in");
  const [leadValue, setLeadValue] = useState("");
  const [leadCurrency, setLeadCurrency] = useState("GHS");
  const [leadFollowup, setLeadFollowup] = useState("");
  const [leadAgent, setLeadAgent] = useState("");
  const [leadNotes, setLeadNotes] = useState("");
  const [leadAttachments, setLeadAttachments] = useState<PrivateAttachmentMeta[]>([]);
  const [leadSaving, setLeadSaving] = useState(false);

  const [convertTarget, setConvertTarget] = useState<PipelineLead | null>(null);
  const [convertEmail, setConvertEmail] = useState("");
  const [converting, setConverting] = useState(false);

  const [voidTarget, setVoidTarget] = useState<PipelineLead | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidSaving, setVoidSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PipelineLead | null>(null);
  const [deletingLead, setDeletingLead] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("addLead") === "1") {
      setLeadName(sp.get("name") || "");
      setLeadPhone(sp.get("phone") || "");
      setAddOpen(true);
    }
  }, []);

  const fetchPipeline = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (sourceFilter !== "ALL") params.set("source", sourceFilter);
      if (agentFilter !== "ALL") params.set("agent", agentFilter);
      const res = await adminApi.get<{ pipeline: Record<string, PipelineLead[]>; total: number }>(`/crm/pipeline?${params.toString()}`);
      if (res?.pipeline) setPipeline(res.pipeline);
    } catch {
      // Use fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPipeline();
  }, [sourceFilter, agentFilter]);

  const totalLeads = Object.values(pipeline).flat().length;
  const totalValue = Object.values(pipeline).flat().reduce((s, l) => s + Number(l.estimated_value || 0), 0);
  const activeLeads = Object.entries(pipeline).filter(([stage]) => !["WON", "LOST", "DORMANT"].includes(stage)).flatMap(([, leads]) => leads).length;

  const handleStageUpdate = async (leadId: string, newStage: string) => {
    try {
      await adminApi.patch(`/crm/pipeline/${leadId}`, { stage: newStage });
      // Optimistic update
      const updatedPipeline = { ...pipeline };
      for (const stage of Object.keys(updatedPipeline)) {
        const idx = updatedPipeline[stage].findIndex((l) => l.id === leadId);
        if (idx !== -1) {
          const [lead] = updatedPipeline[stage].splice(idx, 1);
          lead.stage = newStage;
          if (!updatedPipeline[newStage]) updatedPipeline[newStage] = [];
          updatedPipeline[newStage].push(lead);
          break;
        }
      }
      setPipeline({ ...updatedPipeline });
    } catch {
      // Revert on error
      fetchPipeline();
    }
  };

  const agents = [...new Set(Object.values(pipeline).flat().map((l) => l.assigned_agent).filter(Boolean))];

  return (
    <div className="space-y-6">
      <Link href="/travelers" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 transition-colors">
        <ArrowLeft className="size-3.5" /> Back to Customer CRM
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Lead Pipeline</h1>
          <p className="text-xs text-slate-500 mt-0.5">Manage inquiries from search to conversion</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#0A0060] rounded-xl hover:bg-[#120088] transition-colors"
            >
              <Plus className="size-3.5" />
              Add lead
            </button>
          )}
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          >
            <option value="ALL">All Sources</option>
            {Object.entries(SOURCE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          >
            <option value="ALL">All Agents</option>
            {agents.map((a) => <option key={a} value={a!}>{a}</option>)}
          </select>
          <button
            onClick={fetchPipeline}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-slate-100 p-3">
          <p className="text-[10px] font-medium text-slate-400 uppercase">Total Leads</p>
          <p className="text-2xl font-extrabold text-slate-900">{totalLeads}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-100 p-3">
          <p className="text-[10px] font-medium text-slate-400 uppercase">Active Pipeline</p>
          <p className="text-2xl font-extrabold text-slate-900">{activeLeads}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-100 p-3">
          <p className="text-[10px] font-medium text-slate-400 uppercase">Pipeline Value</p>
          <p className="text-2xl font-extrabold text-slate-900">₵{totalValue.toLocaleString()}</p>
        </div>
      </div>

      {/* Kanban Board */}
      <div className="bg-white rounded-2xl border border-slate-100 p-4 overflow-x-auto">
        <div className="grid grid-cols-8 gap-3 min-w-[1400px]">
          {PIPELINE_STAGES.map((stage) => {
            const cfg = STAGE_CONFIG[stage];
            const leads = pipeline[stage] || [];
            const stageValue = leads.reduce((s, l) => s + Number(l.estimated_value || 0), 0);

            return (
              <div key={stage} className={`rounded-xl border-t-2 ${cfg.borderColor} ${cfg.color} p-2.5 min-h-[300px]`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5">
                    <span className={`size-2 rounded-full ${cfg.dotColor}`} />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">{cfg.label}</span>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 bg-white/60 px-1.5 py-0.5 rounded">{leads.length}</span>
                </div>
                {stageValue > 0 && (
                  <p className="text-[10px] font-semibold text-slate-500 mb-2">₵{stageValue.toLocaleString()}</p>
                )}

                <div className="space-y-2">
                  {leads.map((lead) => {
                    const days = daysInStage(lead.created_at);
                    const isManual = lead.source_type === "MANUAL";
                    const sourceLabel = isManual
                      ? `Manual — added by ${lead.created_by_name || "Staff"}`
                      : "Website";
                    return (
                      <div key={lead.id} className="bg-white rounded-lg p-3 border border-slate-100/80 shadow-xs hover:shadow-sm transition-all">
                        <div className="flex items-start justify-between mb-1.5">
                          <Link
                            href={lead.user ? `/travelers/${lead.user.id}` : "#"}
                            className="text-[11px] font-bold text-slate-800 hover:text-slate-900 transition-colors truncate"
                          >
                            {lead.contact_name || lead.user?.name || lead.inquiry?.name || "-"}
                          </Link>
                        </div>
                        <p className="text-[10px] text-slate-500 line-clamp-2 mb-2">{lead.notes || "No notes"}</p>

                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="text-[9px] font-semibold text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded">
                            {SOURCE_LABELS[lead.source] || lead.source_channel || lead.source}
                          </span>
                          <span
                            className={`text-[9px] font-medium px-1.5 py-0.5 rounded ${
                              isManual ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-blue-700"
                            }`}
                          >
                            {sourceLabel}
                          </span>
                          {lead.estimated_value && (
                            <span className="text-[10px] font-bold text-emerald-600">{lead.currency} {Number(lead.estimated_value).toLocaleString()}</span>
                          )}
                        </div>

                        <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-50">
                          <span className="text-[9px] text-slate-400">{days}d in stage</span>
                          {lead.next_followup && (
                            <span className="flex items-center gap-0.5 text-[9px] text-slate-400">
                              <Calendar className="size-2.5" />
                              {formatDate(lead.next_followup)}
                            </span>
                          )}
                        </div>

                        {lead.assigned_agent && (
                          <div className="flex items-center gap-1 mt-1.5">
                            <User className="size-2.5 text-slate-400" />
                            <span className="text-[9px] text-slate-400">{lead.assigned_agent}</span>
                          </div>
                        )}

                        {/* Stage progression buttons */}
                        {!["WON", "LOST", "DORMANT"].includes(stage) && (
                          <div className="flex gap-1 mt-2">
                            {stage !== "NEGOTIATING" && (
                              <button
                                onClick={() => {
                                  const idx = PIPELINE_STAGES.indexOf(stage);
                                  if (idx < PIPELINE_STAGES.length - 3) handleStageUpdate(lead.id, PIPELINE_STAGES[idx + 1]);
                                }}
                                className="flex-1 text-[9px] font-semibold text-slate-500 bg-slate-50 hover:bg-slate-100 px-2 py-1 rounded transition-colors"
                              >
                                Advance →
                              </button>
                            )}
                            <button
                              onClick={() => handleStageUpdate(lead.id, "WON")}
                              className="text-[9px] font-semibold text-emerald-600 bg-emerald-50 hover:bg-emerald-100 px-2 py-1 rounded transition-colors"
                            >
                              Won
                            </button>
                            <button
                              onClick={() => handleStageUpdate(lead.id, "LOST")}
                              className="text-[9px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 px-2 py-1 rounded transition-colors"
                            >
                              Lost
                            </button>
                          </div>
                        )}
                        {canManage && (
                          <div className="flex items-center gap-1 mt-2 pt-2 border-t border-slate-50">
                            {!lead.user?.id && (
                              <button
                                type="button"
                                onClick={() => {
                                  const existingEmail = lead.contact_email || lead.inquiry?.email || "";
                                  setConvertTarget(lead);
                                  setConvertEmail(existingEmail);
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 text-[9px] font-bold text-[#0A0060] bg-indigo-50 hover:bg-indigo-100 px-2 py-1 rounded"
                              >
                                <UserPlus className="size-2.5" />
                                Convert to customer
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setVoidTarget(lead);
                                setVoidReason("");
                              }}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded"
                              title="Void lead"
                            >
                              <Ban className="size-3" />
                            </button>
                            {canDeleteLead && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(lead)}
                                className="p-1 text-slate-400 hover:text-rose-700 rounded"
                                title="Delete lead permanently"
                              >
                                <Trash2 className="size-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {leads.length === 0 && (
                    <p className="text-[10px] text-slate-300 text-center py-8 italic">Empty</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Lead Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#0A0060]">Add Lead Manually</h2>
              <button type="button" onClick={() => setAddOpen(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="size-5 text-slate-500" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!leadName.trim()) return;
                try {
                  setLeadSaving(true);
                  await adminApi.post("/crm/pipeline", {
                    contactName: leadName.trim(),
                    contactPhone: leadPhone.trim() || undefined,
                    contactEmail: leadEmail.trim() || undefined,
                    interest: leadInterest,
                    source: leadSource,
                    sourceChannel: leadChannel.trim() || undefined,
                    estimatedValue: leadValue ? Number(leadValue) : undefined,
                    currency: leadCurrency,
                    nextFollowup: leadFollowup || undefined,
                    assignedAgent: leadAgent.trim() || undefined,
                    notes: leadNotes.trim() || undefined,
                    attachments: leadAttachments,
                  });
                  setAddOpen(false);
                  setLeadName("");
                  setLeadPhone("");
                  setLeadEmail("");
                  setLeadValue("");
                  setLeadNotes("");
                  setLeadAttachments([]);
                  await fetchPipeline();
                } catch (err: any) {
                  alert(err?.message || "Failed to add lead.");
                } finally {
                  setLeadSaving(false);
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Lead Name *</label>
                  <input type="text" required value={leadName} onChange={(e) => setLeadName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                  <input type="text" value={leadPhone} onChange={(e) => setLeadPhone(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email (Optional)</label>
                  <input type="email" value={leadEmail} onChange={(e) => setLeadEmail(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Interest</label>
                  <select value={leadInterest} onChange={(e) => setLeadInterest(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white">
                    <option value="flight">Flight</option>
                    <option value="hotel">Hotel</option>
                    <option value="tour">Tour</option>
                    <option value="visa">Visa</option>
                    <option value="study abroad">Study Abroad</option>
                    <option value="eSIM">eSIM</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Source Channel</label>
                  <select
                    value={leadSource}
                    onChange={(e) => {
                      setLeadSource(e.target.value);
                      setLeadChannel(e.target.options[e.target.selectedIndex].text);
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white"
                  >
                    <option value="WALK_IN">Walk-in</option>
                    <option value="PHONE_CALL">Phone Call</option>
                    <option value="WHATSAPP">WhatsApp</option>
                    <option value="SOCIAL_MEDIA">Social Media</option>
                    <option value="REFERRAL">Referral</option>
                    <option value="MANUAL_ADMIN">Other Manual</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Estimated Value ({leadCurrency})</label>
                  <div className="flex gap-1.5">
                    <select value={leadCurrency} onChange={(e) => setLeadCurrency(e.target.value)} className="rounded-xl border border-slate-200 px-2 py-2 bg-white">
                      {["GHS", "USD", "GBP", "EUR"].map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <input type="number" min="0" step="0.01" value={leadValue} onChange={(e) => setLeadValue(e.target.value)} className="flex-1 rounded-xl border border-slate-200 px-3 py-2" />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Follow-up Date</label>
                  <input type="date" value={leadFollowup} onChange={(e) => setLeadFollowup(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Assigned Staff</label>
                  <input type="text" value={leadAgent} onChange={(e) => setLeadAgent(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                <textarea rows={2} value={leadNotes} onChange={(e) => setLeadNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <PrivateAttachmentsField entityType="LEAD" value={leadAttachments} onChange={setLeadAttachments} />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold">Cancel</button>
                <button type="submit" disabled={leadSaving} className="rounded-xl bg-[#0A0060] px-5 py-2 font-bold text-white disabled:opacity-50">
                  {leadSaving ? "Saving..." : "Save Lead"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Convert to Customer Modal */}
      {convertTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <h3 className="text-base font-bold text-[#0A0060]">
              Convert Lead to CRM Customer
            </h3>
            <p className="text-slate-600">
              An email address is required to create or link a customer record in CRM for{" "}
              <strong>{convertTarget.contact_name || convertTarget.inquiry?.name}</strong>.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!convertEmail.trim()) return;
                try {
                  setConverting(true);
                  await adminApi.post(`/crm/pipeline/${convertTarget.id}/convert`, {
                    email: convertEmail.trim(),
                  });
                  setConvertTarget(null);
                  await fetchPipeline();
                } catch (err: any) {
                  alert(err?.message || "Failed to convert lead.");
                } finally {
                  setConverting(false);
                }
              }}
              className="space-y-3"
            >
              <input
                type="email"
                required
                value={convertEmail}
                onChange={(e) => setConvertEmail(e.target.value)}
                placeholder="customer@example.com *"
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setConvertTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold">Cancel</button>
                <button type="submit" disabled={converting} className="rounded-xl bg-[#0A0060] px-4 py-2 font-bold text-white">
                  {converting ? "Converting..." : "Convert & Link Customer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Void Lead Modal */}
      {voidTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <h3 className="text-base font-bold text-slate-900">Void Lead</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!voidReason.trim()) return;
                try {
                  setVoidSaving(true);
                  await adminApi.post(`/crm/pipeline/${voidTarget.id}/void`, { reason: voidReason.trim() });
                  setVoidTarget(null);
                  setVoidReason("");
                  await fetchPipeline();
                } catch (err: any) {
                  alert(err?.message || "Failed to void lead.");
                } finally {
                  setVoidSaving(false);
                }
              }}
              className="space-y-3"
            >
              <input type="text" required value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="Reason for voiding *" className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setVoidTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold">Cancel</button>
                <button type="submit" disabled={voidSaving} className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white">
                  {voidSaving ? "Voiding..." : "Confirm Void"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Lead Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <h3 className="text-base font-bold text-rose-700">Delete Lead Permanently?</h3>
            <p className="text-slate-600">
              This will permanently delete the lead for{" "}
              <strong>{deleteTarget.contact_name || deleteTarget.user?.name || deleteTarget.inquiry?.name || "this contact"}</strong>{" "}
              and any attached private files. This is logged in the Audit Log and cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold">Cancel</button>
              <button
                type="button"
                disabled={deletingLead}
                onClick={async () => {
                  try {
                    setDeletingLead(true);
                    await adminApi.delete(`/crm/pipeline/${deleteTarget.id}`);
                    setDeleteTarget(null);
                    await fetchPipeline();
                  } catch (err: any) {
                    alert(err?.message || "Failed to delete lead.");
                  } finally {
                    setDeletingLead(false);
                  }
                }}
                className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white disabled:opacity-50"
              >
                {deletingLead ? "Deleting..." : "Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
