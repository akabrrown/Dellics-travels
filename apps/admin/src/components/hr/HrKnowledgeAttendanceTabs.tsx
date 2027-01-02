"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  Download,
  Edit2,
  Trash2,
  Plus,
  Search,
  ExternalLink,
  Play,
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  Users,
  BookOpen,
  FileText,
  X,
  AlertTriangle,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import {
  PrivateAttachmentsField,
  PrivateAttachmentMeta,
} from "@/components/private-attachments-field";

function getYouTubeEmbedUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return `https://www.youtube.com/embed/${v}`;
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts[0] === "embed" && parts[1]) return `https://www.youtube.com/embed/${parts[1]}`;
      if (parts[0] === "shorts" && parts[1]) return `https://www.youtube.com/embed/${parts[1]}`;
    }
    if (u.hostname === "youtu.be") {
      const id = u.pathname.replace(/^\//, "");
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
  } catch {
    return null;
  }
  return null;
}

function fmtAccraTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString("en-GB", {
      timeZone: "Africa/Accra",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function fmtMinutes(mins: number | null | undefined): string {
  if (mins === null || mins === undefined) return "—";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case "ON_TIME":
      return "bg-emerald-100 text-emerald-800";
    case "LATE":
      return "bg-amber-100 text-amber-800";
    case "LEFT_EARLY":
      return "bg-orange-100 text-orange-800";
    case "ABSENT":
    case "MISSING_CLOCK_OUT":
      return "bg-rose-100 text-rose-800";
    case "ON_LEAVE":
      return "bg-indigo-100 text-indigo-800";
    case "PUBLIC_HOLIDAY":
      return "bg-slate-200 text-slate-700";
    default:
      return "bg-slate-100 text-slate-700";
  }
}

function escapeXml(v: any): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// =========================================================
// 1. HR ATTENDANCE TAB
// =========================================================
export function HrAttendanceTab({
  canManage,
  employees,
  departments,
  notify,
}: {
  canManage: boolean;
  employees: any[];
  departments: any[];
  notify: (type: "success" | "error", text: string) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const twoWeeksAgo = new Date(Date.now() - 13 * 86400000).toISOString().slice(0, 10);

  const [from, setFrom] = useState(twoWeeksAgo);
  const [to, setTo] = useState(today);
  const [employeeId, setEmployeeId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  const [correctModal, setCorrectModal] = useState<any>(null);
  const [cIn, setCIn] = useState("08:30");
  const [cOut, setCOut] = useState("17:00");
  const [cStatus, setCStatus] = useState("");
  const [cReason, setCReason] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      if (employeeId) qs.set("employeeId", employeeId);
      if (departmentId) qs.set("departmentId", departmentId);
      const res = await adminApi.get<{ data: any }>(`/hr/attendance?${qs.toString()}`);
      setData(res?.data || null);
    } catch (err: any) {
      notify("error", err?.message || "Failed to load attendance.");
    } finally {
      setLoading(false);
    }
  }, [from, to, employeeId, departmentId, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const exportCsv = () => {
    if (!data?.rows) return;
    const headers = [
      "Date",
      "Employee",
      "Department",
      "Status",
      "Clock In (Accra)",
      "Clock Out (Accra)",
      "Hours",
      "Device",
      "IP Address",
      "Correction Reason",
    ];
    const csvRows = [
      headers.join(","),
      ...data.rows.map((r: any) =>
        [
          r.workDate,
          r.fullName,
          r.departmentName,
          r.status,
          fmtAccraTime(r.clockInAt),
          fmtAccraTime(r.clockOutAt),
          r.totalMinutes ? (r.totalMinutes / 60).toFixed(2) : "0.00",
          r.deviceInfo || "",
          r.ipAddress || "",
          r.correctionReason || "",
        ]
          .map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`)
          .join(","),
      ),
    ];
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${from}-to-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportExcel = () => {
    if (!data?.rows) return;
    const buildSheet = (name: string, headers: string[], rowMatrix: any[][]) => {
      const headXml = `<Row>${headers
        .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
        .join("")}</Row>`;
      const bodyXml = rowMatrix
        .map(
          (row) =>
            `<Row>${row
              .map((cell) => {
                const isNum = typeof cell === "number" && Number.isFinite(cell);
                return `<Cell><Data ss:Type="${isNum ? "Number" : "String"}">${escapeXml(cell)}</Data></Cell>`;
              })
              .join("")}</Row>`,
        )
        .join("");
      return `<Worksheet ss:Name="${escapeXml(name)}"><Table>${headXml}${bodyXml}</Table></Worksheet>`;
    };

    const dailyXml = buildSheet(
      "Daily Attendance",
      ["Date", "Employee", "Department", "Status", "Clock In", "Clock Out", "Hours", "IP Address", "Correction Reason"],
      data.rows.map((r: any) => [
        r.workDate,
        r.fullName,
        r.departmentName,
        r.status,
        fmtAccraTime(r.clockInAt),
        fmtAccraTime(r.clockOutAt),
        Number(r.totalMinutes ? (r.totalMinutes / 60).toFixed(2) : 0),
        r.ipAddress || "",
        r.correctionReason || "",
      ]),
    );

    const totalsXml = buildSheet(
      "Totals By Staff",
      ["Employee", "Department", "Present", "Late", "Left Early", "Absent", "On Leave", "Missing Clock-Out", "Total Hours"],
      (data.totals || []).map((t: any) => [
        t.fullName,
        t.departmentName,
        t.daysPresent,
        t.daysLate,
        t.daysLeftEarly,
        t.daysAbsent,
        t.daysOnLeave,
        t.daysMissingClockOut,
        t.totalHours,
      ]),
    );

    const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${dailyXml}
${totalsXml}
</Workbook>`;
    const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${from}-to-${to}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const submitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cReason.trim()) {
      notify("error", "Correction reason is required.");
      return;
    }
    setSaving(true);
    try {
      await adminApi.post("/hr/attendance/correct", {
        recordId: correctModal.id || undefined,
        employeeId: correctModal.employeeId,
        workDate: correctModal.workDate,
        clockInTime: cIn || undefined,
        clockOutTime: cOut || undefined,
        status: cStatus || undefined,
        reason: cReason.trim(),
      });
      notify("success", "Attendance record corrected and logged.");
      setCorrectModal(null);
      load();
    } catch (err: any) {
      notify("error", err?.message || "Failed to save correction.");
    } finally {
      setSaving(false);
    }
  };

  const summary = data?.todaySummary || { totalStaff: 0, clockedIn: 0, late: 0, absent: 0, onLeave: 0 };

  return (
    <div className="space-y-5 text-xs">
      {/* Today Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-4 rounded-2xl bg-white border border-slate-200">
          <div className="text-[11px] font-bold text-slate-500">Active Staff</div>
          <div className="text-2xl font-extrabold text-[#0A0060] mt-1">{summary.totalStaff}</div>
        </div>
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
          <div className="text-[11px] font-bold text-emerald-700">Clocked In Today</div>
          <div className="text-2xl font-extrabold text-emerald-900 mt-1">{summary.clockedIn}</div>
        </div>
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200">
          <div className="text-[11px] font-bold text-amber-700">Late Today</div>
          <div className="text-2xl font-extrabold text-amber-900 mt-1">{summary.late}</div>
        </div>
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200">
          <div className="text-[11px] font-bold text-rose-700">Absent Today</div>
          <div className="text-2xl font-extrabold text-rose-900 mt-1">{summary.absent}</div>
        </div>
        <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200">
          <div className="text-[11px] font-bold text-indigo-700">On Leave Today</div>
          <div className="text-2xl font-extrabold text-indigo-900 mt-1">{summary.onLeave}</div>
        </div>
      </div>

      {/* Filters & Exports */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-end gap-3 justify-between">
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">From</label>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">To</label>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Department</label>
            <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-xl bg-white">
              <option value="">All Departments</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Staff Member</label>
            <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-xl bg-white">
              <option value="">All Staff</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
            </select>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={exportCsv} className="px-3 py-2 rounded-xl border border-slate-200 font-bold hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer">
            <Download className="size-3.5" /> Export CSV
          </button>
          <button type="button" onClick={exportExcel} className="px-3 py-2 rounded-xl bg-[#0A0060] text-white font-bold hover:bg-[#120088] inline-flex items-center gap-1.5 cursor-pointer">
            <Download className="size-3.5" /> Export Excel
          </button>
        </div>
      </div>

      {/* Totals per person */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 font-extrabold text-[#0A0060]">
          Totals by Staff ({from} to {to})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Staff</th>
                <th className="px-3 py-2">Department</th>
                <th className="px-3 py-2">Present</th>
                <th className="px-3 py-2">Late</th>
                <th className="px-3 py-2">Absent</th>
                <th className="px-3 py-2">Missing Out</th>
                <th className="px-3 py-2 text-right">Total Hours</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.totals || []).map((t: any) => (
                <tr key={t.employeeId}>
                  <td className="px-3 py-2 font-bold text-slate-900">{t.fullName}</td>
                  <td className="px-3 py-2 text-slate-600">{t.departmentName}</td>
                  <td className="px-3 py-2 font-semibold text-emerald-700">{t.daysPresent}</td>
                  <td className="px-3 py-2 font-semibold text-amber-700">{t.daysLate}</td>
                  <td className="px-3 py-2 font-semibold text-rose-700">{t.daysAbsent}</td>
                  <td className="px-3 py-2 font-semibold text-rose-600">{t.daysMissingClockOut}</td>
                  <td className="px-3 py-2 text-right font-extrabold text-[#0A0060]">{t.totalHours}h</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daily log */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 font-extrabold text-[#0A0060]">
          Daily Attendance Log (Ghana Time — Africa/Accra)
        </div>
        {loading ? (
          <div className="p-8 text-center text-slate-400">Loading attendance...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Staff</th>
                  <th className="px-3 py-2">Clock In</th>
                  <th className="px-3 py-2">Clock Out</th>
                  <th className="px-3 py-2">Hours</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Audit / Note</th>
                  {canManage && <th className="px-3 py-2 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.rows || []).map((r: any, idx: number) => (
                  <tr key={`${r.employeeId}-${r.workDate}-${idx}`}>
                    <td className="px-3 py-2 font-mono">{r.workDate}</td>
                    <td className="px-3 py-2">
                      <div className="font-bold text-slate-900">{r.fullName}</div>
                      <div className="text-[10px] text-slate-500">{r.departmentName}</div>
                    </td>
                    <td className="px-3 py-2 font-semibold">{fmtAccraTime(r.clockInAt)}</td>
                    <td className="px-3 py-2 font-semibold">{fmtAccraTime(r.clockOutAt)}</td>
                    <td className="px-3 py-2">{fmtMinutes(r.totalMinutes)}</td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadgeClass(r.status)}`}>
                        {r.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[11px] text-slate-500">
                      {r.correctionReason ? (
                        <span title={`Corrected by ${r.correctedBy}`}>Corrected: {r.correctionReason}</span>
                      ) : r.note ? (
                        <span>{r.note}</span>
                      ) : r.ipAddress ? (
                        <span className="font-mono text-[10px]">IP: {r.ipAddress}</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    {canManage && (
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setCorrectModal(r);
                            setCIn(r.clockInAt ? fmtAccraTime(r.clockInAt) : "08:30");
                            setCOut(r.clockOutAt ? fmtAccraTime(r.clockOutAt) : "17:00");
                            setCStatus("");
                            setCReason("");
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 hover:border-[#0A0060] font-bold cursor-pointer"
                        >
                          Correct
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Correction Modal */}
      {correctModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={submitCorrection} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="font-extrabold text-sm text-[#0A0060]">
                Correct Attendance — {correctModal.fullName} ({correctModal.workDate})
              </h3>
              <button type="button" onClick={() => setCorrectModal(null)} className="text-slate-400 cursor-pointer"><X className="size-4" /></button>
            </div>
            <p className="text-[11px] text-slate-500">Original clock-in/out timestamps are preserved and every correction is recorded in the Audit Log.</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Clock In (HH:MM)</label>
                <input type="time" value={cIn} onChange={(e) => setCIn(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label className="block font-bold mb-1">Clock Out (HH:MM)</label>
                <input type="time" value={cOut} onChange={(e) => setCOut(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
            </div>
            <div>
              <label className="block font-bold mb-1">Override Status (optional)</label>
              <select value={cStatus} onChange={(e) => setCStatus(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                <option value="">Auto-calculate from working hours</option>
                <option value="ON_TIME">ON_TIME</option>
                <option value="LATE">LATE</option>
                <option value="LEFT_EARLY">LEFT_EARLY</option>
                <option value="ABSENT">ABSENT</option>
                <option value="ON_LEAVE">ON_LEAVE</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Reason for Correction *</label>
              <textarea required rows={2} value={cReason} onChange={(e) => setCReason(e.target.value)} placeholder="e.g. Staff forgot to clock out before leaving" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCorrectModal(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#0A0060] text-white font-bold cursor-pointer">
                {saving ? "Saving..." : "Save Correction"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// =========================================================
// 2. ENHANCED KNOWLEDGE HUB TAB
// =========================================================
export function HrKnowledgeHubTab({
  canManage,
  employees,
  departments,
  notify,
}: {
  canManage: boolean;
  employees: any[];
  departments: any[];
  notify: (type: "success" | "error", text: string) => void;
}) {
  const [articles, setArticles] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [sectionFilter, setSectionFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [playingVideoUrl, setPlayingVideoUrl] = useState<string | null>(null);

  // Article modal
  const [articleModal, setArticleModal] = useState(false);
  const [editingArticle, setEditingArticle] = useState<any>(null);
  const [artTitle, setArtTitle] = useState("");
  const [artCat, setArtCat] = useState("SOP / Guide");
  const [artSectionId, setArtSectionId] = useState("");
  const [artSortOrder, setArtSortOrder] = useState("0");
  const [artContent, setArtContent] = useState("");
  const [artLinks, setArtLinks] = useState<{ id: string; title: string; url: string; type: string }[]>([]);
  const [artAttachments, setArtAttachments] = useState<PrivateAttachmentMeta[]>([]);

  // Category modal
  const [catModal, setCatModal] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState("");

  // Section modal
  const [secModal, setSecModal] = useState(false);
  const [editingSec, setEditingSec] = useState<any>(null);
  const [secTitle, setSecTitle] = useState("");
  const [secDesc, setSecDesc] = useState("");

  // Assign modal & Progress modal
  const [assignTarget, setAssignTarget] = useState<{ articleId?: string; sectionId?: string; title: string } | null>(null);
  const [assignMode, setAssignMode] = useState<"employees" | "department">("employees");
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState("");
  const [assignDueDate, setAssignDueDate] = useState("");
  const [progressModal, setProgressModal] = useState<{ title: string; rows: any[] } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (categoryFilter !== "ALL") qs.set("category", categoryFilter);
      const [artRes, catRes, secRes] = await Promise.all([
        adminApi.get<{ data: any[] }>(`/hr/knowledge?${qs.toString()}`),
        adminApi.get<{ data: any[] }>("/hr/knowledge/categories"),
        adminApi.get<{ data: any[] }>("/hr/knowledge/sections"),
      ]);
      setArticles(Array.isArray(artRes?.data) ? artRes.data : []);
      setCategories(Array.isArray(catRes?.data) ? catRes.data : []);
      setSections(Array.isArray(secRes?.data) ? secRes.data : []);
    } catch (err: any) {
      notify("error", err?.message || "Failed to load Knowledge Hub.");
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openArticleModal = (art?: any) => {
    if (art) {
      setEditingArticle(art);
      setArtTitle(art.title || "");
      setArtCat(art.category || categories[0]?.name || "SOP / Guide");
      setArtSectionId(art.section_id || "");
      setArtSortOrder(String(art.sort_order ?? 0));
      setArtContent(art.content || "");
      setArtLinks(Array.isArray(art.links) ? art.links : []);
      setArtAttachments(Array.isArray(art.attachments) ? art.attachments : []);
    } else {
      setEditingArticle(null);
      setArtTitle("");
      setArtCat(categories[0]?.name || "SOP / Guide");
      setArtSectionId("");
      setArtSortOrder("0");
      setArtContent("");
      setArtLinks([]);
      setArtAttachments([]);
    }
    setArticleModal(true);
  };

  const saveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        title: artTitle,
        category: artCat,
        sectionId: artSectionId || null,
        sortOrder: Number(artSortOrder) || 0,
        content: artContent,
        links: artLinks,
        attachments: artAttachments,
      };
      if (editingArticle) {
        await adminApi.patch(`/hr/knowledge/${editingArticle.id}`, payload);
        notify("success", "Article updated.");
      } else {
        await adminApi.post("/hr/knowledge", payload);
        notify("success", "Article created.");
      }
      setArticleModal(false);
      loadAll();
    } catch (err: any) {
      notify("error", err?.message || "Failed to save article.");
    }
  };

  const deleteOrArchiveArticle = async (art: any) => {
    const hasHistory = (art._count?.assignments ?? 0) > 0;
    const msg = hasHistory
      ? `Are you sure you want to archive "${art.title}"? (Staff training history will be kept.)`
      : `Are you sure you want to delete "${art.title}"?`;
    if (!window.confirm(msg)) return;
    try {
      const res = await adminApi.delete<{ archived?: boolean; message?: string }>(`/hr/knowledge/${art.id}`);
      notify("success", res?.message || (res?.archived ? "Article archived." : "Article deleted."));
      loadAll();
    } catch (err: any) {
      notify("error", err?.message || "Failed to remove article.");
    }
  };

  const moveLink = (idx: number, dir: -1 | 1) => {
    const next = [...artLinks];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setArtLinks(next);
  };

  const visibleArticles = useMemo(() => {
    if (sectionFilter === "ALL") return articles;
    if (sectionFilter === "NONE") return articles.filter((a) => !a.section_id);
    return articles.filter((a) => a.section_id === sectionFilter);
  }, [articles, sectionFilter]);

  return (
    <div className="space-y-5 text-xs">
      {/* Top Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center flex-1 min-w-[220px]">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="size-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search titles, text, or link titles..."
              className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-xl"
            />
          </div>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-xl bg-white">
            <option value="ALL">All Categories</option>
            {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>
          <select value={sectionFilter} onChange={(e) => setSectionFilter(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-xl bg-white">
            <option value="ALL">All Training Sections</option>
            {sections.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            <option value="NONE">Standalone Guides</option>
          </select>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setCatModal(true)} className="px-3 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
              Categories
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingSec(null);
                setSecTitle("");
                setSecDesc("");
                setSecModal(true);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer"
            >
              + Training Section
            </button>
            <button
              type="button"
              onClick={() => openArticleModal()}
              className="px-3 py-2 rounded-xl bg-[#0A0060] text-white font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="size-3.5" /> Add Article
            </button>
          </div>
        )}
      </div>

      {/* Training Sections Cards */}
      {sections.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {sections.map((sec) => (
            <div key={sec.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase text-[#F4740D]">Training Section</span>
                  <h4 className="font-extrabold text-sm text-[#0A0060]">{sec.title}</h4>
                  {sec.description && <p className="text-slate-600 mt-0.5">{sec.description}</p>}
                </div>
                {canManage && (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSec(sec);
                        setSecTitle(sec.title);
                        setSecDesc(sec.description || "");
                        setSecModal(true);
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                      title="Edit section"
                    >
                      <Edit2 className="size-3" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Are you sure you want to delete/archive section "${sec.title}"?`)) return;
                        try {
                          const r = await adminApi.delete<{ archived?: boolean }>(`/hr/knowledge/sections/${sec.id}`);
                          notify("success", r?.archived ? "Section archived (history preserved)." : "Section deleted.");
                          loadAll();
                        } catch (err: any) {
                          notify("error", err?.message || "Failed to remove section.");
                        }
                      }}
                      className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete section"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                )}
              </div>
              <div className="text-[11px] text-slate-500">{sec.articles?.length || 0} module(s) in order</div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" onClick={() => setSectionFilter(sec.id)} className="px-2.5 py-1 rounded-lg bg-slate-100 font-bold cursor-pointer">
                  View Modules
                </button>
                {canManage && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setAssignTarget({ sectionId: sec.id, title: sec.title });
                        setSelectedEmpIds([]);
                        setSelectedDeptId("");
                        setAssignDueDate("");
                      }}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 text-[#0A0060] font-bold cursor-pointer"
                    >
                      Assign Section
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminApi.get<{ data: any[] }>(`/hr/knowledge/progress?sectionId=${sec.id}`);
                        setProgressModal({ title: sec.title, rows: res?.data || [] });
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 font-bold cursor-pointer"
                    >
                      Completions
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Articles List */}
      {loading ? (
        <div className="p-8 text-center text-slate-400">Loading Knowledge Hub...</div>
      ) : visibleArticles.length === 0 ? (
        <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-500">
          No articles match your filters.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleArticles.map((art) => (
            <div key={art.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-[#0A0060] text-[10px] font-bold">{art.category}</span>
                    {art.section?.title && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold">
                        Section: {art.section.title}
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 mt-1">{art.title}</h3>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await adminApi.post(`/hr/me/training/${art.id}/complete`, {});
                        notify("success", `Marked "${art.title}" as completed.`);
                      } catch (err: any) {
                        notify("error", err?.message || "Could not mark completed.");
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="size-3.5" /> Mark as completed
                  </button>
                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setAssignTarget({ articleId: art.id, title: art.title });
                          setSelectedEmpIds([]);
                          setSelectedDeptId("");
                          setAssignDueDate("");
                        }}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 text-[#0A0060] font-bold cursor-pointer"
                      >
                        Assign
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await adminApi.get<{ data: any[] }>(`/hr/knowledge/progress?articleId=${art.id}`);
                          setProgressModal({ title: art.title, rows: res?.data || [] });
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 font-bold cursor-pointer"
                      >
                        Who completed
                      </button>
                      <button type="button" onClick={() => openArticleModal(art)} className="px-2.5 py-1 rounded-lg border border-slate-200 font-bold cursor-pointer inline-flex items-center gap-1">
                        <Edit2 className="size-3" /> Edit
                      </button>
                      <button type="button" onClick={() => deleteOrArchiveArticle(art)} className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 font-bold cursor-pointer inline-flex items-center gap-1">
                        <Trash2 className="size-3" /> {(art._count?.assignments ?? 0) > 0 ? "Archive" : "Delete"}
                      </button>
                    </>
                  )}
                </div>
              </div>

              <p className="text-slate-700 whitespace-pre-line">{art.content}</p>

              {/* Links */}
              {Array.isArray(art.links) && art.links.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Study Links (in order)</div>
                  <div className="flex flex-wrap gap-2">
                    {art.links.map((lnk: any, idx: number) => {
                      const ytEmbed = getYouTubeEmbedUrl(lnk.url);
                      return (
                        <div key={lnk.id || idx} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                          <span className="text-[10px] font-bold text-slate-400">#{idx + 1}</span>
                          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold">{lnk.type}</span>
                          {ytEmbed ? (
                            <button
                              type="button"
                              onClick={() => setPlayingVideoUrl(ytEmbed)}
                              className="font-bold text-[#0A0060] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Play className="size-3 text-rose-600" /> {lnk.title}
                            </button>
                          ) : (
                            <a href={lnk.url} target="_blank" rel="noopener noreferrer" className="font-bold text-[#0A0060] hover:underline inline-flex items-center gap-1">
                              {lnk.title} <ExternalLink className="size-3" />
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Private Attachments */}
              {Array.isArray(art.attachments) && art.attachments.length > 0 && (
                <div className="pt-1">
                  <PrivateAttachmentsField
                    entityType="HR_DOCUMENT"
                    entityId={art.id}
                    value={art.attachments}
                    readOnly
                    label="Attachments"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* YouTube Preview Modal */}
      {playingVideoUrl && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-4 space-y-3">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-[#0A0060]">Training Video Preview</span>
              <button type="button" onClick={() => setPlayingVideoUrl(null)} className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"><X className="size-4" /></button>
            </div>
            <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
              <iframe src={playingVideoUrl} className="w-full h-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Article Modal */}
      {articleModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={saveArticle} className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="font-extrabold text-sm text-[#0A0060]">{editingArticle ? "Edit Article" : "New Knowledge / Training Article"}</h3>
              <button type="button" onClick={() => setArticleModal(false)} className="cursor-pointer"><X className="size-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">Title *</label>
                <input required value={artTitle} onChange={(e) => setArtTitle(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label className="block font-bold mb-1">Category *</label>
                <select value={artCat} onChange={(e) => setArtCat(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                  {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Training Section (optional)</label>
                <select value={artSectionId} onChange={(e) => setArtSectionId(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                  <option value="">-- Standalone Article --</option>
                  {sections.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Order in Section</label>
                <input type="number" value={artSortOrder} onChange={(e) => setArtSortOrder(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">Content / Instructions *</label>
                <textarea required rows={4} value={artContent} onChange={(e) => setArtContent(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
            </div>

            {/* Links Manager */}
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex justify-between items-center">
                <span className="font-bold text-slate-700">Study Links (http/https only)</span>
                <button
                  type="button"
                  onClick={() => setArtLinks([...artLinks, { id: `lnk-${Date.now()}`, title: "", url: "", type: "YouTube" }])}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                >
                  + Add Link
                </button>
              </div>
              {artLinks.map((lnk, idx) => (
                <div key={lnk.id || idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2 rounded-xl border border-slate-200">
                  <input
                    placeholder="Link title"
                    value={lnk.title}
                    onChange={(e) => setArtLinks(artLinks.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)))}
                    className="sm:col-span-4 px-2 py-1.5 border border-slate-200 rounded-lg"
                  />
                  <input
                    placeholder="https://..."
                    value={lnk.url}
                    onChange={(e) => setArtLinks(artLinks.map((x, i) => (i === idx ? { ...x, url: e.target.value } : x)))}
                    className="sm:col-span-4 px-2 py-1.5 border border-slate-200 rounded-lg"
                  />
                  <select
                    value={lnk.type}
                    onChange={(e) => setArtLinks(artLinks.map((x, i) => (i === idx ? { ...x, type: e.target.value } : x)))}
                    className="sm:col-span-2 px-2 py-1.5 border border-slate-200 rounded-lg bg-white"
                  >
                    <option>YouTube</option>
                    <option>Video</option>
                    <option>Website</option>
                    <option>Google Drive</option>
                    <option>PDF</option>
                    <option>Other</option>
                  </select>
                  <div className="sm:col-span-2 flex justify-end gap-1">
                    <button type="button" onClick={() => moveLink(idx, -1)} className="p-1.5 rounded border border-slate-200 cursor-pointer" title="Move up"><ArrowUp className="size-3" /></button>
                    <button type="button" onClick={() => moveLink(idx, 1)} className="p-1.5 rounded border border-slate-200 cursor-pointer" title="Move down"><ArrowDown className="size-3" /></button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!window.confirm(`Are you sure you want to delete link "${lnk.title || "this link"}"?`)) return;
                        setArtLinks(artLinks.filter((_, i) => i !== idx));
                      }}
                      className="p-1.5 rounded border border-rose-200 text-rose-600 cursor-pointer"
                      title="Delete link"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <PrivateAttachmentsField
              label="Optional Slides / PDF Attachments (Private Storage)"
              entityType="HR_DOCUMENT"
              entityId={editingArticle?.id || "knowledge"}
              value={artAttachments}
              onChange={setArtAttachments}
            />

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setArticleModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0A0060] text-white font-bold cursor-pointer">Save Article</button>
            </div>
          </form>
        </div>
      )}

      {/* Categories Modal */}
      {catModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-extrabold text-sm text-[#0A0060]">Manage Categories</h3>
              <button type="button" onClick={() => setCatModal(false)} className="cursor-pointer"><X className="size-4" /></button>
            </div>
            <div className="flex gap-2">
              <input value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="New category name" className="flex-1 px-3 py-2 border border-slate-200 rounded-xl" />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await adminApi.post("/hr/knowledge/categories", { name: newCatName });
                    setNewCatName("");
                    loadAll();
                  } catch (err: any) {
                    notify("error", err?.message || "Could not add category.");
                  }
                }}
                className="px-3 py-2 rounded-xl bg-[#0A0060] text-white font-bold cursor-pointer"
              >
                Add
              </button>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {categories.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200">
                  {editingCatId === c.id ? (
                    <input value={editingCatName} onChange={(e) => setEditingCatName(e.target.value)} className="flex-1 px-2 py-1 border border-slate-300 rounded" />
                  ) : (
                    <span className="font-bold">{c.name}</span>
                  )}
                  <div className="flex gap-1">
                    {editingCatId === c.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApi.patch(`/hr/knowledge/categories/${c.id}`, { name: editingCatName });
                          setEditingCatId(null);
                          loadAll();
                        }}
                        className="px-2 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        Save
                      </button>
                    ) : (
                      <button type="button" onClick={() => { setEditingCatId(c.id); setEditingCatName(c.name); }} className="p-1.5 rounded border border-slate-200 cursor-pointer"><Edit2 className="size-3" /></button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Are you sure you want to delete category "${c.name}"?`)) return;
                        try {
                          await adminApi.delete(`/hr/knowledge/categories/${c.id}`);
                          loadAll();
                        } catch (err: any) {
                          notify("error", err?.message || "Cannot delete category in use.");
                        }
                      }}
                      className="p-1.5 rounded border border-rose-200 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Section Modal */}
      {secModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                if (editingSec) {
                  await adminApi.patch(`/hr/knowledge/sections/${editingSec.id}`, { title: secTitle, description: secDesc });
                  notify("success", "Training section updated.");
                } else {
                  await adminApi.post("/hr/knowledge/sections", { title: secTitle, description: secDesc });
                  notify("success", "Training section created.");
                }
                setSecModal(false);
                loadAll();
              } catch (err: any) {
                notify("error", err?.message || "Failed to save section.");
              }
            }}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-extrabold text-sm text-[#0A0060]">{editingSec ? "Edit Training Section" : "New Training Section"}</h3>
              <button type="button" onClick={() => setSecModal(false)} className="cursor-pointer"><X className="size-4" /></button>
            </div>
            <div>
              <label className="block font-bold mb-1">Section Title *</label>
              <input required value={secTitle} onChange={(e) => setSecTitle(e.target.value)} placeholder="e.g. Amadeus Training" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block font-bold mb-1">Description</label>
              <textarea rows={2} value={secDesc} onChange={(e) => setSecDesc(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSecModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0A0060] text-white font-bold cursor-pointer">Save</button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Training Modal */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await adminApi.post<{ data: any }>("/hr/knowledge/assign", {
                  articleId: assignTarget.articleId,
                  sectionId: assignTarget.sectionId,
                  employeeIds: assignMode === "employees" ? selectedEmpIds : undefined,
                  departmentId: assignMode === "department" ? selectedDeptId : undefined,
                  dueDate: assignDueDate || undefined,
                });
                const warns = res?.data?.unlinkedWarnings || [];
                notify(
                  "success",
                  `Assigned to ${res?.data?.employeesCount || 0} staff.${warns.length ? ` Note: no login found for ${warns.join(", ")}.` : ""}`,
                );
                setAssignTarget(null);
              } catch (err: any) {
                notify("error", err?.message || "Failed to assign training.");
              }
            }}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-extrabold text-sm text-[#0A0060]">Assign Training: {assignTarget.title}</h3>
              <button type="button" onClick={() => setAssignTarget(null)} className="cursor-pointer"><X className="size-4" /></button>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setAssignMode("employees")} className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${assignMode === "employees" ? "bg-[#0A0060] text-white" : "bg-slate-100"}`}>Specific Staff</button>
              <button type="button" onClick={() => setAssignMode("department")} className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${assignMode === "department" ? "bg-[#0A0060] text-white" : "bg-slate-100"}`}>Whole Department</button>
            </div>
            {assignMode === "employees" ? (
              <div className="max-h-44 overflow-y-auto space-y-1.5 border border-slate-200 rounded-xl p-2">
                {employees.map((emp) => (
                  <label key={emp.id} className="flex items-center gap-2 p-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedEmpIds.includes(emp.id)}
                      onChange={() =>
                        setSelectedEmpIds((p) => (p.includes(emp.id) ? p.filter((x) => x !== emp.id) : [...p, emp.id]))
                      }
                    />
                    <span>{emp.full_name} ({emp.department_name || "Staff"})</span>
                  </label>
                ))}
              </div>
            ) : (
              <select value={selectedDeptId} onChange={(e) => setSelectedDeptId(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                <option value="">Select Department</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            )}
            <div>
              <label className="block font-bold mb-1">Due Date (optional)</label>
              <input type="date" value={assignDueDate} onChange={(e) => setAssignDueDate(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAssignTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0A0060] text-white font-bold cursor-pointer">Assign &amp; Notify</button>
            </div>
          </form>
        </div>
      )}

      {/* Completions Modal */}
      {progressModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-extrabold text-sm text-[#0A0060]">Training Completions — {progressModal.title}</h3>
              <button type="button" onClick={() => setProgressModal(null)} className="cursor-pointer"><X className="size-4" /></button>
            </div>
            {progressModal.rows.length === 0 ? (
              <p className="text-slate-500">No staff assigned or completed yet.</p>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {progressModal.rows.map((r) => (
                  <div key={r.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{r.employee?.full_name}</div>
                      <div className="text-[11px] text-slate-500">{r.article?.title}</div>
                    </div>
                    <div className="text-right">
                      {r.completed_at ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          Completed {new Date(r.completed_at).toLocaleDateString("en-GB")}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                          Pending {r.due_date ? `(Due ${String(r.due_date).slice(0, 10)})` : ""}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================
// 3. MY HR SELF-SERVICE: ATTENDANCE, MY TRAINING & DOC REQUESTS
// =========================================================
export function HrMyTrainingAndAttendance({
  docRequests,
  onReloadMyHr,
  notify,
}: {
  docRequests: any[];
  onReloadMyHr: () => void;
  notify: (type: "success" | "error", text: string) => void;
}) {
  const [att, setAtt] = useState<any>(null);
  const [training, setTraining] = useState<any>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [uploadFiles, setUploadFiles] = useState<PrivateAttachmentMeta[]>([]);
  const [playingVideo, setPlayingVideo] = useState<string | null>(null);

  const loadSelf = useCallback(async () => {
    try {
      const [attRes, trRes] = await Promise.all([
        adminApi.get<{ data: any }>("/hr/me/attendance"),
        adminApi.get<{ data: any }>("/hr/me/training"),
      ]);
      setAtt(attRes?.data || null);
      setTraining(trRes?.data || null);
    } catch {
      // keep safe defaults
    }
  }, []);

  useEffect(() => {
    loadSelf();
  }, [loadSelf]);

  return (
    <div className="space-y-5 text-xs">
      {/* My Attendance */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-extrabold text-sm text-[#0A0060]">My Attendance (Ghana Time)</h3>
            <p className="text-slate-500">
              {att?.todayRecord?.clock_in_at
                ? `Clocked in at ${fmtAccraTime(att.todayRecord.clock_in_at)}${att.todayRecord.clock_out_at ? ` · Clocked out at ${fmtAccraTime(att.todayRecord.clock_out_at)}` : ""}`
                : "You have not clocked in yet today."}
            </p>
          </div>
          {att?.employeeLinked && (
            !att?.todayRecord?.clock_in_at ? (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await adminApi.post("/hr/me/attendance/clock-in", {});
                    notify("success", "Clocked in for today.");
                    loadSelf();
                  } catch (err: any) {
                    notify("error", err?.message || "Clock in failed.");
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-[#0A0060] text-white font-bold cursor-pointer"
              >
                Clock In Now
              </button>
            ) : !att?.todayRecord?.clock_out_at ? (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await adminApi.post("/hr/me/attendance/clock-out", {});
                    notify("success", "Clocked out for today.");
                    loadSelf();
                  } catch (err: any) {
                    notify("error", err?.message || "Clock out failed.");
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-500 text-white font-bold cursor-pointer"
              >
                Clock Out Now
              </button>
            ) : null
          )}
        </div>
        {Array.isArray(att?.history) && att.history.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-1.5">Date</th>
                  <th className="px-3 py-1.5">In</th>
                  <th className="px-3 py-1.5">Out</th>
                  <th className="px-3 py-1.5">Hours</th>
                  <th className="px-3 py-1.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {att.history.slice(0, 10).map((r: any) => (
                  <tr key={r.id}>
                    <td className="px-3 py-1.5 font-mono">{String(r.work_date).slice(0, 10)}</td>
                    <td className="px-3 py-1.5">{fmtAccraTime(r.clock_in_at)}</td>
                    <td className="px-3 py-1.5">{fmtAccraTime(r.clock_out_at)}</td>
                    <td className="px-3 py-1.5">{fmtMinutes(r.total_minutes)}</td>
                    <td className="px-3 py-1.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadgeClass(r.status)}`}>
                        {r.status.replace(/_/g, " ")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Documents Requested From You */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h3 className="font-extrabold text-sm text-[#0A0060]">Documents Requested From You</h3>
        {docRequests.length === 0 ? (
          <p className="text-slate-500">No pending or recent document requests.</p>
        ) : (
          <div className="space-y-2">
            {docRequests.map((dr) => (
              <div key={dr.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{dr.document_name}</div>
                    <div className="text-[11px] text-slate-500">
                      Due: {dr.due_date ? String(dr.due_date).slice(0, 10) : "No due date"} · Status: <strong>{dr.status}</strong>
                    </div>
                    {dr.review_note && dr.status === "REJECTED" && (
                      <div className="text-rose-700 font-semibold mt-0.5 inline-flex items-center gap-1">
                        <AlertTriangle className="size-3.5" /> Rejected: {dr.review_note}
                      </div>
                    )}
                  </div>
                  {(dr.status === "REQUESTED" || dr.status === "REJECTED") && (
                    <button
                      type="button"
                      onClick={() => {
                        setUploadingId(dr.id);
                        setUploadFiles([]);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#0A0060] text-white font-bold cursor-pointer"
                    >
                      Upload Document
                    </button>
                  )}
                </div>

                {uploadingId === dr.id && (
                  <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                    <PrivateAttachmentsField
                      label="Upload requested file (Private Storage)"
                      entityType="HR_DOCUMENT"
                      entityId={dr.id}
                      value={uploadFiles}
                      onChange={setUploadFiles}
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setUploadingId(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 font-bold cursor-pointer">Cancel</button>
                      <button
                        type="button"
                        disabled={uploadFiles.length === 0}
                        onClick={async () => {
                          try {
                            await adminApi.post(`/hr/me/doc-requests/${dr.id}/upload`, { attachment: uploadFiles[0] });
                            notify("success", "Document uploaded and HR notified.");
                            setUploadingId(null);
                            onReloadMyHr();
                          } catch (err: any) {
                            notify("error", err?.message || "Upload failed.");
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold disabled:opacity-50 cursor-pointer"
                      >
                        Submit Upload
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* My Training */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h3 className="font-extrabold text-sm text-[#0A0060]">My Training</h3>
        {!training?.assignments?.length ? (
          <p className="text-slate-500">No training assigned to you right now.</p>
        ) : (
          <div className="space-y-2">
            {training.assignments.map((a: any) => (
              <div key={a.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{a.article?.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {a.article?.section?.title ? `Section: ${a.article.section.title} · ` : ""}
                      Due: {a.due_date ? String(a.due_date).slice(0, 10) : "Flexible"}
                    </div>
                  </div>
                  {a.completed_at ? (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                      Completed {new Date(a.completed_at).toLocaleDateString("en-GB")}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.post(`/hr/me/training/${a.article_id}/complete`, {});
                        notify("success", "Training marked as completed.");
                        loadSelf();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Mark as completed
                    </button>
                  )}
                </div>
                {Array.isArray(a.article?.links) && a.article.links.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {a.article.links.map((lnk: any, idx: number) => {
                      const yt = getYouTubeEmbedUrl(lnk.url);
                      return yt ? (
                        <button key={idx} type="button" onClick={() => setPlayingVideo(yt)} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-[#0A0060] inline-flex items-center gap-1 cursor-pointer">
                          <Play className="size-3 text-rose-600" /> {lnk.title}
                        </button>
                      ) : (
                        <a key={idx} href={lnk.url} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-[#0A0060] inline-flex items-center gap-1">
                          {lnk.title} <ExternalLink className="size-3" />
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {playingVideo && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-4 space-y-3">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-[#0A0060]">Training Video Preview</span>
              <button type="button" onClick={() => setPlayingVideo(null)} className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"><X className="size-4" /></button>
            </div>
            <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
              <iframe src={playingVideo} className="w-full h-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
