"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  LayoutGrid,
  List as ListIcon,
  ArrowRight,
  Trash2,
  AlertTriangle,
  Clock,
  Plane,
  UserCheck,
} from "lucide-react";
import { getAdminSession } from "@/lib/auth";

export const JOURNEY_STAGES = [
  { key: "COUNSELLING", label: "Counselling", color: "bg-indigo-600", badge: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  { key: "COLLECTING_DOCUMENTS", label: "Collecting Documents", color: "bg-amber-600", badge: "bg-amber-50 text-amber-700 border-amber-200" },
  { key: "APPLICATION_SUBMITTED", label: "Application Submitted", color: "bg-blue-600", badge: "bg-blue-50 text-blue-700 border-blue-200" },
  { key: "OFFER_RECEIVED", label: "Offer Received", color: "bg-purple-600", badge: "bg-purple-50 text-purple-700 border-purple-200" },
  { key: "VISA_PROCESSING", label: "Visa Processing", color: "bg-[#EA580C]", badge: "bg-orange-50 text-orange-700 border-orange-200" },
  { key: "ENROLLED", label: "Enrolled", color: "bg-emerald-600", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { key: "CLOSED", label: "Closed", color: "bg-slate-600", badge: "bg-slate-100 text-slate-700 border-slate-200" },
] as const;

export interface JourneyStudent {
  id: string;
  applicant_name: string;
  applicant_email: string;
  applicant_phone?: string;
  destination: string;
  course?: string;
  intake: string;
  stage: string;
  journey_stage?: string;
  assigned_consultant_id?: string | null;
  assigned_consultant_name?: string | null;
  daysInStage?: number;
  needsAttention?: boolean;
  needsAttentionReason?: string;
  linkedVisaCaseId?: string | null;
  sourceLabel?: string;
  documents: any[];
  tests: any[];
}

interface StudentJourneyBoardProps {
  students: JourneyStudent[];
  loading: boolean;
  canCreate: boolean;
  canUpdateStage: boolean;
  canDelete: boolean;
  onAddCase: (defaultStage?: string) => void;
  onSelectStudent: (student: any) => void;
  onDeleteStudent: (student: any) => void;
  onMoveStage: (studentId: string, toStage: string) => Promise<void>;
}

export function StudentJourneyBoard({
  students,
  loading,
  canCreate,
  canUpdateStage,
  canDelete,
  onAddCase,
  onSelectStudent,
  onDeleteStudent,
  onMoveStage,
}: StudentJourneyBoardProps) {
  const session = getAdminSession();
  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [tab, setTab] = useState<"all" | "mine" | "attention">("all");
  const [search, setSearch] = useState("");
  const [countryFilter, setCountryFilter] = useState("ALL");
  const [intakeFilter, setIntakeFilter] = useState("ALL");
  const [consultantFilter, setConsultantFilter] = useState("ALL");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);

  const countries = useMemo(
    () => Array.from(new Set(students.map((s) => s.destination).filter(Boolean))).sort(),
    [students]
  );
  const intakes = useMemo(
    () => Array.from(new Set(students.map((s) => s.intake).filter(Boolean))).sort(),
    [students]
  );
  const consultants = useMemo(
    () => Array.from(new Set(students.map((s) => s.assigned_consultant_name).filter(Boolean) as string[])).sort(),
    [students]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (tab === "mine") {
        const myName = (session?.name || "").toLowerCase();
        const myEmail = (session?.email || "").toLowerCase();
        const assigned = (s.assigned_consultant_name || "").toLowerCase();
        const matchesMe =
          s.assigned_consultant_id === session?.id ||
          (myName && assigned.includes(myName)) ||
          (myEmail && assigned.includes(myEmail));
        if (!matchesMe) return false;
      }
      if (tab === "attention" && !s.needsAttention) return false;
      if (countryFilter !== "ALL" && s.destination !== countryFilter) return false;
      if (intakeFilter !== "ALL" && s.intake !== intakeFilter) return false;
      if (consultantFilter !== "ALL" && s.assigned_consultant_name !== consultantFilter) return false;
      if (q) {
        const hay = `${s.applicant_name} ${s.applicant_email} ${s.destination} ${s.course || ""} ${s.intake}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, tab, search, countryFilter, intakeFilter, consultantFilter, session]);

  const getStageKey = (s: JourneyStudent) => s.journey_stage || "COUNSELLING";

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Student Journey Pipeline</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Drag cards between stages or switch to List view. Moving to Visa Processing links directly to the Visa Pipeline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canCreate && (
            <button
              type="button"
              onClick={() => onAddCase("COUNSELLING")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A0060] hover:bg-[#120088] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Plus className="size-3.5" />
              <span>New student case</span>
            </button>
          )}
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            <button
              type="button"
              onClick={() => setViewMode("board")}
              className={`px-2.5 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                viewMode === "board" ? "bg-white text-[#0A0060] shadow-xs" : "text-slate-500"
              }`}
            >
              <LayoutGrid className="size-3.5" /> Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`px-2.5 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                viewMode === "list" ? "bg-white text-[#0A0060] shadow-xs" : "text-slate-500"
              }`}
            >
              <ListIcon className="size-3.5" /> List
            </button>
          </div>
        </div>
      </div>

      {/* Tabs + Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "all", label: `All (${students.length})` },
            { id: "mine", label: "Assigned to me" },
            { id: "attention", label: `Needs attention (${students.filter((s) => s.needsAttention).length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                tab === t.id ? "bg-[#0A0060] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search student, course..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg w-48 focus:outline-none focus:border-[#0A0060]"
            />
          </div>
          <select value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
            <option value="ALL">All Countries</option>
            {countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={intakeFilter} onChange={(e) => setIntakeFilter(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
            <option value="ALL">All Intakes</option>
            {intakes.map((i) => <option key={i} value={i}>{i}</option>)}
          </select>
          <select value={consultantFilter} onChange={(e) => setConsultantFilter(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
            <option value="ALL">All Consultants</option>
            {consultants.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500">Loading student journey...</div>
      ) : viewMode === "board" ? (
        <div className="overflow-x-auto pb-4">
          <div className="grid grid-flow-col auto-cols-[270px] gap-4 min-w-max">
            {JOURNEY_STAGES.map((col) => {
              const colStudents = filtered.filter((s) => getStageKey(s) === col.key);
              const isOver = dragOverStage === col.key;
              return (
                <div
                  key={col.key}
                  onDragOver={(e) => {
                    if (!canUpdateStage) return;
                    e.preventDefault();
                    setDragOverStage(col.key);
                  }}
                  onDragLeave={() => setDragOverStage(null)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    setDragOverStage(null);
                    if (!canUpdateStage || !draggedId) return;
                    const id = draggedId;
                    setDraggedId(null);
                    await onMoveStage(id, col.key);
                  }}
                  className={`rounded-2xl border p-3 flex flex-col gap-3 min-h-[420px] transition-colors ${
                    isOver ? "border-[#EA580C] bg-orange-50/40" : "border-slate-200 bg-slate-50/70"
                  }`}
                >
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className={`size-2.5 rounded-full ${col.color}`} />
                      <h3 className="text-xs font-extrabold text-slate-800">{col.label}</h3>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-600">
                      {colStudents.length}
                    </span>
                  </div>

                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => onAddCase(col.key)}
                      className="w-full py-1.5 rounded-xl border border-dashed border-slate-300 hover:border-[#0A0060] text-[11px] font-bold text-slate-500 hover:text-[#0A0060] inline-flex items-center justify-center gap-1 cursor-pointer bg-white/60"
                    >
                      <Plus className="size-3" /> Add student case
                    </button>
                  )}

                  <div className="space-y-2.5 flex-1">
                    {colStudents.map((s) => (
                      <div
                        key={s.id}
                        draggable={canUpdateStage}
                        onDragStart={() => setDraggedId(s.id)}
                        className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-2xs hover:border-[#0A0060]/40 transition-all space-y-2 cursor-grab active:cursor-grabbing"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectStudent(s)}
                            className="text-left font-bold text-xs text-slate-900 hover:text-[#0A0060] cursor-pointer"
                          >
                            {s.applicant_name}
                          </button>
                          {s.needsAttention && (
                            <span title={s.needsAttentionReason || "Needs attention"} className="text-amber-600 shrink-0">
                              <AlertTriangle className="size-3.5" />
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] text-slate-600">
                          <span className="font-semibold text-slate-800">{s.destination}</span>
                          {s.course ? ` · ${s.course}` : ""}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                            {s.intake}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 inline-flex items-center gap-1">
                            <Clock className="size-2.5" /> {s.daysInStage ?? 0}d
                          </span>
                        </div>

                        {s.assigned_consultant_name && (
                          <div className="text-[10px] text-slate-500 inline-flex items-center gap-1">
                            <UserCheck className="size-3 text-slate-400" /> {s.assigned_consultant_name}
                          </div>
                        )}

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                          {(col.key === "VISA_PROCESSING" || s.linkedVisaCaseId) ? (
                            <Link
                              href={s.linkedVisaCaseId ? `/travelers/visa-pipeline?caseId=${s.linkedVisaCaseId}` : "/travelers/visa-pipeline"}
                              className="text-[10px] font-bold text-[#EA580C] hover:underline inline-flex items-center gap-1"
                            >
                              <Plane className="size-3" /> Visa Pipeline →
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectStudent(s)}
                              className="text-[10px] font-bold text-[#0A0060] hover:underline cursor-pointer"
                            >
                              Manage →
                            </button>
                          )}

                          {canUpdateStage && (
                            <select
                              aria-label="Change stage"
                              value={col.key}
                              onChange={(e) => onMoveStage(s.id, e.target.value)}
                              className="text-[10px] border border-slate-200 rounded px-1 py-0.5 bg-slate-50 text-slate-600 max-w-[105px]"
                            >
                              {JOURNEY_STAGES.map((st) => (
                                <option key={st.key} value={st.key}>{st.label}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-100 rounded-xl">
          <table className="w-full text-left border-collapse min-w-[850px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Destination & Course</th>
                <th className="px-4 py-3">Intake</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Consultant</th>
                <th className="px-4 py-3">Days</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">No student cases match filters.</td></tr>
              ) : filtered.map((s) => {
                const stMeta = JOURNEY_STAGES.find((x) => x.key === getStageKey(s)) || JOURNEY_STAGES[0];
                return (
                  <tr key={s.id} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span>{s.applicant_name}</span>
                        {s.needsAttention && (
                          <span title={s.needsAttentionReason}>
                            <AlertTriangle className="size-3.5 text-amber-600" />
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">{s.applicant_email}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900">{s.destination}</div>
                      <div className="text-[11px] text-slate-500">{s.course || "-"}</div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{s.intake}</td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${stMeta.badge}`}>
                        {stMeta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{s.assigned_consultant_name || "-"}</td>
                    <td className="px-4 py-3.5 text-slate-600">{s.daysInStage ?? 0}d</td>
                    <td className="px-4 py-3.5 text-right flex items-center justify-end gap-2">
                      {(stMeta.key === "VISA_PROCESSING" || s.linkedVisaCaseId) && (
                        <Link
                          href={s.linkedVisaCaseId ? `/travelers/visa-pipeline?caseId=${s.linkedVisaCaseId}` : "/travelers/visa-pipeline"}
                          className="px-2.5 py-1.5 bg-orange-50 text-[#EA580C] rounded-lg font-bold inline-flex items-center gap-1"
                        >
                          <Plane className="size-3" /> Visa
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectStudent(s)}
                        className="px-3 py-1.5 bg-[#0A0060] text-white font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        Manage <ArrowRight className="size-3" />
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteStudent(s)}
                          className="p-1.5 bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white rounded-lg cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
