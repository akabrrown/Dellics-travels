"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  GraduationCap,
  Building2,
  Plus,
  Search,
  Edit2,
  Trash2,
  MapPin,
  CheckCircle2,
  ArrowUpDown,
  MoveUp,
  MoveDown,
  X,
  Sparkles,
  RefreshCw,
  Award,
  Globe2,
  Banknote,
  FileCheck,
  AlertTriangle
} from "lucide-react";
import {
  CatalogSchool,
  DEFAULT_CATALOG_SCHOOLS
} from "@/lib/consult-catalog";
import {
  CATALOG_BADGES,
  createEmptyCatalogBadges,
  normalizeCatalogBadges,
  getActiveCatalogBadges,
  type CatalogBadgeKey,
} from "@dellics/config";
import {
  CatalogBadgeIcon,
  CatalogBadgePill,
  BADGE_LIGHT_COLOR_MAP,
} from "./CatalogBadgePill";
import { adminApi } from "@/lib/api";

type SortField = "name-asc" | "name-desc" | "recent" | "tuition";

const INTAKE_SEASONS = [
  "Fall / Autumn",
  "Spring",
  "Summer",
  "Winter",
  "Rolling",
];

const INTAKE_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

type SuccessChanceOption = "" | "High" | "Moderate" | "Low";

export function ConsultantCatalogManager() {
  const [schools, setSchools] = useState<CatalogSchool[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [levelFilter, setLevelFilter] = useState<string>("all");
  const [badgeFilter, setBadgeFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortField>("recent");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSchoolId, setEditingSchoolId] = useState<string | null>(null);
  const [schoolToDelete, setSchoolToDelete] = useState<CatalogSchool | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Multi-intake builder state
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const intakeYears = useMemo(
    () => [currentYear, currentYear + 1, currentYear + 2, currentYear + 3],
    [currentYear]
  );
  const [selectedIntakes, setSelectedIntakes] = useState<string[]>([]);
  const [intakeMode, setIntakeMode] = useState<"season" | "month">("season");
  const [intakeSeason, setIntakeSeason] = useState<string>("Fall / Autumn");
  const [intakeMonth, setIntakeMonth] = useState<string>("September");
  const [intakeYear, setIntakeYear] = useState<number>(currentYear);

  // Form State
  const [formData, setFormData] = useState({
    name: "",
    level: "Undergraduate & Postgraduate" as "Undergraduate" | "Postgraduate" | "Undergraduate & Postgraduate" | "Master's" | "PhD / Doctorate",
    programmes: "",
    location: "",
    city: "",
    tuition: "",
    applicationFee: "",
    ranking: "",
    scholarshipCoverage: "",
    successChance: "" as SuccessChanceOption,
    badges: createEmptyCatalogBadges(),
  });

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5000);
  };

  // 1. Load schools directly from NestJS API (no localStorage fallback)
  const loadSchools = async () => {
    setLoading(true);
    try {
      const res = await adminApi.get<{ success: boolean; data: CatalogSchool[] }>("/catalog/schools");
      if (res && res.data && Array.isArray(res.data) && res.data.length > 0) {
        setSchools(res.data);
      } else {
        setSchools(DEFAULT_CATALOG_SCHOOLS);
      }
    } catch (err: any) {
      showToast("Error connecting to catalog API: " + (err.message || "Failed to load"), "error");
      setSchools(DEFAULT_CATALOG_SCHOOLS);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSchools();
  }, []);

  // Open modal for new school
  const handleAddNew = () => {
    setEditingSchoolId(null);
    setSelectedIntakes([`Fall ${currentYear}`]);
    setIntakeMode("season");
    setIntakeSeason("Fall / Autumn");
    setIntakeMonth("September");
    setIntakeYear(currentYear);
    setFormData({
      name: "",
      level: "Undergraduate & Postgraduate",
      programmes: "",
      location: "",
      city: "",
      tuition: "",
      applicationFee: "",
      ranking: "",
      scholarshipCoverage: "",
      successChance: "",
      badges: createEmptyCatalogBadges(),
    });
    setIsModalOpen(true);
  };

  // Open modal for edit
  const handleEdit = (school: CatalogSchool) => {
    setEditingSchoolId(school.id);
    if (school.intake) {
      const parsed = school.intake.split(/[,/]/).map((s) => s.trim()).filter(Boolean);
      setSelectedIntakes(parsed.length > 0 ? parsed : [`Fall ${currentYear}`]);
    } else {
      setSelectedIntakes([`Fall ${currentYear}`]);
    }
    setIntakeMode("season");
    setIntakeSeason("Fall / Autumn");
    setIntakeMonth("September");
    setIntakeYear(currentYear);

    setFormData({
      name: school.name,
      level: school.level,
      programmes: Array.isArray(school.programmes) ? school.programmes.join(", ") : "",
      location: school.location || school.country || "",
      city: school.city || "",
      tuition: school.tuition || "",
      applicationFee: school.applicationFee || "",
      ranking: school.ranking || "",
      scholarshipCoverage: school.scholarshipCoverage || "",
      successChance: (school.successChance as SuccessChanceOption) || "",
      badges: normalizeCatalogBadges(school.badges),
    });
    setIsModalOpen(true);
  };

  // Intake pill helpers
  const handleAddIntake = () => {
    const labelClean =
      intakeMode === "month"
        ? intakeMonth
        : intakeSeason === "Fall / Autumn"
        ? "Fall"
        : intakeSeason;
    const formatted = `${labelClean} ${intakeYear}`;
    if (!selectedIntakes.includes(formatted)) {
      setSelectedIntakes([...selectedIntakes, formatted]);
    }
  };

  const handleRemoveIntake = (intakeToRemove: string) => {
    setSelectedIntakes(selectedIntakes.filter((i) => i !== intakeToRemove));
  };

  // Delete School via API
  const handleDelete = (school: CatalogSchool) => {
    setSchoolToDelete(school);
  };

  const confirmDeleteSchool = async () => {
    if (!schoolToDelete) return;
    const target = schoolToDelete;
    setSchoolToDelete(null);
    try {
      await adminApi.delete(`/catalog/schools/${target.id}`);
      showToast(`University "${target.name}" removed from Consult search feed.`, "success");
      setSchools((prev) => prev.filter((s) => s.id !== target.id));
    } catch (err: any) {
      showToast(`Failed to remove school: ${err.message || "Network error"}`, "error");
    }
  };

  // Move Up / Move Down in list
  const handleMove = (index: number, direction: "up" | "down") => {
    if (direction === "up" && index === 0) return;
    if (direction === "down" && index === schools.length - 1) return;

    const targetIndex = direction === "up" ? index - 1 : index + 1;
    const reordered = [...schools];
    const temp = reordered[index];
    reordered[index] = reordered[targetIndex];
    reordered[targetIndex] = temp;
    setSchools(reordered);
    showToast("Catalog display order adjusted.", "success");
  };

  // Submit Form (Add or Edit) via NestJS API
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim() || !formData.location.trim()) {
      showToast("University name and location/country are required.", "error");
      return;
    }

    const progsArray = formData.programmes
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);

    const intakeString =
      selectedIntakes.length > 0
        ? selectedIntakes.join(", ")
        : `Fall ${currentYear}`;

    const payload = {
      name: formData.name.trim(),
      level: formData.level,
      country: formData.location.trim(),
      location: formData.location.trim(),
      city: formData.city.trim(),
      tuition: formData.tuition.trim() || "Contact admissions",
      applicationFee: formData.applicationFee.trim() || "Free",
      application_fee: formData.applicationFee.trim() || "Free",
      intake: intakeString,
      ranking: formData.ranking.trim(),
      scholarshipCoverage: formData.scholarshipCoverage.trim(),
      scholarship_coverage: formData.scholarshipCoverage.trim(),
      successChance: formData.successChance,
      badges: { ...formData.badges },
      programmes: progsArray.length > 0 ? progsArray : ["General Degree Programmes"],
      popular_programs: progsArray.length > 0 ? progsArray : ["General Degree Programmes"],
    };

    setIsSubmitting(true);
    try {
      if (editingSchoolId) {
        await adminApi.put(`/catalog/schools/${editingSchoolId}`, payload);
        showToast(`University "${formData.name.trim()}" updated successfully!`, "success");
      } else {
        await adminApi.post("/catalog/schools", payload);
        showToast(`Added to Live Feed! "${formData.name.trim()}" is now live and searchable on the Consult hero page.`, "success");
      }
      setIsModalOpen(false);
      await loadSchools();
    } catch (err: any) {
      showToast(`Error saving university to database: ${err.message || "Request failed"}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered and sorted schools
  const filteredSchools = useMemo(() => {
    return schools
      .filter((school) => {
        const q = searchQuery.toLowerCase();
        const schoolLocation = (school.location || school.country || "").toLowerCase();
        const matchesQuery =
          school.name.toLowerCase().includes(q) ||
          schoolLocation.includes(q) ||
          (school.city && school.city.toLowerCase().includes(q)) ||
          (Array.isArray(school.programmes) && school.programmes.some((p) => p.toLowerCase().includes(q)));

        const matchesLevel =
          levelFilter === "all" ||
          (levelFilter === "undergraduate" && school.level.toLowerCase().includes("undergraduate")) ||
          (levelFilter === "postgraduate" && school.level.toLowerCase().includes("postgraduate")) ||
          (levelFilter === "masters" &&
            (school.level.toLowerCase().includes("master") ||
              school.level.toLowerCase().includes("postgraduate") ||
              (Array.isArray(school.programmes) &&
                school.programmes.some(
                  (p) =>
                    p.toLowerCase().includes("msc") ||
                    p.toLowerCase().includes("mba") ||
                    p.toLowerCase().includes("master")
                ))));

        const normalizedBadges = normalizeCatalogBadges(school.badges);
        const matchesBadge =
          badgeFilter === "all" ||
          Boolean(normalizedBadges[badgeFilter as CatalogBadgeKey]);

        return matchesQuery && matchesLevel && matchesBadge;
      })
      .sort((a, b) => {
        if (sortBy === "name-asc") return a.name.localeCompare(b.name);
        if (sortBy === "name-desc") return b.name.localeCompare(a.name);
        if (sortBy === "recent") {
          const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
          const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
          return bTime - aTime;
        }
        return 0;
      });
  }, [schools, searchQuery, levelFilter, badgeFilter, sortBy]);

  return (
    <div className="space-y-6">
      {/* Toast Notification (Fixed Floating Banner) */}
      {toast && (
        <div
          className={`fixed top-6 left-1/2 -translate-x-1/2 z-[100] max-w-xl w-[90vw] p-4 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between shadow-2xl animate-in fade-in slide-in-from-top-4 duration-300 border-2 ${toast.type === "error"
              ? "bg-rose-900/95 border-rose-500 text-rose-50 backdrop-blur-md"
              : "bg-emerald-950/95 border-emerald-400 text-emerald-50 backdrop-blur-md"
            }`}
        >
          <div className="flex items-center gap-3">
            {toast.type === "error" ? (
              <div className="size-8 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="size-5 text-rose-400" />
              </div>
            ) : (
              <div className="size-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle2 className="size-5 text-emerald-400" />
              </div>
            )}
            <div>
              <div className="text-[10px] uppercase tracking-wider font-extrabold opacity-75">
                {toast.type === "error" ? "Action Failed" : "Success · Live Feed Updated"}
              </div>
              <div className="text-white font-bold">{toast.text}</div>
            </div>
          </div>
          <button onClick={() => setToast(null)} className="p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors ml-3">
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Control Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-[#0A0060] via-[#120088] to-[#1e1b4b] text-white flex flex-col md:flex-row md:items-center md:justify-between gap-4 shadow-sm border border-white/10">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#EA580C] text-white flex items-center gap-1">
              <Sparkles className="size-3" /> Live Feed Controller
            </span>
            <span className="text-xs text-slate-300 font-medium">· Powers Hero Search &amp; Student Portal</span>
          </div>
          <h2 className="text-xl font-bold font-display">Hero Search &amp; University Catalog Feed</h2>
          <p className="text-xs text-slate-200 max-w-2xl leading-relaxed">
            Feed institutions, seasonal intakes, tuition, and scholarship opportunities directly to the Consult homepage hero search bar (Courses, Scholarships, Universities) and the Student Portal College Search engine.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={loadSchools}
            className="px-3.5 py-2.5 rounded-xl border border-white/20 hover:bg-white/10 text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
            title="Refresh schools from database"
          >
            <RefreshCw className="size-3.5" />
            <span>Reload Feed</span>
          </button>
          <button
            type="button"
            onClick={handleAddNew}
            className="px-4 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#F4740D] text-white text-xs font-bold transition-all shadow-md flex items-center gap-1.5"
          >
            <Plus className="size-4" />
            <span>New University Entry</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-stretch md:items-center gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search institution, city, country, or degree programme..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0A0060] text-slate-800"
          />
        </div>

        {/* Level Filter */}
        <select
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0A0060] bg-white text-slate-700"
        >
          <option value="all">All Study Levels</option>
          <option value="undergraduate">Undergraduate</option>
          <option value="postgraduate">Postgraduate</option>
          <option value="masters">Master&apos;s Degrees</option>
        </select>

        {/* Badge Filter */}
        <select
          value={badgeFilter}
          onChange={(e) => setBadgeFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0A0060] bg-white text-slate-700"
        >
          <option value="all">All Highlights &amp; Badges</option>
          {CATALOG_BADGES.map((badge) => (
            <option key={badge.key} value={badge.key}>
              {badge.label}
            </option>
          ))}
        </select>

        {/* Sort */}
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortField)}
          className="px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0A0060] bg-white text-slate-700"
        >
          <option value="recent">Recently Updated</option>
          <option value="name-asc">Name (A - Z)</option>
          <option value="name-desc">Name (Z - A)</option>
        </select>
      </div>

      {/* Schools List */}
      {loading ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 text-slate-500 text-xs">
          Loading catalog search feed from database...
        </div>
      ) : filteredSchools.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 text-slate-500 text-xs space-y-2">
          <p className="font-semibold text-slate-700">No institutions found matching your filter criteria.</p>
          <p>Try clearing your search query or reset the filter dropdowns.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSchools.map((school, index) => (
            <div
              key={school.id}
              className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:border-[#0A0060]/40 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm text-[#0A0060] hover:text-[#EA580C] transition-colors truncate">
                    {school.name}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 flex items-center gap-1">
                    <MapPin className="size-3 text-slate-500" />
                    {school.city ? `${school.city}, ` : ""}{school.location || school.country}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                    {school.level}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <div>
                    <strong className="text-slate-800">Tuition:</strong> {school.tuition}
                  </div>
                  <div>
                    <strong className="text-slate-800">App Fee:</strong> {school.applicationFee || "Free"}
                  </div>
                  <div>
                    <strong className="text-slate-800">Intakes:</strong>{" "}
                    <span className="text-[#EA580C] font-semibold">{school.intake || "Fall 2026"}</span>
                  </div>
                  {school.ranking && (
                    <div>
                      <strong className="text-slate-800">Rank:</strong> {school.ranking}
                    </div>
                  )}
                  {school.successChance && (
                    <div>
                      <strong className="text-slate-800">Success Chance:</strong>{" "}
                      <span className="font-semibold text-emerald-700">{school.successChance}</span>
                    </div>
                  )}
                </div>

                {school.scholarshipCoverage && (
                  <div className="text-xs text-emerald-700 flex items-center gap-1">
                    <Award className="size-3.5 text-emerald-600 shrink-0" />
                    <span>
                      <strong>Scholarship:</strong> {school.scholarshipCoverage}
                    </span>
                  </div>
                )}

                {/* Badges display (Unified from @dellics/config) */}
                {getActiveCatalogBadges(school.badges).length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {getActiveCatalogBadges(school.badges).map((badge) => (
                      <CatalogBadgePill key={badge.key} badge={badge} />
                    ))}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100 shrink-0">
                {/* Reorder Buttons */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => handleMove(index, "up")}
                    disabled={index === 0}
                    className="p-1 rounded text-slate-500 hover:text-slate-900 disabled:opacity-30 disabled:pointer-events-none"
                    title="Move up in priority"
                  >
                    <MoveUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(index, "down")}
                    disabled={index === filteredSchools.length - 1}
                    className="p-1 rounded text-slate-500 hover:text-slate-900 disabled:opacity-30 disabled:pointer-events-none"
                    title="Move down in priority"
                  >
                    <MoveDown className="size-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleEdit(school)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 hover:text-[#0A0060] hover:border-[#0A0060] text-xs font-bold transition-colors flex items-center gap-1"
                >
                  <Edit2 className="size-3.5" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(school)}
                  className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors"
                  title="Remove from feed"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ========================================================================= */}
      {/* ADD / EDIT MODAL */}
      {/* ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-slate-200 text-slate-900 animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#EA580C]">
                  {editingSchoolId ? "Update Existing Feed Record" : "Add Institution to Live Feed"}
                </span>
                <h3 className="text-xl font-bold font-display text-[#0A0060] mt-0.5">
                  {editingSchoolId ? "Edit University Details" : "New University Entry"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="size-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-5 text-left">
              {/* 1. University Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  University Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. University of Manchester, Oxford, Harvard, Ashesi, UPSA..."
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060] focus:ring-1 focus:ring-[#0A0060]"
                />
              </div>

              {/* 2. Study Level */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Study Level *
                  </label>
                  <select
                    value={formData.level}
                    onChange={(e) => setFormData({ ...formData, level: e.target.value as any })}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060] bg-white text-slate-800"
                  >
                    <option value="Undergraduate">Undergraduate (Bachelor&apos;s)</option>
                    <option value="Master's">Master&apos;s Degree (Postgraduate Taught / MSc / MA / MBA)</option>
                    <option value="Postgraduate">Postgraduate (Master&apos;s / PhD)</option>
                    <option value="Undergraduate & Postgraduate">Undergraduate &amp; Postgraduate Programmes</option>
                    <option value="PhD / Doctorate">PhD / Doctorate</option>
                  </select>
                </div>

                {/* 3. AVAILABLE INTAKES (Season or Month + Year + Add Intake) */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Available Intakes *
                    </label>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setIntakeMode("season")}
                        className={`px-2 py-0.5 rounded-md transition-colors ${
                          intakeMode === "season"
                            ? "bg-white text-[#0A0060] shadow-xs"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Season
                      </button>
                      <button
                        type="button"
                        onClick={() => setIntakeMode("month")}
                        className={`px-2 py-0.5 rounded-md transition-colors ${
                          intakeMode === "month"
                            ? "bg-white text-[#0A0060] shadow-xs"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Month
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {intakeMode === "season" ? (
                      <select
                        value={intakeSeason}
                        onChange={(e) => setIntakeSeason(e.target.value)}
                        aria-label="Intake Season"
                        className="flex-1 min-w-[120px] px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060] bg-white text-slate-800"
                      >
                        {INTAKE_SEASONS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        value={intakeMonth}
                        onChange={(e) => setIntakeMonth(e.target.value)}
                        aria-label="Intake Month"
                        className="flex-1 min-w-[120px] px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060] bg-white text-slate-800"
                      >
                        {INTAKE_MONTHS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    )}

                    <select
                      value={intakeYear}
                      onChange={(e) => setIntakeYear(Number(e.target.value))}
                      aria-label="Intake Year"
                      className="w-24 px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060] bg-white text-slate-800"
                    >
                      {intakeYears.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={handleAddIntake}
                      className="px-3.5 py-2 rounded-xl bg-[#0A0060] hover:bg-[#120088] text-white text-xs font-bold transition-colors flex items-center gap-1 shrink-0"
                    >
                      <Plus className="size-3.5" />
                      <span>Add</span>
                    </button>
                  </div>

                  {/* Multi-intake Selected Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2 min-h-[28px]">
                    {selectedIntakes.map((intakeItem) => (
                      <span
                        key={intakeItem}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200"
                      >
                        <span>{intakeItem}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveIntake(intakeItem)}
                          className="hover:text-rose-600 transition-colors"
                          title="Remove intake"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    ))}
                    {selectedIntakes.length === 0 && (
                      <span className="text-[11px] text-amber-700 italic">
                        Choose a season or month and year, then click &quot;Add&quot; to include an intake.
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 4. Programmes / Degree Programmes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Programmes / Courses (Comma-separated)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. MSc Advanced Computer Science, BSc Biomedical Science, MBA International Business, Law (LLB)"
                  value={formData.programmes}
                  onChange={(e) => setFormData({ ...formData, programmes: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                />
                <span className="text-[11px] text-slate-500">
                  These feed into the Courses tab in the Consult hero search and student portal.
                </span>
              </div>

              {/* 5. Location & Campus City */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Location (Country) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. United Kingdom, Canada, United States, Australia, Ghana"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Campus City *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Manchester, Oxford, Toronto, Cambridge, Melbourne, Accra"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                  />
                </div>
              </div>

              {/* 6. Tuition & Application Fee */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Tuition (Duration / Year) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. £28,000 / year, CAD $42,000 / year, GH₵ 12,000 / year"
                    value={formData.tuition}
                    onChange={(e) => setFormData({ ...formData, tuition: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Application Fee
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Free, £60, CAD $125, GH₵ 200"
                    value={formData.applicationFee}
                    onChange={(e) => setFormData({ ...formData, applicationFee: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                  />
                </div>
              </div>

              {/* 7. Institutional Ranking, Success Chance & Scholarship Coverage */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Institutional Ranking (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Russell Group, Top 20 Worldwide"
                    value={formData.ranking}
                    onChange={(e) => setFormData({ ...formData, ranking: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Success Chance (Optional)
                  </label>
                  <select
                    value={formData.successChance}
                    onChange={(e) =>
                      setFormData({ ...formData, successChance: e.target.value as SuccessChanceOption })
                    }
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060] bg-white text-slate-800"
                  >
                    <option value="">Not specified</option>
                    <option value="High">High</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Scholarship Coverage
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 50% Vice-Chancellor Award"
                    value={formData.scholarshipCoverage}
                    onChange={(e) => setFormData({ ...formData, scholarshipCoverage: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0A0060]"
                  />
                </div>
              </div>

              {/* 8. Feature Highlights & Badges (Full shared 16-badge grid) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Feature Highlights &amp; Badges
                  </label>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {Object.values(formData.badges).filter(Boolean).length} selected
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 text-xs">
                  {CATALOG_BADGES.map((badge) => {
                    const checked = Boolean(formData.badges[badge.key]);
                    const colorStyle = BADGE_LIGHT_COLOR_MAP[badge.color] || BADGE_LIGHT_COLOR_MAP.slate;
                    return (
                      <label
                        key={badge.key}
                        className={`flex items-center gap-2 p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                          checked
                            ? colorStyle.activeCard
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              badges: { ...formData.badges, [badge.key]: e.target.checked },
                            })
                          }
                          className="size-3.5 rounded text-[#EA580C] focus:ring-[#EA580C] shrink-0"
                        />
                        <CatalogBadgeIcon
                          name={badge.icon}
                          className={`size-3.5 shrink-0 ${checked ? colorStyle.icon : "text-slate-400"}`}
                        />
                        <span className="text-[11px] font-semibold leading-tight truncate" title={badge.label}>
                          {badge.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#F4740D] text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  <CheckCircle2 className="size-4" />
                  <span>
                    {isSubmitting
                      ? editingSchoolId
                        ? "Saving Changes..."
                        : "Adding to Feed..."
                      : editingSchoolId
                        ? "Save Changes"
                        : "Add to Feed"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {schoolToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-200 text-slate-900 animate-in fade-in zoom-in-95 duration-150 space-y-5">
            <div className="flex items-start gap-4">
              <div className="size-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 border border-rose-100">
                <Trash2 className="size-6 text-rose-600" />
              </div>
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-rose-600 uppercase tracking-wider">Confirm Catalog Removal</span>
                <h3 className="text-base font-bold font-display text-slate-900">
                  Remove {schoolToDelete.name}?
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Are you sure you want to remove <strong className="text-slate-700">{schoolToDelete.name}</strong> ({schoolToDelete.city}, {schoolToDelete.location || schoolToDelete.country}) from the Consult search catalog?
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-[11px] text-slate-600 space-y-1">
              <div><strong className="text-slate-700">Tuition:</strong> {schoolToDelete.tuition}</div>
              <div><strong className="text-slate-700">Level:</strong> {schoolToDelete.level}</div>
              <div className="text-rose-600 font-semibold pt-1">
                This will immediately remove the institution from live hero search feeds and student portal college search.
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSchoolToDelete(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteSchool}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="size-3.5" />
                <span>Yes, Remove Institution</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
