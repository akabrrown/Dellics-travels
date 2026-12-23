"use client";

import { RoleGuard } from "@/components/role-guard";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  Headphones,
  Clock,
  RefreshCw,
  Mail,
  Phone,
  MessageSquare,
  Eye,
  Plus,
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

interface InquiryItem {
  id: string;
  kind: string;
  name: string;
  email: string;
  phone?: string | null;
  channel?: string;
  subject?: string | null;
  priority?: string;
  assigned_staff?: string | null;
  inquiry_status?: string;
  notes?: string | null;
  attachments?: PrivateAttachmentMeta[];
  source?: string;
  sourceLabel?: string;
  message: string;
  payload?: any;
  created_at: string;
}

interface InquiryStats {
  total: number;
  inquiries: number;
  contacts: number;
}

export default function SupportQueue() {
  const { checkPermission } = useRole();
  const canReply = checkPermission("support.reply");
  const canDelete = checkPermission("support.delete");
  const [kindFilter, setKindFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [inquiries, setInquiries] = useState<InquiryItem[]>([]);
  const [stats, setStats] = useState<InquiryStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [logOpen, setLogOpen] = useState(false);
  const [logName, setLogName] = useState("");
  const [logEmail, setLogEmail] = useState("");
  const [logPhone, setLogPhone] = useState("");
  const [logChannel, setLogChannel] = useState("PHONE");
  const [logSubject, setLogSubject] = useState("");
  const [logMessage, setLogMessage] = useState("");
  const [logPriority, setLogPriority] = useState("NORMAL");
  const [logAssigned, setLogAssigned] = useState("");
  const [logNotes, setLogNotes] = useState("");
  const [logAttachments, setLogAttachments] = useState<PrivateAttachmentMeta[]>([]);
  const [logSaving, setLogSaving] = useState(false);

  const [voidTarget, setVoidTarget] = useState<InquiryItem | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidSaving, setVoidSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<InquiryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchInquiries = async () => {
    try {
      setLoading(true);
      const [listRes, statsRes] = await Promise.allSettled([
        adminApi.get<{ data: InquiryItem[] }>("/inquiries"),
        adminApi.get<{ data: InquiryStats }>("/inquiries/stats"),
      ]);

      if (listRes.status === "fulfilled" && listRes.value?.data) {
        setInquiries(listRes.value.data);
      }
      if (statsRes.status === "fulfilled" && statsRes.value?.data) {
        setStats(statsRes.value.data);
      }
    } catch (err) {
      console.warn("[Support] Live sync unavailable, using cached records:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this support ticket? This action cannot be undone.")) return;
    try {
      await adminApi.delete(`/inquiries/${id}`);
      fetchInquiries();
    } catch (err) {
      console.error("Failed to delete inquiry", err);
      alert("Failed to delete the ticket. Please try again.");
    }
  };

  useEffect(() => {
    fetchInquiries();

    const handleDataRefresh = () => {
      fetchInquiries();
    };
    window.addEventListener("dellics:refresh-data", handleDataRefresh);
    return () => {
      window.removeEventListener("dellics:refresh-data", handleDataRefresh);
    };
  }, []);

  const filteredInquiries = inquiries.filter((item) => {
    const matchesKind = kindFilter === "ALL" || item.kind === kindFilter;
    const matchesSearch =
      !search.trim() ||
      item.name.toLowerCase().includes(search.toLowerCase()) ||
      item.email.toLowerCase().includes(search.toLowerCase()) ||
      item.message.toLowerCase().includes(search.toLowerCase()) ||
      (item.phone && item.phone.includes(search));
    return matchesKind && matchesSearch;
  });

  return (
    <RoleGuard permission="support.view" moduleName="Support Tickets & Inquiries">
    <div className="space-y-8 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A0060]">
            Support & Concierge Inquiries
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Section 5.3 A13: Live customer consultation requests, bespoke trip inquiries, and direct contact desk tickets.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {canReply && (
            <button
              type="button"
              onClick={() => setLogOpen(true)}
              className="px-4 py-2 rounded-full bg-[#0A0060] hover:bg-[#120088] text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="size-3.5" />
              <span>Log inquiry</span>
            </button>
          )}
          <button
            type="button"
            onClick={fetchInquiries}
            className="px-3.5 py-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Sync Inbox</span>
          </button>
        </div>
      </div>

      {/* KPI Triage Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Total Submissions</p>
            <p className="font-display text-2xl font-extrabold text-slate-900 mt-1">
              {stats?.total ?? inquiries.length}
            </p>
          </div>
          <div className="size-10 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-600">
            <MessageSquare className="size-5" />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-blue-600">Custom Trip Inquiries</p>
            <p className="font-display text-2xl font-extrabold text-blue-950 mt-1">
              {stats?.inquiries ?? inquiries.filter((i) => i.kind === "INQUIRY").length}
            </p>
          </div>
          <div className="size-10 rounded-2xl bg-blue-50 flex items-center justify-center text-blue-700">
            <Clock className="size-5" />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-purple-600">Contact Desk Messages</p>
            <p className="font-display text-2xl font-extrabold text-purple-950 mt-1">
              {stats?.contacts ?? inquiries.filter((i) => i.kind === "CONTACT").length}
            </p>
          </div>
          <div className="size-10 rounded-2xl bg-purple-50 flex items-center justify-center text-purple-700">
            <Headphones className="size-5" />
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search inquiries by traveler name, message keywords, or email..."
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-[#0A0060] focus:ring-2 focus:ring-[#0A0060]/10 transition-all"
          />
        </div>

        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
          className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0A0060] focus:ring-2 focus:ring-[#0A0060]/10 transition-all cursor-pointer"
        >
          <option value="ALL">All Categories</option>
          <option value="INQUIRY">Custom Itinerary Inquiries</option>
          <option value="CONTACT">General Support Contact</option>
        </select>
      </div>

      {/* Inquiries Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4">Sender / Lead</th>
                <th className="px-6 py-4">Contact Info</th>
                <th className="px-6 py-4">Category</th>
                <th className="px-6 py-4">Inquiry / Note</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-xs text-slate-400">
                    Loading customer inquiries from database...
                  </td>
                </tr>
              ) : filteredInquiries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center">
                    <MessageSquare className="size-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-slate-700">No inquiry submissions found</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Submissions from /inquire and /contact will appear here in real time.</p>
                  </td>
                </tr>
              ) : (
                filteredInquiries.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <Link
                        href={`/support/${item.id}`}
                        className="font-bold text-slate-900 hover:text-[#0A0060] hover:underline block"
                      >
                        {item.name}
                      </Link>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {item.id.slice(0, 8)}...
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-slate-800 font-medium flex items-center gap-1.5">
                        <Mail className="size-3 text-slate-400" />
                        <span>{item.email}</span>
                      </p>
                      {item.phone && (
                        <p className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <Phone className="size-3 text-slate-400" />
                          <span>{item.phone}</span>
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                            item.kind === "INQUIRY"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-purple-100 text-purple-800"
                          }`}
                        >
                          {item.channel || item.kind}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-medium text-[10px] ${
                            item.source === "MANUAL"
                              ? "bg-amber-50 text-amber-800"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {item.sourceLabel || (item.source === "MANUAL" ? "Manual" : "Website")}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 max-w-md">
                      {item.subject && (
                        <p className="font-semibold text-slate-900 text-xs mb-0.5">{item.subject}</p>
                      )}
                      <p className="text-slate-700 font-normal line-clamp-2 leading-relaxed">
                        {item.message}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-slate-500 text-[11px]">
                      {new Date(item.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          href={`/support/${item.id}`}
                          className="px-3 py-1 rounded-full bg-slate-100 hover:bg-[#0A0060] hover:text-white font-bold text-[11px] transition-colors inline-flex items-center gap-1"
                        >
                          <Eye className="size-3" />
                          <span>Open Thread</span>
                        </Link>
                        {canReply && (
                          <button
                            type="button"
                            onClick={() => {
                              setVoidTarget(item);
                              setVoidReason("");
                            }}
                            className="p-1.5 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Void Inquiry"
                          >
                            <Ban className="size-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="p-1.5 rounded-full text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                            title="Delete Inquiry Permanently"
                          >
                            <Trash2 className="size-3.5" />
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

      {logOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#0A0060]">Log Manual Inquiry</h2>
              <button type="button" onClick={() => setLogOpen(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="size-5 text-slate-500" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!logName.trim() || !logMessage.trim()) return;
                try {
                  setLogSaving(true);
                  await adminApi.post("/inquiries/manual", {
                    name: logName.trim(),
                    email: logEmail.trim() || undefined,
                    phone: logPhone.trim() || undefined,
                    channel: logChannel,
                    subject: logSubject.trim() || undefined,
                    message: logMessage.trim(),
                    priority: logPriority,
                    assignedStaff: logAssigned.trim() || undefined,
                    notes: logNotes.trim() || undefined,
                    attachments: logAttachments,
                  });
                  setLogOpen(false);
                  setLogName("");
                  setLogEmail("");
                  setLogPhone("");
                  setLogSubject("");
                  setLogMessage("");
                  setLogNotes("");
                  setLogAttachments([]);
                  await fetchInquiries();
                } catch (err: any) {
                  alert(err?.message || "Failed to log inquiry.");
                } finally {
                  setLogSaving(false);
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Customer Name *</label>
                  <input type="text" required value={logName} onChange={(e) => setLogName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Channel</label>
                  <select value={logChannel} onChange={(e) => setLogChannel(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white">
                    <option value="PHONE">Phone</option>
                    <option value="WHATSAPP">WhatsApp</option>
                    <option value="WALK_IN">Walk-in</option>
                    <option value="EMAIL">Email</option>
                    <option value="SOCIAL_MEDIA">Social Media</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email (Optional)</label>
                  <input type="email" value={logEmail} onChange={(e) => setLogEmail(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                  <input type="text" value={logPhone} onChange={(e) => setLogPhone(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                  <select value={logPriority} onChange={(e) => setLogPriority(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white">
                    <option value="LOW">Low</option>
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Assigned Staff</label>
                  <input type="text" value={logAssigned} onChange={(e) => setLogAssigned(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Subject</label>
                <input type="text" value={logSubject} onChange={(e) => setLogSubject(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Message / Question *</label>
                <textarea rows={3} required value={logMessage} onChange={(e) => setLogMessage(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Internal Notes</label>
                <textarea rows={2} value={logNotes} onChange={(e) => setLogNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <PrivateAttachmentsField entityType="INQUIRY" value={logAttachments} onChange={setLogAttachments} />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setLogOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold">Cancel</button>
                <button type="submit" disabled={logSaving} className="rounded-xl bg-[#0A0060] px-5 py-2 font-bold text-white disabled:opacity-50">
                  {logSaving ? "Saving..." : "Log Inquiry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {voidTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <h3 className="text-base font-bold text-slate-900">Void Inquiry from {voidTarget.name}</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!voidReason.trim()) return;
                try {
                  setVoidSaving(true);
                  await adminApi.post(`/inquiries/${voidTarget.id}/void`, { reason: voidReason.trim() });
                  setVoidTarget(null);
                  setVoidReason("");
                  await fetchInquiries();
                } catch (err: any) {
                  alert(err?.message || "Failed to void inquiry.");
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

      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <h3 className="text-base font-bold text-rose-700">Delete Inquiry Permanently?</h3>
            <p className="text-slate-600">
              This will permanently delete the inquiry from <strong>{deleteTarget.name}</strong>, any linked lead pipeline record, and attached private files. This is recorded in the Audit Log.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold">Cancel</button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  try {
                    setDeleting(true);
                    await adminApi.delete(`/inquiries/${deleteTarget.id}`);
                    setDeleteTarget(null);
                    await fetchInquiries();
                  } catch (err: any) {
                    alert(err?.message || "Failed to delete inquiry.");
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
