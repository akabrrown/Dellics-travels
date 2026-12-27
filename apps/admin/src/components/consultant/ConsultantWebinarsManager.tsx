"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Video,
  Calendar,
  Clock,
  Download,
  Edit2,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Users,
  X,
  AlertTriangle,
  CheckCircle2,
  Link2,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import { ADMIN_CONFIG, sanitizeApiUrl } from "@/lib/config";
import { useRole } from "@/lib/roles";
import { getAdminSession } from "@/lib/auth";

export interface WebinarItem {
  id: string;
  title: string;
  format: string;
  location: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  timezone: string;
  joinUrl?: string;
  hostId?: string | null;
  hostName?: string | null;
  assignedToId?: string | null;
  assignedToName?: string | null;
  joinLinkSentAt?: string | null;
  startsAt: string;
  endsAt: string;
  description: string;
  totalSeats: number;
  seatsTaken: number;
  seatsLeft: number;
  buttonText: string;
  isPublished: boolean;
  registrationsCount: number;
}

interface WebinarRegistrationItem {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  createdAt: string;
}

const TIMEZONES = [
  "Africa/Accra",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Toronto",
  "Australia/Sydney",
  "UTC",
];

function getAdminHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token = getAdminSession()?.token || localStorage.getItem("dellics_admin_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function ConsultantWebinarsManager() {
  const { checkPermission } = useRole();
  const canManage = checkPermission("consult.webinars.manage");
  const canDelete = checkPermission("consult.events.delete");
  const session = getAdminSession();

  const [webinars, setWebinars] = useState<WebinarItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"all" | "mine" | "attention">("all");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<WebinarItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [startTime, setStartTime] = useState("14:00");
  const [endTime, setEndTime] = useState("15:30");
  const [timezone, setTimezone] = useState("Africa/Accra");
  const [joinUrl, setJoinUrl] = useState("");
  const [hostName, setHostName] = useState("");
  const [assignedToName, setAssignedToName] = useState("");
  const [description, setDescription] = useState("");
  const [totalSeats, setTotalSeats] = useState(100);
  const [buttonText, setButtonText] = useState("Register Free");
  const [isPublished, setIsPublished] = useState(false);

  const [regModalWebinar, setRegModalWebinar] = useState<WebinarItem | null>(null);
  const [registrations, setRegistrations] = useState<WebinarRegistrationItem[]>([]);
  const [regLoading, setRegLoading] = useState(false);

  const loadWebinars = async () => {
    try {
      setLoading(true);
      const res = await adminApi.get<{ data: WebinarItem[] }>("/events/webinars");
      setWebinars(Array.isArray(res?.data) ? res.data : []);
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to load webinars." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWebinars();
  }, []);

  const filtered = useMemo(() => {
    const now = Date.now();
    return webinars.filter((w) => {
      if (tab === "mine") {
        const myName = (session?.name || "").toLowerCase();
        const myEmail = (session?.email || "").toLowerCase();
        const assigned = (w.assignedToName || "").toLowerCase();
        const host = (w.hostName || "").toLowerCase();
        return (
          w.assignedToId === session?.id ||
          w.hostId === session?.id ||
          (myName && (assigned.includes(myName) || host.includes(myName))) ||
          (myEmail && (assigned.includes(myEmail) || host.includes(myEmail)))
        );
      }
      if (tab === "attention") {
        const endsMs = new Date(w.endsAt).getTime();
        const isUpcoming = endsMs >= now;
        const missingLink = !w.joinUrl?.trim();
        const unpublishedUpcoming = isUpcoming && !w.isPublished;
        const unsentLinkWithRegs = isUpcoming && w.registrationsCount > 0 && !w.joinLinkSentAt;
        return missingLink || unpublishedUpcoming || unsentLinkWithRegs;
      }
      return true;
    });
  }, [webinars, tab, session]);

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setEventDate("");
    setStartTime("14:00");
    setEndTime("15:30");
    setTimezone("Africa/Accra");
    setJoinUrl("");
    setHostName(session?.name || "");
    setAssignedToName(session?.name || "");
    setDescription("");
    setTotalSeats(100);
    setButtonText("Register Free");
    setIsPublished(false);
    setModalOpen(true);
  };

  const openEdit = (w: WebinarItem) => {
    setEditing(w);
    setTitle(w.title);
    setEventDate(w.eventDate);
    setStartTime(w.startTime);
    setEndTime(w.endTime);
    setTimezone(w.timezone || "Africa/Accra");
    setJoinUrl(w.joinUrl || "");
    setHostName(w.hostName || "");
    setAssignedToName(w.assignedToName || "");
    setDescription(w.description);
    setTotalSeats(w.totalSeats);
    setButtonText(w.buttonText || "Register Free");
    setIsPublished(w.isPublished);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !eventDate || !description.trim()) {
      setToast({ type: "error", text: "Title, date, and description are required." });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        format: "Virtual" as const,
        location: "Online Webinar (Zoom / Meet / Teams)",
        eventDate,
        startTime,
        endTime,
        timezone,
        joinUrl: joinUrl.trim(),
        hostName: hostName.trim(),
        assignedToName: assignedToName.trim(),
        assignedToId: session?.id,
        description: description.trim(),
        totalSeats: Number(totalSeats) || 100,
        buttonText: buttonText.trim() || "Register Free",
        isPublished,
      };
      if (editing) {
        await adminApi.patch(`/events/webinars/${editing.id}`, payload);
        setToast({ type: "success", text: "Webinar updated." });
      } else {
        await adminApi.post("/events/webinars", payload);
        setToast({ type: "success", text: "Webinar created." });
      }
      setModalOpen(false);
      loadWebinars();
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to save webinar." });
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (w: WebinarItem) => {
    try {
      await adminApi.patch(`/events/webinars/${w.id}`, { isPublished: !w.isPublished });
      setToast({ type: "success", text: w.isPublished ? "Webinar unpublished." : "Webinar published to Consult /events." });
      loadWebinars();
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to update publish status." });
    }
  };

  const sendJoinLinks = async (w: WebinarItem) => {
    if (!w.joinUrl?.trim()) {
      setToast({ type: "error", text: "Add a private Zoom/Meet/Teams join link first." });
      return;
    }
    setSendingId(w.id);
    try {
      const res = await adminApi.post<{ sentCount: number; failedCount: number }>(
        `/events/webinars/${w.id}/send-join-link`,
        {}
      );
      setToast({
        type: "success",
        text: `Join link emailed to ${res?.sentCount ?? 0} registrant(s)${
          res?.failedCount ? ` (${res.failedCount} failed)` : ""
        }.`,
      });
      loadWebinars();
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to email join links." });
    } finally {
      setSendingId(null);
    }
  };

  const openRegistrations = async (w: WebinarItem) => {
    setRegModalWebinar(w);
    setRegLoading(true);
    try {
      const res = await adminApi.get<{ data: WebinarRegistrationItem[] }>(`/events/webinars/${w.id}/registrations`);
      setRegistrations(Array.isArray(res?.data) ? res.data : []);
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to load registrations." });
    } finally {
      setRegLoading(false);
    }
  };

  const exportCsv = async (w: WebinarItem) => {
    try {
      const apiBase = sanitizeApiUrl(ADMIN_CONFIG.apiUrl);
      const res = await fetch(`${apiBase}/events/webinars/${w.id}/registrations/csv`, {
        headers: getAdminHeaders(),
      });
      if (!res.ok) throw new Error("Export failed.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${w.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-registrations.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "CSV export failed." });
    }
  };

  const deleteWebinar = async (w: WebinarItem) => {
    if (!confirm(`Delete "${w.title}" and all ${w.registrationsCount} registration(s)?`)) return;
    try {
      await adminApi.delete(`/events/${w.id}`);
      setToast({ type: "success", text: "Webinar deleted." });
      loadWebinars();
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Failed to delete webinar." });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Video className="size-5 text-[#EA580C]" />
            <span>Webinars Manager</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Virtual webinars powered by Consult Events. Join links stay private and are only shown here and emailed to registrants.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadWebinars}
            className="px-3 py-2 text-xs font-bold border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </button>
          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 text-xs font-bold bg-[#0A0060] hover:bg-[#120088] text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="size-3.5" />
              New Webinar
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between ${
            toast.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-800 border border-rose-200"
          }`}
        >
          <span>{toast.text}</span>
          <button onClick={() => setToast(null)} className="cursor-pointer"><X className="size-4" /></button>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-3">
        {[
          { id: "all", label: `All (${webinars.length})` },
          { id: "mine", label: "Assigned to me" },
          { id: "attention", label: "Needs attention" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              tab === t.id ? "bg-[#0A0060] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="size-4 animate-spin" /> Loading webinars...
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center border border-dashed border-slate-200 rounded-2xl">
          <p className="text-sm font-bold text-slate-700">No webinars match this view</p>
          <p className="text-xs text-slate-500 mt-1">Create a virtual webinar to publish it to the Consult Events page.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((w) => (
            <div key={w.id} className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${w.isPublished ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                        {w.isPublished ? "Published" : "Draft"}
                      </span>
                      {!w.joinUrl && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 inline-flex items-center gap-1">
                          <AlertTriangle className="size-3" /> Missing join link
                        </span>
                      )}
                      {w.joinLinkSentAt && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 inline-flex items-center gap-1">
                          <CheckCircle2 className="size-3" /> Join link emailed
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 mt-1.5">{w.title}</h3>
                  </div>
                </div>

                <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1"><Calendar className="size-3.5 text-slate-400" /> {w.eventDate}</span>
                  <span className="inline-flex items-center gap-1"><Clock className="size-3.5 text-slate-400" /> {w.startTime}–{w.endTime} ({w.timezone})</span>
                  {w.hostName && <span>Host: <strong>{w.hostName}</strong></span>}
                </div>

                {w.joinUrl && (
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-600 truncate">
                      <Link2 className="size-3.5 text-[#0A0060] shrink-0" />
                      <span className="truncate font-mono">{w.joinUrl}</span>
                    </span>
                    <span className="text-[10px] font-bold text-slate-400 shrink-0">Private</span>
                  </div>
                )}

                <p className="text-xs text-slate-500 line-clamp-2">{w.description}</p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
                  <Users className="size-4 text-[#0A0060]" />
                  <span>{w.registrationsCount} / {w.totalSeats} registered</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openRegistrations(w)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
                  >
                    Registrants
                  </button>
                  <button
                    type="button"
                    onClick={() => exportCsv(w)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="size-3" /> CSV
                  </button>
                  {canManage && (
                    <>
                      <button
                        type="button"
                        disabled={sendingId === w.id}
                        onClick={() => sendJoinLinks(w)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#d64e08] text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {sendingId === w.id ? <Loader2 className="size-3 animate-spin" /> : <Send className="size-3" />}
                        Email Link
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePublish(w)}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                        title={w.isPublished ? "Unpublish" : "Publish"}
                      >
                        {w.isPublished ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(w)}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                        title="Edit"
                      >
                        <Edit2 className="size-3.5" />
                      </button>
                    </>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => deleteWebinar(w)}
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-base text-slate-900">{editing ? "Edit Webinar" : "New Webinar"}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer"><X className="size-5 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">Webinar Title *</label>
                <input value={title} onChange={(e) => setTitle(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl" placeholder="e.g. UK Fall 2027 Admissions & Visa Briefing" />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Date *</label>
                <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Time Zone *</label>
                <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                  {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Start Time *</label>
                <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">End Time *</label>
                <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">Online Join Link (Zoom / Google Meet / Teams — Private)</label>
                <input value={joinUrl} onChange={(e) => setJoinUrl(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" placeholder="https://zoom.us/j/..." />
                <p className="text-[10px] text-slate-400 mt-1">Never shown on the public /events page; emailed only to registered attendees.</p>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Host</label>
                <input value={hostName} onChange={(e) => setHostName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" placeholder="Host name" />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Capacity</label>
                <input type="number" min={1} max={5000} value={totalSeats} onChange={(e) => setTotalSeats(Number(e.target.value))} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">Description *</label>
                <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
              <label className="sm:col-span-2 flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} />
                <span>Publish immediately to Consult /events</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-bold text-slate-600 border border-slate-200 rounded-xl cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-bold bg-[#0A0060] text-white rounded-xl cursor-pointer disabled:opacity-50">
                {saving ? "Saving..." : editing ? "Save Changes" : "Create Webinar"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Registrations Modal */}
      {regModalWebinar && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">Registrants: {regModalWebinar.title}</h3>
                <p className="text-xs text-slate-500">{registrations.length} attendee(s)</p>
              </div>
              <button onClick={() => setRegModalWebinar(null)} className="cursor-pointer"><X className="size-5 text-slate-400" /></button>
            </div>
            {regLoading ? (
              <div className="py-8 text-center text-xs text-slate-500">Loading registrants...</div>
            ) : registrations.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">No registrations yet.</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 uppercase text-[10px]">
                    <th className="py-2">Name</th>
                    <th className="py-2">Email</th>
                    <th className="py-2">Phone</th>
                    <th className="py-2">Registered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {registrations.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 font-bold text-slate-900">{r.fullName}</td>
                      <td className="py-2.5 text-slate-600">{r.email}</td>
                      <td className="py-2.5 text-slate-600">{r.phone}</td>
                      <td className="py-2.5 text-slate-400">{new Date(r.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
