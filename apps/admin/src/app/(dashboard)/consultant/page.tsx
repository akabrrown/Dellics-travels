"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";

import { useSearchParams } from "next/navigation";
import { RoleGuard } from "@/components/role-guard";
import { useRole } from "@/lib/roles";
import { adminApi } from "@/lib/api";
import {
  PrivateAttachmentsField,
  PrivateAttachmentMeta,
} from "@/components/private-attachments-field";
import {  
  Users,
  Plus, 
  Target, 
  FolderOpen, 
  Plane,
  Search,
  X,
  ArrowRight,
  Send,
  Trash2,
  GraduationCap,
  Sparkles,
  Headphones,
  AlertTriangle,
  BookOpen,
  Award,
  Calendar
} from "lucide-react";
import { ConsultantCatalogManager } from "@/components/consultant/ConsultantCatalogManager";
import { ConsultantEventsManager } from "@/components/consultant/ConsultantEventsManager";
import { ConsultationManager, StudentConsultationRequest } from "@/components/consultant/ConsultationManager";
import { ConsultantRosterManager } from "@/components/consultant/ConsultantRosterManager";
import { PastQuestionsManager } from "@/components/consultant/PastQuestionsManager";
import { ConsultantClaimsAndPartnersManager } from "@/components/consultant/ConsultantClaimsAndPartnersManager";

type TabType = "crm" | "tests" | "docs" | "visa" | "catalog" | "events" | "consultations" | "roster" | "past_questions" | "claims_partners";

const TAB_PERMISSION_MAP: Record<TabType, string> = {
  crm: "consult.students.view",
  consultations: "consult.consultations.view",
  roster: "consult.consultants.manage",
  tests: "consult.applications.update",
  docs: "consult.students.view",
  visa: "consult.applications.update",
  catalog: "consult.catalog.manage",
  events: "consult.events.manage",
  past_questions: "consult.past_questions.manage",
  claims_partners: "consult.claims_partners.manage",
};

const ALL_CONSULT_PERMISSIONS = Array.from(new Set(Object.values(TAB_PERMISSION_MAP)));

// Schema Types
type StudyDocument = { id: string; name: string; file_url: string; status: "PENDING" | "APPROVED" | "REJECTED"; updated_at: string };
type StudyTest = { id: string; test_type: string; status: string; score?: string; notes?: string; test_date?: string };
type StudyNote = { id: string; author_name: string; text: string; created_at: string };

type Student = {
  id: string;
  applicant_name: string;
  applicant_email: string;
  applicant_phone: string;
  city: string;
  destination: string;
  course: string;
  intake: string;
  stage: string;
  status: string;
  visa_status: string;
  documents: StudyDocument[];
  tests: StudyTest[];
  notes: StudyNote[];
  updated_at: string;
};

export default function ConsultantPage() {
  const { checkPermission } = useRole();
  const canCreateStudent = checkPermission("consult.students.create");
  const canCreateApp = checkPermission("consult.applications.create");
  const canDeleteApp = checkPermission("consult.applications.delete");
  const canDeleteDoc = checkPermission("consult.documents.delete");
  const searchParams = useSearchParams();

  // Manual Student & Application Modals
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [stName, setStName] = useState("");
  const [stEmail, setStEmail] = useState("");
  const [stPhone, setStPhone] = useState("");
  const [stDob, setStDob] = useState("");
  const [stSchool, setStSchool] = useState("");
  const [stLevel, setStLevel] = useState("Undergraduate");
  const [stDest, setStDest] = useState("");
  const [stCourse, setStCourse] = useState("");
  const [stIntake, setStIntake] = useState("");
  const [stUnder18, setStUnder18] = useState(false);
  const [stGuardianName, setStGuardianName] = useState("");
  const [stGuardianEmail, setStGuardianEmail] = useState("");
  const [stGuardianPhone, setStGuardianPhone] = useState("");
  const [stNotes, setStNotes] = useState("");
  const [stAttachments, setStAttachments] = useState<PrivateAttachmentMeta[]>([]);
  const [stSaving, setStSaving] = useState(false);

  const [addAppOpen, setAddAppOpen] = useState(false);
  const [appName, setAppName] = useState("");
  const [appEmail, setAppEmail] = useState("");
  const [appPhone, setAppPhone] = useState("");
  const [appDest, setAppDest] = useState("");
  const [appCourse, setAppCourse] = useState("");
  const [appIntake, setAppIntake] = useState("");
  const [appNotes, setAppNotes] = useState("");
  const [appSaving, setAppSaving] = useState(false);
  const initialTab = (searchParams?.get("tab") as TabType) || "crm";
  const [activeTab, setActiveTab] = useState<TabType>(initialTab);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [studentToDelete, setStudentToDelete] = useState<Student | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [consultationRequests, setConsultationRequests] = useState<StudentConsultationRequest[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Sync tab from URL searchParams, or default to first permitted Consult tab
  useEffect(() => {
    const tabParam = searchParams?.get("tab") as TabType;
    if (tabParam && ["crm", "tests", "docs", "visa", "catalog", "events", "consultations", "roster", "past_questions", "claims_partners"].includes(tabParam)) {
      setActiveTab(tabParam);
      return;
    }
    if (!checkPermission(TAB_PERMISSION_MAP[activeTab])) {
      const firstPermitted = (Object.keys(TAB_PERMISSION_MAP) as TabType[]).find((t) =>
        checkPermission(TAB_PERMISSION_MAP[t])
      );
      if (firstPermitted) setActiveTab(firstPermitted);
    }
  }, [searchParams, checkPermission, activeTab]);

  // Load consultations from API
  const loadConsultations = useCallback(async () => {
    try {
      const res = await adminApi.get<{ status: string; data: any[] }>("/consultations");
      if (res && Array.isArray(res.data)) {
        setConsultationRequests(
          res.data.map((item: any) => ({
            id: item.id,
            referenceId: item.reference || "N/A",
            studentName: `${item.first_name || ""} ${item.last_name || ""}`.trim() || "Applicant",
            studentEmail: item.email || "",
            studentPhone: item.phone || "",
            desiredProgram: item.desired_program || "General",
            preferredDestination: item.preferred_destination || "General",
            consultationMode: item.consultation_mode || "In-Person",
            preferredDate: item.preferred_date || undefined,
            status: item.status === "PENDING" ? "Pending" : item.status === "ASSIGNED" ? "Assigned" : item.status === "IN_PROGRESS" ? "In Progress" : "Completed",
            assignedConsultant: item.assigned_consultant || null,
            history: [],
            createdAt: item.created_at || new Date().toISOString(),
            updatedAt: item.updated_at || new Date().toISOString(),
          }))
        );
      }
    } catch {
      setConsultationRequests([]);
    }
  }, []);

  useEffect(() => {
    loadConsultations();
    const handleSync = () => loadConsultations();
    window.addEventListener("dellics_consultation_updated", handleSync);
    return () => {
      window.removeEventListener("dellics_consultation_updated", handleSync);
    };
  }, [loadConsultations]);

  const confirmDeleteStudent = async () => {
    if (!studentToDelete) return;
    try {
      await adminApi.delete(`/study/admin/applications/${studentToDelete.id}`);
      setStudents((prev) => prev.filter((item) => item.id !== studentToDelete.id));
      setStudentToDelete(null);
    } catch (err: any) {
      alert(err?.message || "Failed to delete student application.");
    }
  };

  const fetchStudents = async () => {
    try {
      const res = await adminApi.get<{ status: string; data: Student[] }>('/study/applications');
      if (res && Array.isArray(res.data) && res.data.length > 0) {
        setStudents(res.data);
        return;
      }
    } catch {
      // Local real student fallback
    }

    // Read real registered students from localStorage (from student portal onboarding)
    if (typeof window !== "undefined") {
      try {
        const registryStr = localStorage.getItem("dellics_registered_students_map");
        if (registryStr) {
          const registry = JSON.parse(registryStr);
          const realLocal: Student[] = Object.values(registry).map((prof: any) => ({
            id: prof.studentId || prof.id || `STU-${Date.now()}`,
            applicant_name: `${prof.firstName || ''} ${prof.lastName || ''}`.trim() || prof.applicant_name || 'Applicant',
            applicant_email: prof.email || prof.applicant_email || '',
            applicant_phone: prof.phone || prof.applicant_phone || '',
            city: prof.city || prof.residenceCountry || 'Accra',
            destination: prof.preferredDestination || prof.targetCountry || 'Pending Selection',
            course: prof.desiredProgram || prof.course || 'Undergraduate / Postgraduate',
            intake: prof.targetIntake || '2026 / 2027',
            stage: prof.stage || 'INITIAL_CONSULTATION',
            status: prof.status || 'Active',
            visa_status: prof.visa_status || 'Not Started',
            documents: prof.documents || [],
            tests: prof.tests || [],
            notes: prof.notes || [],
            updated_at: prof.updated_at || new Date().toISOString()
          }));
          if (realLocal.length > 0) {
            setStudents(realLocal);
            return;
          }
        }
      } catch (err) {
        console.error("Error reading real local registered students", err);
      }
    }

    setStudents([]);
  };

  const fetchMetrics = async () => {
    try {
      const res = await adminApi.get<any>('/study/metrics');
      if (res && typeof res === "object") {
        setMetrics(res);
      }
    } catch {
      // Fallback to calculated state
    }
  };

  useEffect(() => {
    Promise.all([fetchStudents(), fetchMetrics()]).finally(() => setLoading(false));
  }, []);

  const refreshData = async () => {
    setLoading(true);
    await Promise.all([fetchStudents(), fetchMetrics(), loadConsultations()]).finally(() => setLoading(false));
    window.dispatchEvent(new Event("dellics_consultation_refresh_requested"));
    if (selectedStudent) {
      const updated = students.find(s => s.id === selectedStudent.id);
      if (updated) setSelectedStudent(updated);
    }
  };


  const handleAdvanceStage = async (id: string, newStage: string) => {
    try {
      await adminApi.patch(`/study/applications/${id}`, { stage: newStage });
    } catch {
      // Local state update
    }
    setStudents(prev => prev.map(s => s.id === id ? { ...s, stage: newStage } : s));
    if (selectedStudent && selectedStudent.id === id) {
      setSelectedStudent(prev => prev ? { ...prev, stage: newStage } : null);
    }
  };

  const handleUpdateDocument = async (appId: string, docId: string, status: "PENDING" | "APPROVED" | "REJECTED") => {
    try {
      await adminApi.patch(`/study/applications/${appId}/documents/${docId}`, { status });
    } catch {
      // Local state update
    }
    setStudents(prev => prev.map(s => {
      if (s.id !== appId) return s;
      return {
        ...s,
        documents: s.documents.map(d => d.id === docId ? { ...d, status } : d)
      };
    }));
    if (selectedStudent && selectedStudent.id === appId) {
      setSelectedStudent(prev => {
        if (!prev) return null;
        return {
          ...prev,
          documents: prev.documents.map(d => d.id === docId ? { ...d, status } : d)
        };
      });
    }
  };

  const handleUpdateTest = async (
    appId: string,
    testId: string,
    updates: { status?: string; score?: string; notes?: string; test_date?: string }
  ) => {
    try {
      await adminApi.patch(`/study/applications/${appId}/tests/${testId}`, updates);
    } catch {}
    setStudents(prev => prev.map(s => {
      if (s.id !== appId) return s;
      return {
        ...s,
        tests: s.tests.map(t => t.id === testId ? { ...t, ...updates } : t)
      };
    }));
    if (selectedStudent && selectedStudent.id === appId) {
      setSelectedStudent(prev => {
        if (!prev) return null;
        return {
          ...prev,
          tests: prev.tests.map(t => t.id === testId ? { ...t, ...updates } : t)
        };
      });
    }
  };

  const handleAddNote = async (appId: string, text: string) => {
    if (!text.trim()) return;
    const newNote: StudyNote = {
      id: "note-" + Date.now(),
      author_name: "Consultant Staff",
      text,
      created_at: new Date().toISOString()
    };
    try {
      await adminApi.post(`/study/applications/${appId}/notes`, { author_name: 'Consultant Staff', text });
    } catch {
      // Local fallback
    }
    setStudents(prev => prev.map(s => s.id === appId ? { ...s, notes: [newNote, ...s.notes] } : s));
    if (selectedStudent && selectedStudent.id === appId) {
      setSelectedStudent(prev => prev ? { ...prev, notes: [newNote, ...prev.notes] } : null);
    }
  };

  const filteredStudents = useMemo(() => {
    return students.filter(s => 
      s.applicant_name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      s.applicant_email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.destination.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.course.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [students, searchQuery]);

  const pendingConsultationsCount = useMemo(() => {
    return consultationRequests.filter(r => r.status === "Pending").length;
  }, [consultationRequests]);

  // Compute live actual metrics from real student records and consultation requests
  const dynamicMetrics = useMemo(() => {
    const totalCount = metrics?.total !== undefined && metrics.total !== null ? metrics.total : students.length;
    const activeCount = metrics?.active !== undefined && metrics.active !== null 
      ? metrics.active 
      : students.filter(s => s.status === "Active" || s.stage !== "COMPLETED").length;
    const pendingTestsCount = metrics?.testsPending !== undefined && metrics.testsPending !== null
      ? metrics.testsPending
      : students.flatMap(s => s.tests || []).filter(t => t.status === "PENDING" || t.status === "SCHEDULED").length;
    const uniSubmissionsCount = metrics?.submissions !== undefined && metrics.submissions !== null
      ? metrics.submissions
      : students.filter(s => ["OFFER", "OFFER_RECEIVED", "UNIVERSITY_SUBMISSION", "VISA", "VISA_APPLICATION"].includes(s.stage)).length;
    const visaProcessingCount = metrics?.visa !== undefined && metrics.visa !== null
      ? metrics.visa
      : students.filter(s => s.visa_status === "PROCESSING" || s.stage === "VISA_APPLICATION" || s.stage === "VISA").length;
    
    // Real today's appointments
    const today = new Date().toISOString().split("T")[0];
    const todayAppts = consultationRequests.filter(r => r.preferredDate === today).length;
    const appointmentsCount = metrics?.appointments !== undefined && metrics.appointments !== null ? metrics.appointments : todayAppts;

    return [
      { label: "Total Students", value: totalCount, color: "text-slate-900" },
      { label: "Active Applications", value: activeCount, color: "text-brand-orange" },
      { label: "Tests Pending", value: pendingTestsCount, color: "text-indigo-600" },
      { label: "Uni Submissions", value: uniSubmissionsCount, color: "text-slate-900" },
      { label: "Visa Processing", value: visaProcessingCount, color: "text-blue-600" },
      { label: "Appointments Today", value: appointmentsCount, color: "text-emerald-600" },
    ];
  }, [metrics, students, consultationRequests]);

  return (
    <RoleGuard permission={ALL_CONSULT_PERMISSIONS} moduleName="Dellics Consult">
      <div className="space-y-8 max-w-7xl mx-auto relative pb-12">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-[#0A0060]">
                Consultant Operations Dashboard
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EA580C]/10 text-[#EA580C] border border-[#EA580C]/20">
                Dellics Consult 2026
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Manage student pipelines, university admissions, delegate consultations, test coordination, and visa guidance.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab("roster")}
              className={`px-4 py-2 text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === "roster"
                  ? "bg-[#0A0060] text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Users className="size-4" />
              <span>Consultants</span>
            </button>
            <button
              onClick={() => setActiveTab("consultations")}
              className="px-4 py-2 text-xs font-bold text-[#0A0060] bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Headphones className="size-4 text-[#0A0060]" />
              <span>Consultations</span>
              {pendingConsultationsCount > 0 && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-extrabold">
                  {pendingConsultationsCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab("catalog")}
              className="px-4 py-2 text-xs font-bold text-white bg-[#EA580C] hover:bg-[#F4740D] rounded-lg shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <GraduationCap className="size-4" />
              <span>Feed Consult Search</span>
            </button>
            <button 
              onClick={refreshData} 
              className="px-4 py-2 text-xs font-bold text-[#0A0060] bg-white border border-[#0A0060]/20 rounded-lg shadow-sm hover:bg-slate-50 cursor-pointer"
            >
              Refresh Data
            </button>
          </div>
        </div>

        {/* Metrics Counters (Dynamic Live / Seed Data) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {dynamicMetrics.map((m, i) => (
            <div key={i} className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col justify-center">
              <span className={`font-display text-2xl font-extrabold ${m.color}`}>{loading ? '-' : m.value}</span>
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-1">{m.label}</span>
            </div>
          ))}
        </div>

        {/* Main Interface */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden flex flex-col min-h-[600px]">
          {/* Tab Navigation */}
          <div className="flex items-center gap-6 px-6 pt-6 border-b border-slate-100 overflow-x-auto">
            {checkPermission(TAB_PERMISSION_MAP.crm) && (
            <button 
              onClick={() => setActiveTab("crm")}
              className={`pb-4 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${activeTab === "crm" ? "border-[#0A0060] text-[#0A0060]" : "border-transparent text-slate-500 hover:text-slate-700"}`}
            >
              <Users className="size-4" />
              <span>Student CRM</span>
            </button>
            )}
            {checkPermission(TAB_PERMISSION_MAP.consultations) && (
            <button 
              onClick={() => setActiveTab("consultations")}
              className={`pb-4 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${activeTab === "consultations" ? "border-[#0A0060] text-[#0A0060]" : "border-transparent text-slate-500 hover:text-slate-700"}`}
            >
              <Headphones className="size-4 text-brand-orange" />
              <span>Consultations & Delegations</span>
              {pendingConsultationsCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-extrabold rounded-full bg-amber-500 text-white leading-none">
                  {pendingConsultationsCount}
                </span>
              )}
            </button>
            )}
            {checkPermission(TAB_PERMISSION_MAP.roster) && (
            <button 
              onClick={() => setActiveTab("roster")}
              className={`pb-4 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${activeTab === "roster" ? "border-[#0A0060] text-[#0A0060]" : "border-transparent text-slate-500 hover:text-slate-700"}`}
            >
              <Users className="size-4" />
              <span>Consultants</span>
            </button>
            )}
            {checkPermission(TAB_PERMISSION_MAP.tests) && (
            <button 
              onClick={() => setActiveTab("tests")}
              className={`pb-4 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${activeTab === "tests" ? "border-[#0A0060] text-[#0A0060]" : "border-transparent text-slate-500 hover:text-slate-700"}`}
            >
              <Target className="size-4" />
              <span>Tests Coordination</span>
            </button>
            )}
            {checkPermission(TAB_PERMISSION_MAP.docs) && (
            <button 
              onClick={() => setActiveTab("docs")}
              className={`pb-4 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${activeTab === "docs" ? "border-[#0A0060] text-[#0A0060]" : "border-transparent text-slate-500 hover:text-slate-700"}`}
            >
              <FolderOpen className="size-4" />
              <span>Document Verification</span>
            </button>
            )}
            {checkPermission(TAB_PERMISSION_MAP.visa) && (
            <button 
              onClick={() => setActiveTab("visa")}
              className={`pb-4 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${activeTab === "visa" ? "border-[#0A0060] text-[#0A0060]" : "border-transparent text-slate-500 hover:text-slate-700"}`}
            >
              <Plane className="size-4" />
              <span>Visa Pipeline</span>
            </button>
            )}
            {checkPermission(TAB_PERMISSION_MAP.catalog) && (
            <button 
              onClick={() => setActiveTab("catalog")}
              className={`pb-4 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${activeTab === "catalog" ? "border-[#0A0060] text-[#0A0060]" : "border-transparent text-slate-500 hover:text-slate-700"}`}
            >
              <GraduationCap className="size-4" />
              <span>Hero Search & School Catalog</span>
            </button>
            )}
            {checkPermission(TAB_PERMISSION_MAP.events) && (
            <button 
              onClick={() => setActiveTab("events")}
              className={`pb-4 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${activeTab === "events" ? "border-[#0A0060] text-[#0A0060]" : "border-transparent text-slate-500 hover:text-slate-700"}`}
            >
              <Calendar className="size-4 text-[#EA580C]" />
              <span>Events</span>
            </button>
            )}
            {checkPermission(TAB_PERMISSION_MAP.past_questions) && (
            <button 
              onClick={() => setActiveTab("past_questions")}
              className={`pb-4 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${activeTab === "past_questions" ? "border-[#0A0060] text-[#0A0060]" : "border-transparent text-slate-500 hover:text-slate-700"}`}
            >
              <BookOpen className="size-4 text-[#EA580C]" />
              <span>Past Questions Manager</span>
            </button>
            )}
            {checkPermission(TAB_PERMISSION_MAP.claims_partners) && (
            <button 
              onClick={() => setActiveTab("claims_partners")}
              className={`pb-4 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${activeTab === "claims_partners" ? "border-[#0A0060] text-[#0A0060]" : "border-transparent text-slate-500 hover:text-slate-700"}`}
            >
              <Award className="size-4 text-amber-600" />
              <span>Claims &amp; Official Partners</span>
            </button>
            )}
          </div>

          {/* Content Area */}
          <div className="p-6 flex-1">
            {!checkPermission(TAB_PERMISSION_MAP[activeTab]) ? (
              <RoleGuard permission={TAB_PERMISSION_MAP[activeTab]} moduleName="this Dellics Consult section">
                <span />
              </RoleGuard>
            ) : (
            <>
            
            {/* TAB: CRM */}
            {activeTab === "crm" && (
              <div className="space-y-6 animate-in fade-in duration-300">
                <div className="flex flex-col sm:flex-row justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Student Applicant Directory & Case Management</h2>
                    <p className="text-xs text-slate-500 mt-1">Click Manage to review dossier, verify documents, and update stages.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canCreateStudent && (
                      <button
                        type="button"
                        onClick={() => setAddStudentOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A0060] hover:bg-[#120088] px-3 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <Plus className="size-3.5" />
                        <span>Add student manually</span>
                      </button>
                    )}
                    {canCreateApp && (
                      <button
                        type="button"
                        onClick={() => setAddAppOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <Plus className="size-3.5" />
                        <span>Add application</span>
                      </button>
                    )}
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                      <input 
                        type="text" 
                        placeholder="Search students, course, destination..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0A0060] w-64"
                      />
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-100 rounded-xl">
                  <table className="w-full text-left border-collapse min-w-[800px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <th className="px-4 py-3">Student Name</th>
                        <th className="px-4 py-3">Destination & Course</th>
                        <th className="px-4 py-3">Intake</th>
                        <th className="px-4 py-3">Application Stage</th>
                        <th className="px-4 py-3">Tests</th>
                        <th className="px-4 py-3">Documents</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loading ? (
                        <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500 text-sm">Loading students...</td></tr>
                      ) : filteredStudents.length === 0 ? (
                        <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500 text-sm">No student records match search.</td></tr>
                      ) : filteredStudents.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-3">
                              <div className="size-8 rounded-full bg-[#0A0060] text-white flex items-center justify-center text-xs font-bold shrink-0">
                                {s.applicant_name.substring(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <div className="font-semibold text-slate-900 text-sm">{s.applicant_name}</div>
                                <div className="text-[11px] text-slate-500">{s.applicant_email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <div className="text-xs text-slate-900 font-bold">{s.destination}</div>
                            <div className="text-[11px] text-slate-500">{s.course || '-'}</div>
                          </td>
                          <td className="px-4 py-4 text-xs text-slate-700 font-medium">{s.intake}</td>
                          <td className="px-4 py-4">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-100 text-[10px] font-bold">
                              {s.stage.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="px-4 py-4">
                            {s.tests.length === 0 ? (
                               <span className="text-[11px] text-slate-400">None</span>
                            ) : (
                               <span className="inline-flex items-center px-2 py-1 rounded border border-slate-200 bg-white text-[10px] font-bold text-slate-700 shadow-xs">
                                 {s.tests[0].test_type}
                               </span>
                            )}
                          </td>
                          <td className="px-4 py-4 text-xs font-bold text-slate-700">
                            {s.documents.filter(d => d.status === 'APPROVED').length}/{s.documents.length}
                          </td>
                          <td className="px-4 py-4 text-right flex items-center justify-end gap-2">
                            <button 
                              onClick={() => setSelectedStudent(s)}
                              className="px-3 py-1.5 bg-[#0A0060] text-white text-xs font-bold rounded-lg hover:bg-[#0A0060]/90 transition-colors inline-flex items-center gap-1 cursor-pointer"
                            >
                              Manage <ArrowRight className="size-3" />
                            </button>
                            {canDeleteApp && (
                              <button
                                onClick={() => setStudentToDelete(s)}
                                className="px-3 py-1.5 bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white text-xs font-bold rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer"
                                title="Delete Application"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: CONSULTATIONS & DELEGATIONS */}
            {activeTab === "consultations" && (
              <div className="animate-in fade-in duration-300">
                <ConsultationManager onNavigateToConsultants={() => setActiveTab("roster")} />
              </div>
            )}


            {/* TAB: TESTS */}
            {activeTab === "tests" && (
              <div className="space-y-6 animate-in fade-in duration-300">
                <div className="flex flex-col sm:flex-row justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Standardized Test Coordination Queue</h2>
                    <p className="text-xs text-slate-500 mt-1">Manage IELTS, SAT, TOEFL, GRE, and PTE preparation arrangements.</p>
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-100 rounded-xl">
                  <table className="w-full text-left border-collapse min-w-[800px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">Required Test</th>
                        <th className="px-4 py-3">Coordination Stage</th>
                        <th className="px-4 py-3">Score Achieved</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students.filter(s => s.tests.length > 0).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-500">
                            No standardized test cases pending. Student test coordination requests (IELTS, TOEFL, SAT, GRE) will appear here.
                          </td>
                        </tr>
                      ) : students.filter(s => s.tests.length > 0).map(s => (
                        s.tests.map(t => (
                          <tr key={t.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-4 py-4">
                              <div className="font-semibold text-slate-900 text-sm">{s.applicant_name}</div>
                              <div className="text-[11px] text-slate-500">{s.destination}</div>
                            </td>
                            <td className="px-4 py-4">
                              <span className="inline-flex items-center px-2 py-1 rounded border border-slate-200 bg-white text-[10px] font-bold text-slate-700 shadow-xs">
                                {t.test_type}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-xs text-slate-700 font-medium">{t.status.replace(/_/g, ' ')}</td>
                            <td className="px-4 py-4 text-xs font-bold text-slate-900">{t.score || "—"}</td>
                            <td className="px-4 py-4 text-right">
                              <button 
                                onClick={() => setSelectedStudent(s)}
                                className="px-3 py-1.5 border border-slate-200 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                              >
                                Update Stage
                              </button>
                            </td>
                          </tr>
                        ))
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: DOCS */}
            {activeTab === "docs" && (
              <div className="space-y-6 animate-in fade-in duration-300">
                <div className="flex flex-col sm:flex-row justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Pending Document Compliance Verification</h2>
                    <p className="text-xs text-slate-500 mt-1">Review official high-resolution transcripts, certificates, and bank statements.</p>
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-100 rounded-xl">
                  <table className="w-full text-left border-collapse min-w-[800px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">Document Type</th>
                        <th className="px-4 py-3">File Name</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Verification Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students.flatMap(s => s.documents.map(d => ({ student: s, doc: d }))).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-500">
                            No student documents awaiting compliance verification. Uploaded transcripts, test certificates, and financial statements will appear here.
                          </td>
                        </tr>
                      ) : students.flatMap(s => s.documents.map(d => ({ student: s, doc: d }))).map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 py-4 font-semibold text-slate-900 text-sm">{item.student.applicant_name}</td>
                          <td className="px-4 py-4 text-xs text-slate-700 font-medium">{item.doc.name}</td>
                          <td className="px-4 py-4 text-[11px] text-slate-500 font-mono">{item.doc.file_url}</td>
                          <td className="px-4 py-4">
                             <span className={`inline-flex items-center px-2 py-1 rounded-full text-[10px] font-bold ${
                               item.doc.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                               item.doc.status === 'REJECTED' ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                               'bg-amber-50 text-amber-700 border border-amber-200'
                             }`}>
                               {item.doc.status}
                             </span>
                          </td>
                          <td className="px-4 py-4 text-right space-x-2">
                            {item.doc.status === 'PENDING' && (
                              <>
                                <button onClick={() => handleUpdateDocument(item.student.id, item.doc.id, 'APPROVED')} className="px-3 py-1.5 bg-[#0A0060] text-white text-xs font-bold rounded-lg hover:bg-[#0A0060]/90 transition-colors cursor-pointer">
                                  Approve ✓
                                </button>
                                <button onClick={() => handleUpdateDocument(item.student.id, item.doc.id, 'REJECTED')} className="px-3 py-1.5 border border-slate-200 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-50 transition-colors cursor-pointer">
                                  Reject
                                </button>
                              </>
                            )}
                            {item.doc.status !== 'PENDING' && (
                               <button 
                                onClick={() => setSelectedStudent(item.student)}
                                className="px-3 py-1.5 border border-slate-200 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                               >
                                 View Context
                               </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: VISA */}
            {activeTab === "visa" && (
              <div className="space-y-6 animate-in fade-in duration-300">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Visa Guidance & CAS Pipeline</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Student visa tracking is unified in the main Visa Pipeline. View or manage appointments, documents, and embassy stages there.
                    </p>
                  </div>
                  <Link
                    href="/travelers/visa-pipeline?source=CONSULT"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0060] hover:bg-[#120088] px-4 py-2 text-xs font-bold text-white shrink-0"
                  >
                    <span>Open Visa Pipeline</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="overflow-x-auto border border-slate-100 rounded-xl">
                  <table className="w-full text-left border-collapse min-w-[800px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">Visa Route</th>
                        <th className="px-4 py-3">Application Stage / Visa Status</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-12 text-center text-xs text-slate-500">
                            No active visa cases. Students transitioning to the visa application stage will appear here for CAS and embassy guidance.
                          </td>
                        </tr>
                      ) : students.map((s) => {
                        const stageDisplay =
                          s.visa_status && s.visa_status !== 'Not Started'
                            ? s.visa_status
                            : s.stage === 'COMPLETED'
                            ? '6. Completed'
                            : s.stage === 'VISA_APPLICATION'
                            ? '5. Visa Application'
                            : s.stage?.replace(/_/g, ' ') || 'Not Started';
                        return (
                        <tr key={s.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 py-4 font-semibold text-slate-900 text-sm">{s.applicant_name}</td>
                          <td className="px-4 py-4 text-xs text-slate-700 font-medium">{s.destination} Student Visa</td>
                          <td className="px-4 py-4 text-xs font-bold text-slate-700">{stageDisplay}</td>
                          <td className="px-4 py-4 text-right space-x-2">
                             <Link
                              href="/travelers/visa-pipeline?source=CONSULT"
                              className="px-3 py-1.5 bg-indigo-50 text-[#0A0060] text-xs font-bold rounded-lg hover:bg-indigo-100 transition-colors inline-block"
                             >
                               Visa Pipeline
                             </Link>
                             <button 
                              onClick={() => setSelectedStudent(s)}
                              className="px-3 py-1.5 border border-slate-200 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                             >
                               Review Compliance
                             </button>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: HERO SEARCH & SCHOOL CATALOG */}
            {activeTab === "catalog" && (
              <div className="animate-in fade-in duration-300">
                <ConsultantCatalogManager />
              </div>
            )}

            {/* TAB: EVENTS MANAGER */}
            {activeTab === "events" && (
              <div className="animate-in fade-in duration-300">
                <ConsultantEventsManager />
              </div>
            )}

            {/* TAB: ROSTER / CERTIFIED CONSULTANTS */}
            {activeTab === "roster" && (
              <div className="animate-in fade-in duration-300">
                <ConsultantRosterManager />
              </div>
            )}

            {/* TAB: PAST QUESTIONS MANAGER */}
            {activeTab === "past_questions" && (
              <div className="animate-in fade-in duration-300">
                <PastQuestionsManager />
              </div>
            )}

            {/* TAB: CLAIMS & OFFICIAL PARTNERS */}
            {activeTab === "claims_partners" && (
              <div className="animate-in fade-in duration-300">
                <ConsultantClaimsAndPartnersManager />
              </div>
            )}
            </>
            )}

          </div>
        </div>

        {/* Student Drawer Overlay */}
        {selectedStudent && (
          <StudentDrawer 
            student={selectedStudent}
            canDeleteDoc={canDeleteDoc} 
            onClose={() => {
              setSelectedStudent(null);
              refreshData();
            }}
            onAdvanceStage={(s: string) => handleAdvanceStage(selectedStudent.id, s)}
            onUpdateDoc={(dId: string, s: "PENDING" | "APPROVED" | "REJECTED") => handleUpdateDocument(selectedStudent.id, dId, s)}
            onAddNote={(t: string) => handleAddNote(selectedStudent.id, t)}
            onUpdateTest={(testId: string, updates: any) => handleUpdateTest(selectedStudent.id, testId, updates)}
          />
        )}

        {/* Professional Custom Student Deletion Modal */}
        {studentToDelete && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="p-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="size-11 rounded-full bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shrink-0">
                    <AlertTriangle className="size-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-base text-slate-900">
                      Delete Student Record
                    </h3>
                    <p className="text-xs text-slate-500">
                      This action will remove the applicant and associated documents.
                    </p>
                  </div>
                </div>

                <div className="p-3.5 bg-rose-50/60 border border-rose-100 rounded-xl mb-4">
                  <div className="text-xs font-bold text-slate-900">
                    {studentToDelete.applicant_name}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {studentToDelete.applicant_email} &bull; {studentToDelete.destination} ({studentToDelete.course})
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed mb-6">
                  Are you sure you want to permanently delete this student record from the Consultant Operations database? All stage notes and document tracking will be cleared.
                </p>

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setStudentToDelete(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={confirmDeleteStudent}
                    className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-colors shadow-sm cursor-pointer"
                  >
                    Yes, Delete Record
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* Add Student Manually Modal */}
      {addStudentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#0A0060]">Add Student Manually</h2>
              <button type="button" onClick={() => setAddStudentOpen(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="size-5 text-slate-500" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!stName.trim() || !stEmail.trim()) return;
                try {
                  setStSaving(true);
                  const dup = await adminApi.get<{ matches: any[] }>(
                    `/crm/customers/check-duplicate?email=${encodeURIComponent(stEmail.trim())}`,
                  );
                  if (dup?.matches && dup.matches.length > 0) {
                    alert(
                      `A student/customer with email ${stEmail.trim()} already exists (${dup.matches[0].name}). Use "Add application" to create a new application for them instead.`,
                    );
                    setStSaving(false);
                    return;
                  }
                  await adminApi.post("/study/admin/students", {
                    name: stName.trim(),
                    email: stEmail.trim(),
                    phone: stPhone.trim() || undefined,
                    dateOfBirth: stDob || undefined,
                    school: stSchool.trim() || undefined,
                    studyLevel: stLevel,
                    destination: stDest.trim() || undefined,
                    course: stCourse.trim() || undefined,
                    intake: stIntake.trim() || undefined,
                    isUnder18: stUnder18,
                    guardianName: stUnder18 ? stGuardianName.trim() : undefined,
                    guardianEmail: stUnder18 ? stGuardianEmail.trim() : undefined,
                    guardianPhone: stUnder18 ? stGuardianPhone.trim() : undefined,
                    notes: stNotes.trim() || undefined,
                    attachments: stAttachments,
                  });
                  setAddStudentOpen(false);
                  setStName("");
                  setStEmail("");
                  setStPhone("");
                  setStDest("");
                  setStCourse("");
                  setStNotes("");
                  setStAttachments([]);
                  window.location.reload();
                } catch (err: any) {
                  alert(err?.message || "Failed to add student.");
                } finally {
                  setStSaving(false);
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input type="text" required value={stName} onChange={(e) => setStName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email *</label>
                  <input type="email" required value={stEmail} onChange={(e) => setStEmail(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                  <input type="text" value={stPhone} onChange={(e) => setStPhone(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date of Birth</label>
                  <input type="date" value={stDob} onChange={(e) => setStDob(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Current / Previous School</label>
                  <input type="text" value={stSchool} onChange={(e) => setStSchool(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Study Level</label>
                  <select value={stLevel} onChange={(e) => setStLevel(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white">
                    <option value="Foundation">Foundation</option>
                    <option value="Undergraduate">Undergraduate</option>
                    <option value="Postgraduate">Postgraduate</option>
                    <option value="PhD">PhD / Research</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Destination Country</label>
                  <input type="text" value={stDest} onChange={(e) => setStDest(e.target.value)} placeholder="e.g. United Kingdom, Canada" className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Course</label>
                  <input type="text" value={stCourse} onChange={(e) => setStCourse(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Intake</label>
                  <input type="text" value={stIntake} onChange={(e) => setStIntake(e.target.value)} placeholder="e.g. September 2027" className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
              </div>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 cursor-pointer">
                <input type="checkbox" checked={stUnder18} onChange={(e) => setStUnder18(e.target.checked)} />
                <span className="font-semibold text-slate-700">Student is under 18 (require guardian details)</span>
              </label>
              {stUnder18 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <input type="text" placeholder="Guardian Name" value={stGuardianName} onChange={(e) => setStGuardianName(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1.5 bg-white" />
                  <input type="email" placeholder="Guardian Email" value={stGuardianEmail} onChange={(e) => setStGuardianEmail(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1.5 bg-white" />
                  <input type="text" placeholder="Guardian Phone" value={stGuardianPhone} onChange={(e) => setStGuardianPhone(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1.5 bg-white" />
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                <textarea rows={2} value={stNotes} onChange={(e) => setStNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <PrivateAttachmentsField entityType="CUSTOMER" value={stAttachments} onChange={setStAttachments} label="Student Documents (Private Bucket)" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddStudentOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold">Cancel</button>
                <button type="submit" disabled={stSaving} className="rounded-xl bg-[#0A0060] px-5 py-2 font-bold text-white disabled:opacity-50">
                  {stSaving ? "Saving..." : "Save Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Application Manually Modal */}
      {addAppOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#0A0060]">Add Application Manually</h2>
              <button type="button" onClick={() => setAddAppOpen(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="size-5 text-slate-500" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!appName.trim() || !appEmail.trim() || !appDest.trim()) return;
                try {
                  setAppSaving(true);
                  await adminApi.post("/study/admin/applications", {
                    applicantName: appName.trim(),
                    applicantEmail: appEmail.trim(),
                    applicantPhone: appPhone.trim() || undefined,
                    destination: appDest.trim(),
                    course: appCourse.trim() || undefined,
                    intake: appIntake.trim() || undefined,
                    notes: appNotes.trim() || undefined,
                  });
                  setAddAppOpen(false);
                  window.location.reload();
                } catch (err: any) {
                  alert(err?.message || "Failed to create application.");
                } finally {
                  setAppSaving(false);
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Student Name *</label>
                  <input type="text" required value={appName} onChange={(e) => setAppName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Student Email *</label>
                  <input type="email" required value={appEmail} onChange={(e) => setAppEmail(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                  <input type="text" value={appPhone} onChange={(e) => setAppPhone(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Destination Country *</label>
                  <input type="text" required value={appDest} onChange={(e) => setAppDest(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Course</label>
                  <input type="text" value={appCourse} onChange={(e) => setAppCourse(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Intake</label>
                  <input type="text" value={appIntake} onChange={(e) => setAppIntake(e.target.value)} placeholder="e.g. September 2027" className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                <textarea rows={2} value={appNotes} onChange={(e) => setAppNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddAppOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-bold">Cancel</button>
                <button type="submit" disabled={appSaving} className="rounded-xl bg-emerald-700 px-5 py-2 font-bold text-white disabled:opacity-50">
                  {appSaving ? "Saving..." : "Create Application"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </RoleGuard>
  );
}

function StudentDrawer({ student, canDeleteDoc, onClose, onAdvanceStage, onUpdateDoc, onAddNote, onUpdateTest }: any) {
  const [noteText, setNoteText] = useState("");
  const [selectedStage, setSelectedStage] = useState(student.stage);

  return (
    <>
      <div 
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100]" 
        onClick={onClose}
      />
      <div className="fixed inset-y-0 right-0 w-full sm:w-[600px] max-w-full bg-slate-50 shadow-2xl z-[110] flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-300 overflow-hidden">
        
        {/* Drawer Header */}
        <div className="flex items-center justify-between p-6 bg-white border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-4">
            <div className="size-12 rounded-full bg-[#0A0060] text-white flex items-center justify-center font-bold text-lg">
              {student.applicant_name.substring(0, 2).toUpperCase()}
            </div>
            <div>
              <h2 className="font-display font-bold text-xl text-slate-900 leading-tight">
                {student.applicant_name}
              </h2>
              <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="truncate max-w-[180px]">{student.applicant_email}</span>
                <span aria-hidden>•</span>
                <span>{student.applicant_phone}</span>
                <span aria-hidden>•</span>
                <span>{student.city}</span>
              </div>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
          >
            <X className="size-6" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          
          {/* Stage Progression */}
          <section>
            <h3 className="font-display font-bold text-slate-900 text-sm mb-3">Application Stage Progression</h3>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
              <div className="flex items-center gap-3">
                <label className="text-xs font-bold text-slate-700 shrink-0">Current Stage:</label>
                <select 
                  value={selectedStage}
                  onChange={e => setSelectedStage(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#0A0060]/20"
                >
                  <option value="INITIAL_CONSULTATION">1. Initial Consultation</option>
                  <option value="DOCUMENT_COLLATION">2. Document Collation</option>
                  <option value="UNIVERSITY_SUBMISSION">3. University Submissions</option>
                  <option value="OFFER_RECEIVED">4. Offer Received</option>
                  <option value="VISA_APPLICATION">5. Visa Application</option>
                  <option value="COMPLETED">6. Completed</option>
                </select>
                <button 
                  onClick={() => onAdvanceStage(selectedStage)}
                  className="px-4 py-2 bg-[#0A0060] text-white text-xs font-bold rounded-lg hover:bg-[#0A0060]/90 whitespace-nowrap cursor-pointer"
                >
                  Update Stage
                </button>
              </div>
            </div>
          </section>

          {/* Document Compliance */}
          <section>
            <h3 className="font-display font-bold text-slate-900 text-sm mb-3 flex items-center justify-between">
              <span>Documents Compliance Verification</span>
              <span className="text-xs font-normal text-slate-500 bg-white px-2 py-1 rounded border border-slate-200">{student.documents.length} Files</span>
            </h3>
            <div className="space-y-3">
              {student.documents.length === 0 && (
                <div className="p-4 bg-white border border-slate-200 border-dashed rounded-xl text-center text-sm text-slate-500">
                  No documents uploaded yet.
                </div>
              )}
              {student.documents.map((d: any) => (
                <div key={d.id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-slate-900 text-sm truncate">{d.name}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <button
                        onClick={async () => {
                          try {
                            const res = await adminApi.get<{ success: boolean; url: string; name: string }>(`/study/documents/${d.id}/download-url?admin=true`);
                            if (res && res.url) {
                              const link = document.createElement("a");
                              link.href = res.url;
                              link.download = res.name || d.name || "document";
                              link.target = "_blank";
                              document.body.appendChild(link);
                              link.click();
                              document.body.removeChild(link);
                            }
                          } catch {
                            alert("Failed to generate secure download link.");
                          }
                        }}
                        className="text-xs font-semibold text-[#0A0060] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>View / Download File (1h secure link)</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {d.status === 'PENDING' ? (
                      <>
                        <button onClick={() => onUpdateDoc(d.id, 'APPROVED')} className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold rounded-lg transition-colors cursor-pointer">
                          Approve ✓
                        </button>
                        <button onClick={() => onUpdateDoc(d.id, 'REJECTED')} className="px-3 py-1.5 bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 text-xs font-bold rounded-lg transition-colors cursor-pointer">
                          Reject
                        </button>
                      </>
                    ) : (
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        d.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        {d.status}
                      </span>
                    )}
                    {canDeleteDoc && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Permanently delete document "${d.name}"?`)) return;
                          try {
                            await adminApi.delete(`/study/admin/documents/${d.id}`);
                            window.location.reload();
                          } catch (err: any) {
                            alert(err?.message || "Failed to delete document.");
                          }
                        }}
                        className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
                        title="Delete Document"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Test Coordination */}
          <section>
            <h3 className="font-display font-bold text-slate-900 text-sm mb-3">Tests Coordination Status</h3>
            {student.tests.length === 0 && (
              <div className="p-4 bg-white border border-slate-200 rounded-xl text-sm text-slate-500">
                No standardized tests required for this application.
              </div>
            )}
            {student.tests.map((t: any) => (
              <div key={t.id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs mb-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-sm">{t.test_type}</span>
                  <select
                    value={t.status}
                    onChange={(e) => onUpdateTest && onUpdateTest(t.id, { status: e.target.value })}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-none"
                  >
                    <option value="PREP_ARRANGED">In Preparation</option>
                    <option value="TEST_SCHEDULED">Date Scheduled</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="NOT_REQUIRED">Waived / Not Required</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-slate-400 block font-medium">Exam Date</label>
                    <input
                      type="date"
                      defaultValue={t.test_date ? t.test_date.split("T")[0] : ""}
                      onBlur={(e) => onUpdateTest && onUpdateTest(t.id, { test_date: e.target.value || null })}
                      className="w-full mt-0.5 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-800 text-xs focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block font-medium">Verified / Reported Score</label>
                    <input
                      type="text"
                      placeholder="e.g. 1450, 7.5"
                      defaultValue={t.score || ""}
                      onBlur={(e) => onUpdateTest && onUpdateTest(t.id, { score: e.target.value })}
                      className="w-full mt-0.5 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-800 text-xs focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-slate-400 block font-medium text-xs">Advisor Notes</label>
                  <input
                    type="text"
                    placeholder="e.g. Target sitting confirmed"
                    defaultValue={t.notes || ""}
                    onBlur={(e) => onUpdateTest && onUpdateTest(t.id, { notes: e.target.value })}
                    className="w-full mt-0.5 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-800 text-xs focus:outline-none"
                  />
                </div>
              </div>
            ))}
          </section>

          {/* Internal Notes */}
          <section>
            <h3 className="font-display font-bold text-slate-900 text-sm mb-3 flex items-center justify-between">
              <span>Internal Case Notes</span>
              <span className="text-[10px] uppercase font-bold text-slate-400">Staff Only</span>
            </h3>
            <div className="flex gap-2 mb-4">
              <input 
                type="text" 
                placeholder="Add confidential consultant note..." 
                value={noteText}
                onChange={e => setNoteText(e.target.value)}
                className="flex-1 bg-white border border-slate-200 text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[#0A0060]"
              />
              <button 
                onClick={() => { onAddNote(noteText); setNoteText(""); }}
                className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-bold border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors shrink-0 cursor-pointer"
              >
                Add Note
              </button>
            </div>
            <div className="space-y-2">
              {student.notes.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-4">No internal notes yet.</p>
              )}
              {student.notes.map((note: any) => (
                <div key={note.id} className="p-3 bg-yellow-50 border border-yellow-100 rounded-lg">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[10px] font-bold text-slate-700">{note.author_name}</span>
                    <span className="text-[10px] text-slate-500">{new Date(note.created_at).toLocaleDateString()}</span>
                  </div>
                  <p className="text-xs text-slate-800">{note.text}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
