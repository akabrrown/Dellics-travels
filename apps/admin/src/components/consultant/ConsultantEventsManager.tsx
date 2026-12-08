"use client";

import React, { useEffect, useState } from "react";
import {
  Calendar,
  Clock,
  Download,
  Edit2,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  X,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import { ADMIN_CONFIG, sanitizeApiUrl } from "@/lib/config";

export interface ConsultEventItem {
  id: string;
  title: string;
  format: "In-Person" | "Virtual";
  location: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
  description: string;
  totalSeats: number;
  seatsTaken: number;
  seatsLeft: number;
  buttonText: string;
  isPublished: boolean;
  registrationsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConsultEventRegistrationItem {
  id: string;
  eventId: string;
  fullName: string;
  email: string;
  phone: string;
  createdAt: string;
}

function formatReadableDate(dateStr: string) {
  if (!dateStr) return "";
  const dt = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatTime12h(hhmm: string) {
  if (!hhmm || !hhmm.includes(":")) return hhmm;
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

export function ConsultantEventsManager() {
  const [events, setEvents] = useState<ConsultEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [formState, setFormState] = useState({
    title: "",
    format: "Virtual" as "In-Person" | "Virtual",
    location: "",
    eventDate: "",
    startTime: "10:00",
    endTime: "12:00",
    totalSeats: 50,
    buttonText: "Register Free",
    description: "",
    isPublished: true,
  });

  // Registrants viewer modal state
  const [registrantsEvent, setRegistrantsEvent] = useState<ConsultEventItem | null>(null);
  const [registrations, setRegistrations] = useState<ConsultEventRegistrationItem[]>([]);
  const [loadingRegistrations, setLoadingRegistrations] = useState(false);
  const [downloadingCsv, setDownloadingCsv] = useState(false);

  // Delete confirmation modal state
  const [eventToDelete, setEventToDelete] = useState<ConsultEventItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5000);
  };

  const loadEvents = async () => {
    setLoading(true);
    try {
      const res = await adminApi.get<{ success: boolean; data: ConsultEventItem[] }>("/events/admin");
      setEvents(Array.isArray(res?.data) ? res.data : []);
    } catch (err: any) {
      showToast(err?.message || "Failed to load events.", "error");
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  const openCreateModal = () => {
    const future = new Date(Date.now() + 7 * 86400_000).toISOString().split("T")[0];
    setEditingId(null);
    setFormState({
      title: "",
      format: "Virtual",
      location: "",
      eventDate: future,
      startTime: "10:00",
      endTime: "12:00",
      totalSeats: 50,
      buttonText: "Register Free",
      description: "",
      isPublished: true,
    });
    setIsFormOpen(true);
  };

  const openEditModal = (evt: ConsultEventItem) => {
    setEditingId(evt.id);
    setFormState({
      title: evt.title,
      format: evt.format === "In-Person" ? "In-Person" : "Virtual",
      location: evt.location,
      eventDate: evt.eventDate,
      startTime: evt.startTime,
      endTime: evt.endTime,
      totalSeats: evt.totalSeats,
      buttonText: evt.buttonText || "Register Free",
      description: evt.description,
      isPublished: evt.isPublished,
    });
    setIsFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.title.trim() || !formState.location.trim() || !formState.eventDate) {
      showToast("Title, format, location, date, and times are required.", "error");
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        title: formState.title.trim(),
        format: formState.format,
        location: formState.location.trim(),
        eventDate: formState.eventDate,
        startTime: formState.startTime,
        endTime: formState.endTime,
        totalSeats: Number(formState.totalSeats),
        buttonText: formState.buttonText.trim() || "Register Free",
        description: formState.description.trim(),
        isPublished: formState.isPublished,
      };

      if (editingId) {
        await adminApi.patch(`/events/${editingId}`, payload);
        showToast(`Event "${payload.title}" updated.`, "success");
      } else {
        await adminApi.post("/events", payload);
        showToast(
          `Event "${payload.title}" created${payload.isPublished ? " and published to Consult." : " as a draft."}`,
          "success"
        );
      }
      setIsFormOpen(false);
      await loadEvents();
    } catch (err: any) {
      showToast(err?.message || "Failed to save event.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePublish = async (evt: ConsultEventItem) => {
    try {
      const nextState = !evt.isPublished;
      await adminApi.patch(`/events/${evt.id}`, { isPublished: nextState });
      showToast(
        nextState
          ? `"${evt.title}" is now published on Dellics Education Consult.`
          : `"${evt.title}" unpublished (registrations preserved).`,
        "success"
      );
      await loadEvents();
    } catch (err: any) {
      showToast(err?.message || "Failed to update publish status.", "error");
    }
  };

  const confirmDelete = async () => {
    if (!eventToDelete) return;
    setIsDeleting(true);
    try {
      await adminApi.delete(`/events/${eventToDelete.id}`);
      showToast(`Deleted event "${eventToDelete.title}".`, "success");
      setEventToDelete(null);
      await loadEvents();
    } catch (err: any) {
      showToast(err?.message || "Failed to delete event.", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const openRegistrants = async (evt: ConsultEventItem) => {
    setRegistrantsEvent(evt);
    setLoadingRegistrations(true);
    setRegistrations([]);
    try {
      const res = await adminApi.get<{
        success: boolean;
        event: ConsultEventItem;
        data: ConsultEventRegistrationItem[];
      }>(`/events/${evt.id}/registrations`);
      setRegistrations(Array.isArray(res?.data) ? res.data : []);
    } catch (err: any) {
      showToast(err?.message || "Failed to fetch registrations.", "error");
    } finally {
      setLoadingRegistrations(false);
    }
  };

  const handleExportCsv = async (evt: ConsultEventItem) => {
    setDownloadingCsv(true);
    try {
      const baseUrl = sanitizeApiUrl(ADMIN_CONFIG.apiUrl);
      const token =
        typeof window !== "undefined" ? localStorage.getItem("dellics_admin_token") : null;
      const res = await fetch(`${baseUrl}/events/${evt.id}/registrations/csv`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
      });
      if (!res.ok) {
        throw new Error(`Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safeName =
        evt.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "event";
      a.href = url;
      a.download = `${safeName}-registrations.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Registration list exported to CSV.", "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to export CSV.", "error");
    } finally {
      setDownloadingCsv(false);
    }
  };

  const nowMs = Date.now();

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            toast.type === "error"
              ? "bg-rose-50 border-rose-200 text-rose-800"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === "error" ? (
              <AlertTriangle className="size-4 shrink-0" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="opacity-60 hover:opacity-100">
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Consult Events Manager</h2>
          <p className="text-xs text-slate-500 mt-1">
            Publish upcoming fairs, webinars, and admissions days to the Consult Hero Events tab and /events calendar.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadEvents}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#c2410c] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="size-4" />
            <span>Create Event</span>
          </button>
        </div>
      </div>

      {/* Events List */}
      {loading ? (
        <div className="p-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="size-4 animate-spin text-[#0A0060]" />
          <span>Loading events...</span>
        </div>
      ) : events.length === 0 ? (
        <div className="p-10 rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-center space-y-3">
          <Calendar className="size-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No events created yet</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Create your first seminar, virtual Q&amp;A, or admissions fair. Only published upcoming events appear on the Consult site.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-[#0A0060] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="size-3.5" />
            <span>New Event</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {events.map((evt) => {
            const isPast = new Date(evt.endsAt).getTime() < nowMs;
            const hasRegistrations = evt.registrationsCount > 0 || evt.seatsTaken > 0;
            return (
              <div
                key={evt.id}
                className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-2xs"
              >
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                        evt.isPublished && !isPast
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : isPast
                          ? "bg-slate-100 text-slate-600 border-slate-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      {isPast ? "Ended" : evt.isPublished ? "Published Live" : "Unpublished Draft"}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
                      {evt.format === "Virtual" ? (
                        <Globe className="size-3" />
                      ) : (
                        <MapPin className="size-3" />
                      )}
                      {evt.format}
                    </span>
                    <span className="text-xs font-semibold text-slate-700">{evt.location}</span>
                  </div>

                  <h3 className="text-base font-bold text-[#0A0060] truncate">{evt.title}</h3>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Calendar className="size-3.5 text-[#EA580C]" />
                      {formatReadableDate(evt.eventDate)}
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Clock className="size-3.5 text-[#EA580C]" />
                      {formatTime12h(evt.startTime)} – {formatTime12h(evt.endTime)} GMT
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                      <Users className="size-3.5 text-emerald-600" />
                      {evt.seatsTaken} / {evt.totalSeats} seats filled ({evt.seatsLeft} left)
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 line-clamp-2">{evt.description}</p>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-2 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                  <button
                    type="button"
                    onClick={() => openRegistrants(evt)}
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Users className="size-3.5" />
                    <span>Registrants ({evt.registrationsCount})</span>
                  </button>

                  {evt.registrationsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => handleExportCsv(evt)}
                      disabled={downloadingCsv}
                      className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Download className="size-3.5" />
                      <span>CSV</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleTogglePublish(evt)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border ${
                      evt.isPublished
                        ? "bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200"
                        : "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                    }`}
                  >
                    {evt.isPublished ? (
                      <>
                        <EyeOff className="size-3.5" />
                        <span>Unpublish</span>
                      </>
                    ) : (
                      <>
                        <Eye className="size-3.5" />
                        <span>Publish</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(evt)}
                    className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700"
                    title="Edit event"
                  >
                    <Edit2 className="size-4" />
                  </button>

                  {/* Prefer Unpublish when registrations exist; keep Delete subdued with explicit warning */}
                  <button
                    type="button"
                    onClick={() => setEventToDelete(evt)}
                    className={`p-2 rounded-xl border transition-colors ${
                      hasRegistrations
                        ? "border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50"
                        : "border-rose-200 text-rose-600 hover:bg-rose-50"
                    }`}
                    title={
                      hasRegistrations
                        ? "Unpublish recommended — deleting also deletes all registrations"
                        : "Delete event"
                    }
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0A0060]">
                {editingId ? "Edit Event Details" : "Create Consult Event"}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Event Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. UK & Canada Admissions Open Day"
                  value={formState.title}
                  onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Format *
                  </label>
                  <select
                    value={formState.format}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        format: e.target.value as "In-Person" | "Virtual",
                      })
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:border-[#0A0060]"
                  >
                    <option value="Virtual">Virtual</option>
                    <option value="In-Person">In-Person</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Location / Meeting Link *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      formState.format === "Virtual"
                        ? "e.g. Zoom Live Session (link emailed)"
                        : "e.g. Tema Community 25 Office, Accra"
                    }
                    value={formState.location}
                    onChange={(e) => setFormState({ ...formState, location: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Event Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={formState.eventDate}
                    onChange={(e) => setFormState({ ...formState, eventDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Start Time (GMT) *
                  </label>
                  <input
                    type="time"
                    required
                    value={formState.startTime}
                    onChange={(e) => setFormState({ ...formState, startTime: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    End Time (GMT) *
                  </label>
                  <input
                    type="time"
                    required
                    value={formState.endTime}
                    onChange={(e) => setFormState({ ...formState, endTime: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Total Seats *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    required
                    value={formState.totalSeats}
                    onChange={(e) =>
                      setFormState({ ...formState, totalSeats: Number(e.target.value) || 1 })
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    CTA Button Text
                  </label>
                  <input
                    type="text"
                    placeholder="Register Free"
                    value={formState.buttonText}
                    onChange={(e) => setFormState({ ...formState, buttonText: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Description *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Describe what attendees will learn, speakers, and document checklists..."
                  value={formState.description}
                  onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formState.isPublished}
                  onChange={(e) => setFormState({ ...formState, isPublished: e.target.checked })}
                  className="size-4 rounded text-[#EA580C] focus:ring-[#EA580C]"
                />
                <span className="text-xs font-bold text-slate-800">
                  Publish immediately on Dellics Education Consult (upcoming events only)
                </span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#c2410c] text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {isSaving && <Loader2 className="size-3.5 animate-spin" />}
                  <span>{editingId ? "Save Changes" : "Create Event"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Registrants Modal */}
      {registrantsEvent && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[#0A0060]">
                  Registrations: {registrantsEvent.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {registrations.length} registered · {registrantsEvent.seatsLeft} of{" "}
                  {registrantsEvent.totalSeats} seats left
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportCsv(registrantsEvent)}
                  disabled={downloadingCsv || registrations.length === 0}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="size-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRegistrantsEvent(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              {loadingRegistrations ? (
                <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="size-4 animate-spin text-[#0A0060]" />
                  <span>Loading registrant list...</span>
                </div>
              ) : registrations.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No students have registered for this event yet.
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3">Full Name</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">Phone</th>
                        <th className="px-4 py-3">Registered</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {registrations.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-semibold text-slate-900">{r.fullName}</td>
                          <td className="px-4 py-3 text-slate-700">{r.email}</td>
                          <td className="px-4 py-3 font-mono text-slate-700">{r.phone}</td>
                          <td className="px-4 py-3 text-slate-500">
                            {new Date(r.createdAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Warning Modal (Recommends Unpublish when registrations exist) */}
      {eventToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-2xl bg-rose-50 text-rose-600 shrink-0">
                <AlertTriangle className="size-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-slate-900">Delete Event?</h3>
                {eventToDelete.registrationsCount > 0 ? (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    <strong>{eventToDelete.title}</strong> currently has{" "}
                    <strong>{eventToDelete.registrationsCount} registration(s)</strong>. Deleting
                    this event will{" "}
                    <strong className="text-rose-700">
                      permanently delete its registration list too
                    </strong>
                    . Use <strong>Unpublish</strong> instead to hide it from students while keeping
                    your attendee records.
                  </p>
                ) : (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Are you sure you want to permanently delete <strong>{eventToDelete.title}</strong>?
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEventToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              {eventToDelete.isPublished && eventToDelete.registrationsCount > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const target = eventToDelete;
                    setEventToDelete(null);
                    await handleTogglePublish(target);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <EyeOff className="size-3.5" />
                  <span>Unpublish Instead</span>
                </button>
              )}
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {isDeleting && <Loader2 className="size-3.5 animate-spin" />}
                <span>Delete Permanently</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
