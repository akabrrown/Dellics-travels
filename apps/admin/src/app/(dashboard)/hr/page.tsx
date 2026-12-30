"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Briefcase,
  Users,
  Calendar,
  CheckSquare,
  FileText,
  BookOpen,
  UserPlus,
  Settings,
  Plus,
  Search,
  Check,
  X,
  Archive,
  Trash2,
  UserX,
  RefreshCw,
  DollarSign,
  TrendingUp,
  BarChart3,
  Edit2,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import { useRole } from "@/lib/roles";
import {
  AdminTileMenu,
  AdminTileBackHeader,
} from "@/components/AdminTileMenu";
import { StepWizardModal, FormLabel } from "@/components/CrmFormModals";
import {
  PrivateAttachmentsField,
  PrivateAttachmentMeta,
} from "@/components/private-attachments-field";
import {
  HrMyPayslipsAndReviews,
  HrPayrollTab,
  HrPerformanceTab,
  HrInsightsTab,
} from "@/components/hr/HrAdvancedTabs";

export type HrTab =
  | "me"
  | "payslips"
  | "people"
  | "leave"
  | "operations"
  | "policies"
  | "knowledge"
  | "hiring"
  | "payroll"
  | "performance"
  | "insights"
  | "settings";

const VALID_HR_TABS: HrTab[] = [
  "me",
  "payslips",
  "people",
  "leave",
  "operations",
  "policies",
  "knowledge",
  "hiring",
  "payroll",
  "performance",
  "insights",
  "settings",
];

export default function HrPage({ initialSection }: { initialSection?: HrTab } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const legacyTabParam = searchParams?.get("tab") as HrTab | null;
  const resolvedInitial: HrTab | null =
    initialSection || (legacyTabParam && VALID_HR_TABS.includes(legacyTabParam) ? legacyTabParam : null);
  const { checkPermission } = useRole();
  const canViewPeople = checkPermission("hr.people.view");
  const canManagePeople = checkPermission("hr.people.manage");
  const canViewLeave = checkPermission("hr.leave.view");
  const canManageLeave = checkPermission("hr.leave.manage");
  const canViewOps = checkPermission("hr.operations.view");
  const canManageOps = checkPermission("hr.operations.manage");
  const canViewPolicies = checkPermission("hr.policies.view");
  const canManagePolicies = checkPermission("hr.policies.manage");
  const canManageKnowledge = checkPermission("hr.knowledge.manage");
  const canViewHiring = checkPermission("hr.hiring.view");
  const canManageHiring = checkPermission("hr.hiring.manage");
  const canViewPayroll = checkPermission("hr.payroll.view");
  const canViewPerformance = checkPermission("hr.performance.view");
  const canViewInsights = checkPermission("hr.insights.view");
  const canManageSettings = checkPermission("hr.settings.manage");

  const [tab, setTab] = useState<HrTab | null>(resolvedInitial);
  useEffect(() => {
    if (initialSection) {
      setTab(initialSection);
    } else if (legacyTabParam && VALID_HR_TABS.includes(legacyTabParam)) {
      setTab(legacyTabParam);
    } else {
      setTab(null);
    }
  }, [initialSection, legacyTabParam]);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [loading, setLoading] = useState(true);

  // Self-service state
  const [myData, setMyData] = useState<any>(null);
  const [leaveTypeId, setLeaveTypeId] = useState("");
  const [leaveStart, setLeaveStart] = useState("");
  const [leaveEnd, setLeaveEnd] = useState("");
  const [leaveReason, setLeaveReason] = useState("");

  // Management state
  const [employees, setEmployees] = useState<any[]>([]);
  const [empSearch, setEmpSearch] = useState("");
  const [leaveRequests, setLeaveRequests] = useState<any[]>([]);
  const [opsData, setOpsData] = useState<{ checklists: any[]; docRequests: any[] }>({
    checklists: [],
    docRequests: [],
  });
  const [policiesData, setPoliciesData] = useState<{ policies: any[]; activeEmployeesCount: number }>({
    policies: [],
    activeEmployeesCount: 0,
  });
  const [articles, setArticles] = useState<any[]>([]);
  const [kbSearch, setKbSearch] = useState("");
  const [jobs, setJobs] = useState<any[]>([]);
  const [hrSettings, setHrSettings] = useState<any>(null);

  // Modals
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [empName, setEmpName] = useState("");
  const [empEmail, setEmpEmail] = useState("");
  const [empPhone, setEmpPhone] = useState("");
  const [empTitle, setEmpTitle] = useState("");
  const [empDeptId, setEmpDeptId] = useState("");
  const [empType, setEmpType] = useState("FULL_TIME");
  const [empStart, setEmpStart] = useState("");
  const [empEmergName, setEmpEmergName] = useState("");
  const [empEmergPhone, setEmpEmergPhone] = useState("");
  const [empSsnitNo, setEmpSsnitNo] = useState("");
  const [empTinNo, setEmpTinNo] = useState("");
  const [editingEmpId, setEditingEmpId] = useState<string | null>(null);
  const [empDocs, setEmpDocs] = useState<PrivateAttachmentMeta[]>([]);

  const [editingPolicyId, setEditingPolicyId] = useState<string | null>(null);
  const [editingKbId, setEditingKbId] = useState<string | null>(null);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [docReqEmpId, setDocReqEmpId] = useState("");
  const [docReqTitle, setDocReqTitle] = useState("");

  const [offboardTarget, setOffboardTarget] = useState<any>(null);
  const [leavingDate, setLeavingDate] = useState("");
  const [leavingReason, setLeavingReason] = useState("");

  const [policyTitle, setPolicyTitle] = useState("");
  const [policyVersion, setPolicyVersion] = useState("1.0");
  const [policyDate, setPolicyDate] = useState("");
  const [policyFiles, setPolicyFiles] = useState<PrivateAttachmentMeta[]>([]);

  const [kbTitle, setKbTitle] = useState("");
  const [kbCategory, setKbCategory] = useState("Operations");
  const [kbContent, setKbContent] = useState("");

  const [jobTitleInput, setJobTitleInput] = useState("");
  const [jobDesc, setJobDesc] = useState("");
  const [applicantModalJob, setApplicantModalJob] = useState<any>(null);
  const [appFullName, setAppFullName] = useState("");
  const [appEmail, setAppEmail] = useState("");
  const [appPhone, setAppPhone] = useState("");
  const [appCvs, setAppCvs] = useState<PrivateAttachmentMeta[]>([]);

  const [checklistEmpId, setChecklistEmpId] = useState("");
  const [checklistType, setChecklistType] = useState<"ONBOARDING" | "OFFBOARDING">("ONBOARDING");
  const [checklistTitle, setChecklistTitle] = useState("");
  const [checklistTasksText, setChecklistTasksText] = useState("");

  const [deptInput, setDeptInput] = useState("");
  const [leaveTypeName, setLeaveTypeName] = useState("");
  const [leaveTypeDays, setLeaveTypeDays] = useState("15");
  const [leaveTypePaid, setLeaveTypePaid] = useState(true);
  const [holidayName, setHolidayName] = useState("");
  const [holidayDate, setHolidayDate] = useState("");
  const [gradeName, setGradeName] = useState("");
  const [gradeMin, setGradeMin] = useState("");
  const [gradeMax, setGradeMax] = useState("");
  const [editingGradeId, setEditingGradeId] = useState<string | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);

  // 4-step Employee Wizard state
  const [empStep, setEmpStep] = useState(0);
  const [empFirstName, setEmpFirstName] = useState("");
  const [empLastName, setEmpLastName] = useState("");
  const [empDob, setEmpDob] = useState("");
  const [empGender, setEmpGender] = useState("");
  const [empMarital, setEmpMarital] = useState("");
  const [empGradeId, setEmpGradeId] = useState("");
  const [empManagerId, setEmpManagerId] = useState("");
  const [empSalary, setEmpSalary] = useState("");
  const [empPayMethod, setEmpPayMethod] = useState<"BANK_TRANSFER" | "MOMO">("BANK_TRANSFER");
  const [empBankName, setEmpBankName] = useState("");
  const [empBankBranch, setEmpBankBranch] = useState("");
  const [empAcctName, setEmpAcctName] = useState("");
  const [empAcctNo, setEmpAcctNo] = useState("");
  const [empMomoNet, setEmpMomoNet] = useState("MTN MoMo");
  const [empMomoNo, setEmpMomoNo] = useState("");

  const notify = (type: "success" | "error", text: string) => setToast({ type, text });

  const loadTab = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, kbRes] = await Promise.all([
        adminApi.get<{ data: any }>("/hr/me"),
        adminApi.get<{ data: any[] }>(`/hr/me/knowledge${kbSearch ? `?search=${encodeURIComponent(kbSearch)}` : ""}`),
      ]);
      setMyData(meRes?.data || null);
      setArticles(Array.isArray(kbRes?.data) ? kbRes.data : []);
      if (!leaveTypeId && meRes?.data?.leaveTypes?.[0]?.id) {
        setLeaveTypeId(meRes.data.leaveTypes[0].id);
      }

      await Promise.all([
        canViewPeople
          ? adminApi
              .get<{ data: any[] }>(`/hr/employees${empSearch ? `?search=${encodeURIComponent(empSearch)}` : ""}`)
              .then((res) => setEmployees(Array.isArray(res?.data) ? res.data : []))
          : Promise.resolve(),
        canViewLeave
          ? adminApi.get<{ data: any[] }>("/hr/leave").then((res) => setLeaveRequests(Array.isArray(res?.data) ? res.data : []))
          : Promise.resolve(),
        canViewOps
          ? adminApi.get<{ data: any }>("/hr/operations").then((res) => setOpsData(res?.data || { checklists: [], docRequests: [] }))
          : Promise.resolve(),
        canViewPolicies
          ? adminApi.get<{ data: any }>("/hr/policies").then((res) => setPoliciesData(res?.data || { policies: [], activeEmployeesCount: 0 }))
          : Promise.resolve(),
        canViewHiring
          ? adminApi.get<{ data: any[] }>("/hr/hiring/jobs").then((res) => setJobs(Array.isArray(res?.data) ? res.data : []))
          : Promise.resolve(),
        canManageSettings
          ? adminApi.get<{ data: any }>("/hr/settings").then((res) => setHrSettings(res?.data || null))
          : Promise.resolve(),
      ]);
    } catch (err: any) {
      notify("error", err?.message || "Failed to load HR data.");
    } finally {
      setLoading(false);
    }
  }, [
    kbSearch,
    empSearch,
    canViewPeople,
    canViewLeave,
    canViewOps,
    canViewPolicies,
    canViewHiring,
    canManageSettings,
    leaveTypeId,
  ]);

  useEffect(() => {
    loadTab();
  }, [loadTab]);

  const handleRequestLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.post("/hr/me/leave", {
        leaveTypeId,
        startDate: leaveStart,
        endDate: leaveEnd,
        reason: leaveReason,
      });
      notify("success", "Leave request submitted.");
      setLeaveStart("");
      setLeaveEnd("");
      setLeaveReason("");
      loadTab();
    } catch (err: any) {
      notify("error", err?.message || "Could not submit leave request.");
    }
  };

  const handleAckPolicy = async (policyId: string) => {
    try {
      await adminApi.post(`/hr/me/policies/${policyId}/acknowledge`, {});
      notify("success", "Policy acknowledged.");
      loadTab();
    } catch (err: any) {
      notify("error", err?.message || "Could not acknowledge policy.");
    }
  };

  const handleSaveEmployee = async () => {
    try {
      const combinedName =
        empFirstName.trim() || empLastName.trim()
          ? `${empFirstName.trim()} ${empLastName.trim()}`.trim()
          : empName.trim();
      const payload = {
        fullName: combinedName,
        firstName: empFirstName.trim() || undefined,
        lastName: empLastName.trim() || undefined,
        dateOfBirth: empDob || undefined,
        gender: empGender || undefined,
        maritalStatus: empMarital || undefined,
        workEmail: empEmail,
        phone: empPhone,
        jobTitle: empTitle,
        departmentId: empDeptId || undefined,
        jobGradeId: empGradeId || undefined,
        managerId: empManagerId || undefined,
        employmentType: empType,
        startDate: empStart || undefined,
        emergencyContactName: empEmergName,
        emergencyContactPhone: empEmergPhone,
        ssnitNumber: empSsnitNo,
        tinOrGhanaCard: empTinNo,
        basicSalary: empSalary ? Number(empSalary) : undefined,
        paymentMethod: empPayMethod,
        bankName: empBankName,
        bankBranch: empBankBranch,
        accountName: empAcctName,
        accountNumber: empAcctNo,
        momoNetwork: empMomoNet,
        momoNumber: empMomoNo,
        documents: empDocs,
      };
      if (editingEmpId) {
        await adminApi.patch(`/hr/employees/${editingEmpId}`, payload);
        notify("success", "Employee profile updated.");
      } else {
        await adminApi.post("/hr/employees", payload);
        notify("success", "Employee profile added.");
      }
      setEmpModalOpen(false);
      setEditingEmpId(null);
      setEmpStep(0);
      setEmpName("");
      setEmpFirstName("");
      setEmpLastName("");
      setEmpEmail("");
      setEmpPhone("");
      setEmpTitle("");
      setEmpSsnitNo("");
      setEmpTinNo("");
      setEmpDocs([]);
      loadTab();
    } catch (err: any) {
      notify("error", err?.message || "Failed to save employee.");
    }
  };

  const handleOffboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offboardTarget) return;
    try {
      await adminApi.post(`/hr/employees/${offboardTarget.id}/offboard`, {
        leavingDate,
        leavingReason,
      });
      notify("success", `${offboardTarget.full_name} marked as LEFT.`);
      setOffboardTarget(null);
      setLeavingDate("");
      setLeavingReason("");
      loadTab();
    } catch (err: any) {
      notify("error", err?.message || "Failed to offboard employee.");
    }
  };

  const handleDeleteEmployee = async (emp: any) => {
    if (!confirm(`Permanently delete employee "${emp.full_name}"? Only allowed when they have zero history.`)) return;
    try {
      await adminApi.delete(`/hr/employees/${emp.id}`);
      notify("success", "Employee deleted.");
      loadTab();
    } catch (err: any) {
      notify("error", err?.message || "Cannot delete employee.");
    }
  };

  const handleReviewLeave = async (id: string, decision: "APPROVED" | "REJECTED") => {
    try {
      await adminApi.post(`/hr/leave/${id}/review`, { decision });
      notify("success", `Leave ${decision.toLowerCase()}.`);
      loadTab();
    } catch (err: any) {
      notify("error", err?.message || "Failed to review leave.");
    }
  };

  const tabs: Array<{ id: HrTab; label: string; description: string; icon: any; show: boolean }> = [
    { id: "me", label: "My HR & Leave", description: "My profile & leave requests", icon: Briefcase, show: true },
    { id: "payslips", label: "My Payslips", description: "Your own payslips & performance reviews", icon: DollarSign, show: true },
    { id: "people", label: "People", description: "Employee directory & statutory IDs", icon: Users, show: canViewPeople },
    { id: "leave", label: "Time & Leave", description: "Leave approvals & team calendar", icon: Calendar, show: canViewLeave },
    { id: "operations", label: "HR Operations", description: "Onboarding, offboarding & document requests", icon: CheckSquare, show: canViewOps },
    { id: "policies", label: "Policies", description: "Company policies & acknowledgements", icon: FileText, show: true },
    { id: "knowledge", label: "Knowledge Hub", description: "Internal guides & SOP articles", icon: BookOpen, show: true },
    { id: "hiring", label: "Hiring", description: "Job openings & applicant pipeline", icon: UserPlus, show: canViewHiring },
    { id: "payroll", label: "Payroll", description: "PAYE, SSNIT, salaries & payslip runs", icon: DollarSign, show: canViewPayroll },
    { id: "performance", label: "Performance", description: "Review cycles & employee goals", icon: TrendingUp, show: canViewPerformance },
    { id: "insights", label: "Insights", description: "Headcount, leave & payroll analytics", icon: BarChart3, show: canViewInsights },
    { id: "settings", label: "HR Settings", description: "Departments, leave types & public holidays", icon: Settings, show: canManageSettings },
  ];

  const activeTabMeta = tabs.find((t) => t.id === tab) || null;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {toast && (
        <div
          className={`fixed top-4 right-4 z-[999] max-w-md p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-3 shadow-xl ${
            toast.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-rose-50 text-rose-800 border border-rose-200"
          }`}
        >
          <span>{toast.text}</span>
          <button onClick={() => setToast(null)} className="cursor-pointer"><X className="size-4" /></button>
        </div>
      )}

      {!tab ? (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6">
          <AdminTileMenu
            title="People & HR"
            subtitle="Choose a workspace below to manage your HR profile, staff directory, payroll, policies, and hiring."
            tiles={tabs
              .filter((t) => t.show)
              .map((t) => ({
                id: t.id,
                label: t.label,
                description: t.description,
                icon: t.icon,
                href: `/hr/${t.id}`,
              }))}
          />
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 space-y-6">
          <AdminTileBackHeader
            title={activeTabMeta?.label || "People & HR"}
            subtitle={activeTabMeta?.description}
            backHref="/hr"
            rightSlot={
              <button
                type="button"
                onClick={loadTab}
                className="px-3.5 py-2 text-xs font-bold border border-slate-200 bg-white rounded-xl hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="size-3.5" /> Refresh
              </button>
            }
          />

          <div>
            {loading ? (
              <div className="py-12 text-center text-xs text-slate-500">Loading HR workspace...</div>
            ) : (
              <>
              {/* TAB: MY HR & LEAVE */}
              {tab === "me" && (
                <div className="space-y-6">
                  {!myData?.employee ? (
                    <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      Your admin login is not yet linked to an HR employee profile. Ask HR to add your profile with your work email to request leave and track balances.
                    </div>
                  ) : (
                    <>
                      <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <div className="text-sm font-extrabold text-slate-900">{myData.employee.full_name}</div>
                          <div className="text-xs text-slate-600">{myData.employee.job_title} · {myData.employee.department_name || "General"}</div>
                          <div className="text-[11px] text-slate-500 mt-1">{myData.employee.work_email} · Status: <strong>{myData.employee.status}</strong></div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        {(myData.leaveBalances || []).map((b: any) => (
                          <div key={b.leaveTypeId} className="p-4 rounded-2xl border border-slate-200 bg-white">
                            <div className="text-[11px] font-bold text-slate-500">{b.name}</div>
                            <div className="text-xl font-extrabold text-[#0A0060] mt-1">
                              {b.remaining !== null ? `${b.remaining}d` : `${b.used}d`}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {b.entitlement > 0 ? `${b.used} used / ${b.entitlement}d` : "Unpaid / As needed"}
                            </div>
                          </div>
                        ))}
                      </div>

                      <form onSubmit={handleRequestLeave} className="p-5 rounded-2xl border border-slate-200 space-y-3 text-xs">
                        <h3 className="font-bold text-sm text-slate-900">Request Leave (Weekends &amp; Public Holidays Excluded)</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <select value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)} required className="px-3 py-2 border border-slate-200 rounded-xl bg-white">
                            {(myData.leaveTypes || []).map((lt: any) => (
                              <option key={lt.id} value={lt.id}>{lt.name}</option>
                            ))}
                          </select>
                          <input type="date" value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} required className="px-3 py-2 border border-slate-200 rounded-xl" />
                          <input type="date" value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} required className="px-3 py-2 border border-slate-200 rounded-xl" />
                          <input type="text" placeholder="Reason (optional)" value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-xl" />
                        </div>
                        <button type="submit" className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer">
                          Submit Leave Request
                        </button>
                      </form>
                    </>
                  )}
                  <HrMyPayslipsAndReviews notify={notify} />
                </div>
              )}

              {/* TAB: MY PAYSLIPS & REVIEWS */}
              {tab === "payslips" && <HrMyPayslipsAndReviews notify={notify} />}

              {/* TAB: PEOPLE DIRECTORY */}
              {tab === "people" && canViewPeople && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row justify-between gap-3">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-400" />
                      <input
                        value={empSearch}
                        onChange={(e) => setEmpSearch(e.target.value)}
                        placeholder="Search employees..."
                        className="pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-xl w-64"
                      />
                    </div>
                    {canManagePeople && (
                      <button
                        onClick={() => {
                          setEditingEmpId(null);
                          setEmpName("");
                          setEmpEmail("");
                          setEmpPhone("");
                          setEmpTitle("");
                          setEmpDeptId("");
                          setEmpType("FULL_TIME");
                          setEmpStart("");
                          setEmpEmergName("");
                          setEmpEmergPhone("");
                          setEmpSsnitNo("");
                          setEmpTinNo("");
                          setEmpDocs([]);
                          setEmpModalOpen(true);
                        }}
                        className="px-4 py-2 text-xs font-bold bg-[#0A0060] text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer self-start"
                      >
                        <Plus className="size-3.5" /> Add Employee
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto border border-slate-100 rounded-2xl">
                    <table className="w-full text-left text-xs min-w-[750px]">
                      <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Employee</th>
                          <th className="px-4 py-3">Role &amp; Dept</th>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {employees.length === 0 ? (
                          <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-400">No employees added yet.</td></tr>
                        ) : employees.map((emp) => (
                          <tr key={emp.id}>
                            <td className="px-4 py-3">
                              <div className="font-bold text-slate-900">{emp.full_name}</div>
                              <div className="text-[11px] text-slate-500">{emp.work_email}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold">{emp.job_title}</div>
                              <div className="text-[11px] text-slate-500">{emp.department_name || "-"}</div>
                            </td>
                            <td className="px-4 py-3">{emp.employment_type}</td>
                            <td className="px-4 py-3">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                emp.status === "LEFT" ? "bg-slate-200 text-slate-700" : "bg-emerald-100 text-emerald-800"
                              }`}>
                                {emp.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right space-x-1.5">
                              {canManagePeople && (
                                <button
                                  onClick={() => {
                                    setEditingEmpId(emp.id);
                                    setEmpName(emp.full_name || "");
                                    setEmpEmail(emp.work_email || "");
                                    setEmpPhone(emp.phone || "");
                                    setEmpTitle(emp.job_title || "");
                                    setEmpDeptId(emp.department_id || "");
                                    setEmpType(emp.employment_type || "FULL_TIME");
                                    setEmpStart(emp.start_date ? emp.start_date.slice(0, 10) : "");
                                    setEmpEmergName(emp.emergency_contact_name || "");
                                    setEmpEmergPhone(emp.emergency_contact_phone || "");
                                    setEmpSsnitNo(emp.ssnit_number || "");
                                    setEmpTinNo(emp.tin_or_ghana_card || "");
                                    setEmpDocs(Array.isArray(emp.documents) ? emp.documents : []);
                                    setEmpModalOpen(true);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit2 className="size-3" /> Edit
                                </button>
                              )}
                              {canManagePeople && emp.status !== "LEFT" && (
                                <button
                                  onClick={() => setOffboardTarget(emp)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <UserX className="size-3" /> Offboard
                                </button>
                              )}
                              {canManagePeople && (
                                <button
                                  onClick={() => handleDeleteEmployee(emp)}
                                  className="px-2 py-1 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                                  title="Delete (only if no history)"
                                >
                                  <Trash2 className="size-3" />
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

              {/* TAB: TIME & LEAVE (HR) */}
              {tab === "leave" && canViewLeave && (
                <div className="space-y-4">
                  <h3 className="font-bold text-sm text-slate-900">Team Leave Requests</h3>
                  <div className="overflow-x-auto border border-slate-100 rounded-2xl">
                    <table className="w-full text-left text-xs min-w-[700px]">
                      <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Employee</th>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3">Dates</th>
                          <th className="px-4 py-3">Days</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {leaveRequests.length === 0 ? (
                          <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-400">No leave requests yet.</td></tr>
                        ) : leaveRequests.map((lr) => (
                          <tr key={lr.id}>
                            <td className="px-4 py-3 font-bold">{lr.employee?.full_name}</td>
                            <td className="px-4 py-3">{lr.leave_type?.name}</td>
                            <td className="px-4 py-3">{lr.start_date?.slice(0, 10)} → {lr.end_date?.slice(0, 10)}</td>
                            <td className="px-4 py-3 font-bold">{lr.days_requested}d</td>
                            <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100">{lr.status}</span></td>
                            <td className="px-4 py-3 text-right space-x-1.5">
                              {canManageLeave && lr.status === "PENDING" && (
                                <>
                                  <button onClick={() => handleReviewLeave(lr.id, "APPROVED")} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer">
                                    <Check className="size-3" /> Approve
                                  </button>
                                  <button onClick={() => handleReviewLeave(lr.id, "REJECTED")} className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer">
                                    <X className="size-3" /> Reject
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB: HR OPERATIONS */}
              {tab === "operations" && canViewOps && (
                <div className="space-y-6 text-xs">
                  {canManageOps && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const tasks = checklistTasksText.split("\n").map((t) => ({ title: t.trim() })).filter((t) => t.title);
                        await adminApi.post("/hr/operations/checklists", {
                          employeeId: checklistEmpId,
                          type: checklistType,
                          title: checklistTitle,
                          tasks,
                        });
                        notify("success", "Checklist created.");
                        setChecklistTitle("");
                        setChecklistTasksText("");
                        loadTab();
                      }}
                      className="p-4 rounded-2xl border border-slate-200 space-y-3"
                    >
                      <h3 className="font-bold text-sm">New Onboarding / Offboarding Checklist</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select value={checklistEmpId} onChange={(e) => setChecklistEmpId(e.target.value)} required className="px-3 py-2 border border-slate-200 rounded-xl bg-white">
                          <option value="">Select Employee...</option>
                          {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                        </select>
                        <select value={checklistType} onChange={(e) => setChecklistType(e.target.value as any)} className="px-3 py-2 border border-slate-200 rounded-xl bg-white">
                          <option value="ONBOARDING">Onboarding</option>
                          <option value="OFFBOARDING">Offboarding</option>
                        </select>
                        <input value={checklistTitle} onChange={(e) => setChecklistTitle(e.target.value)} placeholder="Checklist title" required className="px-3 py-2 border border-slate-200 rounded-xl" />
                      </div>
                      <textarea rows={2} value={checklistTasksText} onChange={(e) => setChecklistTasksText(e.target.value)} placeholder="One task per line..." className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
                      <button type="submit" className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer">Create Checklist</button>
                    </form>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(opsData.checklists || []).map((cl) => (
                      <div key={cl.id} className="p-4 rounded-2xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">{cl.title}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700">{cl.type}</span>
                            {canManageOps && (
                              <>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const t = prompt("New task title:");
                                    if (!t?.trim()) return;
                                    try {
                                      await adminApi.post(`/hr/operations/checklists/${cl.id}/tasks`, { title: t.trim() });
                                      notify("success", "Task added.");
                                      loadTab();
                                    } catch (err: any) {
                                      notify("error", err?.message || "Failed to add task.");
                                    }
                                  }}
                                  className="px-2 py-0.5 bg-slate-100 rounded text-[10px] font-bold cursor-pointer"
                                >
                                  + Task
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!confirm(`Are you sure you want to delete checklist "${cl.title}"?`)) return;
                                    try {
                                      await adminApi.delete(`/hr/operations/checklists/${cl.id}`);
                                      notify("success", "Checklist deleted.");
                                      loadTab();
                                    } catch (err: any) {
                                      notify("error", err?.message || "Failed to delete checklist.");
                                    }
                                  }}
                                  className="text-rose-500 cursor-pointer"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-500">{cl.employee?.full_name}</div>
                        <div className="space-y-1 pt-2">
                          {(cl.tasks || []).map((task: any) => (
                            <div key={task.id} className="flex items-center justify-between gap-2">
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={task.is_completed}
                                  disabled={!canManageOps}
                                  onChange={async (e) => {
                                    await adminApi.patch(`/hr/operations/tasks/${task.id}`, { isCompleted: e.target.checked });
                                    loadTab();
                                  }}
                                />
                                <span className={task.is_completed ? "line-through text-slate-400" : "text-slate-700"}>{task.title}</span>
                              </label>
                              {canManageOps && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!confirm(`Are you sure you want to delete task "${task.title}"?`)) return;
                                    await adminApi.delete(`/hr/operations/tasks/${task.id}`);
                                    notify("success", "Task deleted.");
                                    loadTab();
                                  }}
                                  className="text-rose-400 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="size-3" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Document Requests */}
                  <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                    <h3 className="font-bold text-sm">Employee Document Requests</h3>
                    {canManageOps && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!docReqEmpId || !docReqTitle.trim()) return;
                          try {
                            await adminApi.post("/hr/operations/doc-requests", {
                              employeeId: docReqEmpId,
                              documentName: docReqTitle.trim(),
                            });
                            notify("success", "Document request created.");
                            setDocReqTitle("");
                            loadTab();
                          } catch (err: any) {
                            notify("error", err?.message || "Failed to create document request.");
                          }
                        }}
                        className="flex flex-wrap gap-2"
                      >
                        <select value={docReqEmpId} onChange={(e) => setDocReqEmpId(e.target.value)} required className="px-3 py-2 border border-slate-200 rounded-xl bg-white">
                          <option value="">Employee...</option>
                          {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                        </select>
                        <input value={docReqTitle} onChange={(e) => setDocReqTitle(e.target.value)} placeholder="Requested document (e.g. Passport copy)" required className="flex-1 min-w-[200px] px-3 py-2 border border-slate-200 rounded-xl" />
                        <button type="submit" className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer">Request</button>
                      </form>
                    )}
                    <div className="space-y-1.5">
                      {(opsData.docRequests || []).length === 0 ? (
                        <p className="text-slate-400">No document requests yet.</p>
                      ) : (opsData.docRequests || []).map((dr: any) => (
                        <div key={dr.id} className="p-2.5 rounded-xl bg-slate-50 flex items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-slate-900">{dr.document_name}</span> · <span className="text-slate-500">{dr.employee?.full_name}</span> · <span className="font-semibold">{dr.status}</span>
                          </div>
                          {canManageOps && (
                            <div className="flex items-center gap-1.5">
                              {dr.status !== "SUBMITTED" && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await adminApi.patch(`/hr/operations/doc-requests/${dr.id}`, { status: "SUBMITTED" });
                                    notify("success", "Marked submitted.");
                                    loadTab();
                                  }}
                                  className="px-2 py-1 bg-emerald-50 text-emerald-700 rounded font-bold cursor-pointer"
                                >
                                  Mark Submitted
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!confirm(`Are you sure you want to delete request "${dr.document_name}"?`)) return;
                                  await adminApi.delete(`/hr/operations/doc-requests/${dr.id}`);
                                  notify("success", "Document request deleted.");
                                  loadTab();
                                }}
                                className="text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: POLICIES */}
              {tab === "policies" && (
                <div className="space-y-6 text-xs">
                  {canManagePolicies && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!editingPolicyId && !policyFiles[0]) {
                          notify("error", "Upload a policy PDF first.");
                          return;
                        }
                        if (editingPolicyId) {
                          await adminApi.patch(`/hr/policies/${editingPolicyId}`, {
                            title: policyTitle,
                            version: policyVersion,
                            effectiveDate: policyDate,
                          });
                          notify("success", "Policy updated.");
                        } else {
                          await adminApi.post("/hr/policies", {
                            title: policyTitle,
                            version: policyVersion,
                            effectiveDate: policyDate,
                            attachment: policyFiles[0],
                          });
                          notify("success", "Policy published.");
                        }
                        setEditingPolicyId(null);
                        setPolicyTitle("");
                        setPolicyVersion("1.0");
                        setPolicyDate("");
                        setPolicyFiles([]);
                        loadTab();
                      }}
                      className="p-4 rounded-2xl border border-slate-200 space-y-3"
                    >
                      <h3 className="font-bold text-sm">{editingPolicyId ? "Edit Policy" : "Upload Policy (PDF)"}</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input value={policyTitle} onChange={(e) => setPolicyTitle(e.target.value)} placeholder="Policy Title" required className="px-3 py-2 border border-slate-200 rounded-xl" />
                        <input value={policyVersion} onChange={(e) => setPolicyVersion(e.target.value)} placeholder="Version (e.g. 1.0)" className="px-3 py-2 border border-slate-200 rounded-xl" />
                        <input type="date" value={policyDate} onChange={(e) => setPolicyDate(e.target.value)} required className="px-3 py-2 border border-slate-200 rounded-xl" />
                      </div>
                      {!editingPolicyId && (
                        <PrivateAttachmentsField entityType="HR_POLICY" value={policyFiles} onChange={setPolicyFiles} label="Policy PDF (Private Bucket)" />
                      )}
                      <div className="flex gap-2">
                        <button type="submit" className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer">
                          {editingPolicyId ? "Update Policy" : "Publish Policy"}
                        </button>
                        {editingPolicyId && (
                          <button type="button" onClick={() => { setEditingPolicyId(null); setPolicyTitle(""); setPolicyDate(""); }} className="px-3 py-2 border border-slate-200 rounded-xl font-bold">
                            Cancel
                          </button>
                        )}
                      </div>
                    </form>
                  )}

                  <div className="space-y-3">
                    {(canViewPolicies ? policiesData.policies : myData?.policies || []).map((p: any) => (
                      <div key={p.id} className="p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="font-bold text-slate-900">{p.title} (v{p.version})</div>
                          <div className="text-[11px] text-slate-500">
                            Effective: {p.effective_date?.slice(0, 10)} · {p.is_active ? "Active" : "Archived"}
                            {canViewPolicies && ` · ${p.acknowledgements?.length || 0}/${policiesData.activeEmployeesCount} acknowledged`}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {p.is_active && !p.acknowledgedAt && myData?.employee && (
                            <button onClick={() => handleAckPolicy(p.id)} className="px-3 py-1.5 bg-emerald-600 text-white font-bold rounded-lg cursor-pointer">
                              I Acknowledge
                            </button>
                          )}
                          {p.acknowledgedAt && (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold">Acknowledged</span>
                          )}
                          {canManagePolicies && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPolicyId(p.id);
                                setPolicyTitle(p.title || "");
                                setPolicyVersion(p.version || "1.0");
                                setPolicyDate(p.effective_date?.slice(0, 10) || "");
                              }}
                              className="px-2.5 py-1.5 bg-slate-100 text-slate-700 font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit2 className="size-3" /> Edit
                            </button>
                          )}
                          {canManagePolicies && p.is_active && (
                            <button
                              onClick={async () => {
                                if (!confirm(`Are you sure you want to archive policy "${p.title}"?`)) return;
                                await adminApi.post(`/hr/policies/${p.id}/archive`, {});
                                notify("success", "Policy archived.");
                                loadTab();
                              }}
                              className="px-2.5 py-1.5 bg-amber-50 text-amber-800 font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Archive className="size-3" /> Archive
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB: KNOWLEDGE HUB */}
              {tab === "knowledge" && (
                <div className="space-y-5 text-xs">
                  <div className="relative max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-400" />
                    <input value={kbSearch} onChange={(e) => setKbSearch(e.target.value)} placeholder="Search guides & SOPs..." className="pl-8 pr-3 py-2 border border-slate-200 rounded-xl w-full" />
                  </div>

                  {canManageKnowledge && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (editingKbId) {
                          await adminApi.patch(`/hr/knowledge/${editingKbId}`, { title: kbTitle, category: kbCategory, content: kbContent });
                          notify("success", "Article updated.");
                        } else {
                          await adminApi.post("/hr/knowledge", { title: kbTitle, category: kbCategory, content: kbContent });
                          notify("success", "Article published.");
                        }
                        setEditingKbId(null);
                        setKbTitle("");
                        setKbContent("");
                        loadTab();
                      }}
                      className="p-4 rounded-2xl border border-slate-200 space-y-2.5"
                    >
                      <h3 className="font-bold text-sm">{editingKbId ? "Edit Knowledge Article" : "New Knowledge Article"}</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input value={kbTitle} onChange={(e) => setKbTitle(e.target.value)} placeholder="Title" required className="px-3 py-2 border border-slate-200 rounded-xl" />
                        <input value={kbCategory} onChange={(e) => setKbCategory(e.target.value)} placeholder="Category (e.g. Ticketing, Visa)" className="px-3 py-2 border border-slate-200 rounded-xl" />
                      </div>
                      <textarea rows={3} value={kbContent} onChange={(e) => setKbContent(e.target.value)} placeholder="Guide steps..." required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
                      <div className="flex gap-2">
                        <button type="submit" className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer">
                          {editingKbId ? "Update Article" : "Publish Article"}
                        </button>
                        {editingKbId && (
                          <button type="button" onClick={() => { setEditingKbId(null); setKbTitle(""); setKbContent(""); }} className="px-3 py-2 border border-slate-200 rounded-xl font-bold">
                            Cancel
                          </button>
                        )}
                      </div>
                    </form>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {articles.length === 0 ? (
                      <div className="col-span-2 py-8 text-center text-slate-400">No articles yet.</div>
                    ) : articles.map((a) => (
                      <div key={a.id} className="p-4 rounded-2xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700">{a.category}</span>
                          {canManageKnowledge && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingKbId(a.id);
                                  setKbTitle(a.title || "");
                                  setKbCategory(a.category || "Operations");
                                  setKbContent(a.content || "");
                                }}
                                className="text-indigo-700 font-bold cursor-pointer"
                              >
                                <Edit2 className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!confirm(`Are you sure you want to delete article "${a.title}"?`)) return;
                                  await adminApi.delete(`/hr/knowledge/${a.id}`);
                                  notify("success", "Article deleted.");
                                  loadTab();
                                }}
                                className="text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                        <h4 className="font-bold text-sm text-slate-900">{a.title}</h4>
                        <p className="text-slate-600 whitespace-pre-line">{a.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB: HIRING */}
              {tab === "hiring" && canViewHiring && (
                <div className="space-y-6 text-xs">
                  {canManageHiring && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (editingJobId) {
                          await adminApi.patch(`/hr/hiring/jobs/${editingJobId}`, { title: jobTitleInput, description: jobDesc });
                          notify("success", "Job opening updated.");
                        } else {
                          await adminApi.post("/hr/hiring/jobs", { title: jobTitleInput, description: jobDesc });
                          notify("success", "Job opening posted.");
                        }
                        setEditingJobId(null);
                        setJobTitleInput("");
                        setJobDesc("");
                        loadTab();
                      }}
                      className="p-4 rounded-2xl border border-slate-200 space-y-2.5"
                    >
                      <h3 className="font-bold text-sm">{editingJobId ? "Edit Job Opening" : "New Job Opening"}</h3>
                      <input value={jobTitleInput} onChange={(e) => setJobTitleInput(e.target.value)} placeholder="Job Title" required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
                      <textarea rows={2} value={jobDesc} onChange={(e) => setJobDesc(e.target.value)} placeholder="Description..." required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
                      <div className="flex gap-2">
                        <button type="submit" className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer">
                          {editingJobId ? "Update Opening" : "Create Opening"}
                        </button>
                        {editingJobId && (
                          <button type="button" onClick={() => { setEditingJobId(null); setJobTitleInput(""); setJobDesc(""); }} className="px-3 py-2 border border-slate-200 rounded-xl font-bold">
                            Cancel
                          </button>
                        )}
                      </div>
                    </form>
                  )}

                  {jobs.map((job) => (
                    <div key={job.id} className="p-5 rounded-2xl border border-slate-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-sm text-slate-900">{job.title}</h4>
                          <p className="text-slate-500">{job.location} · {job.status} · {job.applicants?.length || 0} applicant(s)</p>
                        </div>
                        {canManageHiring && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingJobId(job.id);
                                setJobTitleInput(job.title || "");
                                setJobDesc(job.description || "");
                              }}
                              className="px-2.5 py-1.5 bg-slate-100 text-slate-700 font-bold rounded-lg cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!confirm(`Are you sure you want to delete/close "${job.title}"?`)) return;
                                await adminApi.delete(`/hr/hiring/jobs/${job.id}`);
                                notify("success", "Job opening removed/closed.");
                                loadTab();
                              }}
                              className="px-2.5 py-1.5 bg-rose-50 text-rose-600 font-bold rounded-lg cursor-pointer"
                            >
                              Delete
                            </button>
                            <button onClick={() => setApplicantModalJob(job)} className="px-3 py-1.5 bg-[#0A0060] text-white font-bold rounded-lg cursor-pointer">
                              + Add Applicant
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="space-y-2">
                        {(job.applicants || []).map((ap: any) => (
                          <div key={ap.id} className="p-3 rounded-xl bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <span className="font-bold text-slate-900">{ap.full_name}</span> ({ap.email})
                            </div>
                            <div className="flex items-center gap-2">
                              <select
                                disabled={!canManageHiring}
                                value={ap.stage}
                                onChange={async (e) => {
                                  await adminApi.patch(`/hr/hiring/applicants/${ap.id}/stage`, { stage: e.target.value });
                                  notify("success", e.target.value === "HIRED" ? "Applicant hired and employee profile created!" : "Stage updated.");
                                  loadTab();
                                }}
                                className="px-2.5 py-1 border border-slate-200 rounded-lg bg-white font-bold"
                              >
                                {["APPLIED", "SCREENING", "INTERVIEW", "OFFER", "HIRED", "REJECTED"].map((st) => (
                                  <option key={st} value={st}>{st}</option>
                                ))}
                              </select>
                              {canManageHiring && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!confirm(`Are you sure you want to delete applicant "${ap.full_name}"?`)) return;
                                    try {
                                      await adminApi.delete(`/hr/hiring/applicants/${ap.id}`);
                                      notify("success", "Applicant deleted.");
                                      loadTab();
                                    } catch (err: any) {
                                      notify("error", err?.message || "Failed to delete applicant.");
                                    }
                                  }}
                                  className="text-rose-500 cursor-pointer"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* TAB: PAYROLL */}
              {tab === "payroll" && canViewPayroll && <HrPayrollTab notify={notify} />}

              {/* TAB: PERFORMANCE */}
              {tab === "performance" && canViewPerformance && (
                <HrPerformanceTab employees={employees} notify={notify} />
              )}

              {/* TAB: INSIGHTS */}
              {tab === "insights" && canViewInsights && <HrInsightsTab />}

              {/* TAB: HR SETTINGS */}
              {tab === "settings" && canManageSettings && hrSettings && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
                  {/* Departments */}
                  <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                    <h3 className="font-bold text-sm">Departments</h3>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!deptInput.trim()) {
                          notify("error", "Department name is required.");
                          return;
                        }
                        setSettingsSaving(true);
                        try {
                          const res = await adminApi.post<{ data: any }>("/hr/settings/departments", {
                            name: deptInput.trim(),
                          });
                          if (res?.data) {
                            setHrSettings((prev: any) => ({
                              ...prev,
                              departments: [...(prev?.departments || []), res.data],
                            }));
                          }
                          setDeptInput("");
                          notify("success", "Department added.");
                          await loadTab();
                        } catch (err: any) {
                          notify("error", err?.message || "Failed to add department.");
                        } finally {
                          setSettingsSaving(false);
                        }
                      }}
                      className="flex gap-2"
                    >
                      <input
                        value={deptInput}
                        onChange={(e) => setDeptInput(e.target.value)}
                        placeholder="New department name"
                        className="flex-1 px-3 py-2 border border-slate-200 rounded-xl"
                      />
                      <button
                        type="submit"
                        disabled={settingsSaving}
                        className="px-3 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
                      >
                        Add
                      </button>
                    </form>
                    <div className="space-y-1.5">
                      {(hrSettings.departments || []).length === 0 ? (
                        <span className="text-slate-400">No departments yet.</span>
                      ) : (
                        (hrSettings.departments || []).map((d: any) => (
                          <div key={d.id} className="flex items-center justify-between py-1 border-b border-slate-100">
                            <span className="font-semibold">{d.name}</span>
                            <span className="space-x-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  const nextName = prompt("Rename department:", d.name);
                                  if (!nextName?.trim()) return;
                                  try {
                                    await adminApi.patch(`/hr/settings/departments/${d.id}`, { name: nextName.trim() });
                                    notify("success", "Department updated.");
                                    await loadTab();
                                  } catch (err: any) {
                                    notify("error", err?.message || "Failed to update department.");
                                  }
                                }}
                                className="text-indigo-700 font-bold cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!confirm(`Are you sure you want to delete department "${d.name}"?`)) return;
                                  try {
                                    await adminApi.delete(`/hr/settings/departments/${d.id}`);
                                    notify("success", "Department deleted.");
                                    await loadTab();
                                  } catch (err: any) {
                                    notify("error", err?.message || "Failed to delete department.");
                                  }
                                }}
                                className="text-rose-500 font-bold cursor-pointer"
                              >
                                Delete
                              </button>
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Leave Types */}
                  <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                    <h3 className="font-bold text-sm">Leave Types</h3>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!leaveTypeName.trim()) {
                          notify("error", "Leave type name is required.");
                          return;
                        }
                        const autoCode = leaveTypeName
                          .trim()
                          .toUpperCase()
                          .replace(/[^A-Z0-9]+/g, "_")
                          .replace(/^_|_$/g, "")
                          .slice(0, 24);
                        setSettingsSaving(true);
                        try {
                          const res = await adminApi.post<{ data: any }>("/hr/settings/leave-types", {
                            name: leaveTypeName.trim(),
                            code: autoCode || "CUSTOM_LEAVE",
                            daysPerYear: Number(leaveTypeDays) || 0,
                            isPaid: leaveTypePaid,
                          });
                          if (res?.data) {
                            setHrSettings((prev: any) => ({
                              ...prev,
                              leaveTypes: [...(prev?.leaveTypes || []), res.data],
                            }));
                          }
                          setLeaveTypeName("");
                          setLeaveTypeDays("15");
                          setLeaveTypePaid(true);
                          notify("success", "Leave type added.");
                          await loadTab();
                        } catch (err: any) {
                          notify("error", err?.message || "Failed to add leave type.");
                        } finally {
                          setSettingsSaving(false);
                        }
                      }}
                      className="space-y-2"
                    >
                      <input
                        value={leaveTypeName}
                        onChange={(e) => setLeaveTypeName(e.target.value)}
                        placeholder="Leave type name (e.g. Study Leave)"
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={365}
                          value={leaveTypeDays}
                          onChange={(e) => setLeaveTypeDays(e.target.value)}
                          placeholder="Days/year"
                          className="w-24 px-3 py-2 border border-slate-200 rounded-xl"
                        />
                        <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={leaveTypePaid}
                            onChange={(e) => setLeaveTypePaid(e.target.checked)}
                          />
                          <span>Paid</span>
                        </label>
                        <button
                          type="submit"
                          disabled={settingsSaving}
                          className="ml-auto px-3 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
                        >
                          Add
                        </button>
                      </div>
                    </form>
                    <div className="space-y-1">
                      {(hrSettings.leaveTypes || []).map((lt: any) => (
                        <div key={lt.id} className="flex items-center justify-between py-1 border-b border-slate-100 gap-2">
                          <div>
                            <span className="font-semibold text-slate-800">{lt.name}</span>{" "}
                            <span className="text-slate-500">({lt.days_per_year}d/yr · {lt.is_paid ? "Paid" : "Unpaid"})</span>
                          </div>
                          <span className="space-x-2 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                const days = prompt(`Days per year for "${lt.name}":`, String(lt.days_per_year));
                                if (days === null) return;
                                try {
                                  await adminApi.post("/hr/settings/leave-types", {
                                    id: lt.id,
                                    name: lt.name,
                                    code: lt.code,
                                    daysPerYear: Number(days) || 0,
                                    isPaid: lt.is_paid,
                                  });
                                  notify("success", "Leave type updated.");
                                  await loadTab();
                                } catch (err: any) {
                                  notify("error", err?.message || "Failed to update leave type.");
                                }
                              }}
                              className="text-indigo-700 font-bold cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!confirm(`Are you sure you want to delete leave type "${lt.name}"?`)) return;
                                try {
                                  await adminApi.delete(`/hr/settings/leave-types/${lt.id}`);
                                  notify("success", "Leave type deleted.");
                                  await loadTab();
                                } catch (err: any) {
                                  notify("error", err?.message || "Failed to delete leave type.");
                                }
                              }}
                              className="text-rose-500 font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Public Holidays */}
                  <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                    <h3 className="font-bold text-sm">Public Holidays</h3>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!holidayName.trim() || !holidayDate) {
                          notify("error", "Holiday name and date are required.");
                          return;
                        }
                        setSettingsSaving(true);
                        try {
                          const res = await adminApi.post<{ data: any }>("/hr/settings/holidays", {
                            name: holidayName.trim(),
                            holidayDate,
                          });
                          if (res?.data) {
                            setHrSettings((prev: any) => ({
                              ...prev,
                              holidays: [...(prev?.holidays || []), res.data],
                            }));
                          }
                          setHolidayName("");
                          setHolidayDate("");
                          notify("success", "Public holiday added.");
                          await loadTab();
                        } catch (err: any) {
                          notify("error", err?.message || "Failed to add public holiday.");
                        } finally {
                          setSettingsSaving(false);
                        }
                      }}
                      className="space-y-2"
                    >
                      <input
                        value={holidayName}
                        onChange={(e) => setHolidayName(e.target.value)}
                        placeholder="Holiday name"
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                      />
                      <div className="flex gap-2">
                        <input
                          type="date"
                          value={holidayDate}
                          onChange={(e) => setHolidayDate(e.target.value)}
                          className="flex-1 px-3 py-2 border border-slate-200 rounded-xl"
                        />
                        <button
                          type="submit"
                          disabled={settingsSaving}
                          className="px-3 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
                        >
                          Add
                        </button>
                      </div>
                    </form>
                    <div className="space-y-1">
                      {(hrSettings.holidays || []).length === 0 ? (
                        <span className="text-slate-400">No public holidays added yet.</span>
                      ) : (
                        (hrSettings.holidays || []).map((h: any) => (
                          <div key={h.id} className="flex items-center justify-between py-1 border-b border-slate-100">
                            <span><strong>{h.name}</strong> ({h.holiday_date?.slice(0, 10)})</span>
                            <span className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  const nextName = prompt("Holiday name:", h.name);
                                  if (!nextName?.trim()) return;
                                  try {
                                    await adminApi.patch(`/hr/settings/holidays/${h.id}`, { name: nextName.trim() });
                                    notify("success", "Holiday updated.");
                                    await loadTab();
                                  } catch (err: any) {
                                    notify("error", err?.message || "Failed to update holiday.");
                                  }
                                }}
                                className="text-indigo-700 font-bold cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!confirm(`Are you sure you want to delete holiday "${h.name}"?`)) return;
                                  try {
                                    await adminApi.delete(`/hr/settings/holidays/${h.id}`);
                                    notify("success", "Public holiday removed.");
                                    await loadTab();
                                  } catch (err: any) {
                                    notify("error", err?.message || "Failed to remove holiday.");
                                  }
                                }}
                                className="text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Job Grades (Optional Salary Ranges) */}
                  <div className="p-4 rounded-2xl border border-slate-200 space-y-3 lg:col-span-3">
                    <h3 className="font-bold text-sm">Job Grades (Optional Salary Pre-fill)</h3>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!gradeName.trim()) return;
                        try {
                          if (editingGradeId) {
                            await adminApi.patch(`/hr/settings/job-grades/${editingGradeId}`, {
                              name: gradeName.trim(),
                              minSalary: Number(gradeMin) || 0,
                              maxSalary: Number(gradeMax) || 0,
                            });
                            notify("success", "Job grade updated.");
                          } else {
                            await adminApi.post("/hr/settings/job-grades", {
                              name: gradeName.trim(),
                              minSalary: Number(gradeMin) || 0,
                              maxSalary: Number(gradeMax) || 0,
                            });
                            notify("success", "Job grade added.");
                          }
                          setEditingGradeId(null);
                          setGradeName("");
                          setGradeMin("");
                          setGradeMax("");
                          await loadTab();
                        } catch (err: any) {
                          notify("error", err?.message || "Failed to save job grade.");
                        }
                      }}
                      className="flex flex-wrap gap-2"
                    >
                      <input value={gradeName} onChange={(e) => setGradeName(e.target.value)} placeholder="Grade Name (e.g. Grade B - Officer)" className="flex-1 min-w-[180px] px-3 py-2 border border-slate-200 rounded-xl" />
                      <input type="number" step="0.01" value={gradeMin} onChange={(e) => setGradeMin(e.target.value)} placeholder="Min Salary (GHS)" className="w-36 px-3 py-2 border border-slate-200 rounded-xl" />
                      <input type="number" step="0.01" value={gradeMax} onChange={(e) => setGradeMax(e.target.value)} placeholder="Max Salary (GHS)" className="w-36 px-3 py-2 border border-slate-200 rounded-xl" />
                      <button type="submit" className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer">
                        {editingGradeId ? "Update" : "Add Grade"}
                      </button>
                      {editingGradeId && (
                        <button type="button" onClick={() => { setEditingGradeId(null); setGradeName(""); setGradeMin(""); setGradeMax(""); }} className="px-3 py-2 border border-slate-200 rounded-xl font-bold">
                          Cancel
                        </button>
                      )}
                    </form>
                    <div className="flex flex-wrap gap-2">
                      {(hrSettings.jobGrades || []).length === 0 ? (
                        <span className="text-slate-400">No job grades added yet.</span>
                      ) : (
                        (hrSettings.jobGrades || []).map((g: any) => (
                          <div key={g.id} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 font-semibold">
                            <span>{g.name} ({g.currency} {Number(g.min_salary).toFixed(0)}–{Number(g.max_salary).toFixed(0)})</span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGradeId(g.id);
                                setGradeName(g.name);
                                setGradeMin(String(g.min_salary));
                                setGradeMax(String(g.max_salary));
                              }}
                              className="text-indigo-700 font-bold cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!confirm(`Are you sure you want to delete job grade "${g.name}"?`)) return;
                                try {
                                  await adminApi.delete(`/hr/settings/job-grades/${g.id}`);
                                  notify("success", "Job grade deleted.");
                                  await loadTab();
                                } catch (err: any) {
                                  notify("error", err?.message || "Failed to delete job grade.");
                                }
                              }}
                              className="text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="size-3" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      )}

      {/* 4-Step Add / Edit Employee Wizard */}
      <StepWizardModal
        open={empModalOpen}
        title={editingEmpId ? "Edit Employee Profile" : "Add Employee Profile"}
        description="Complete personal, employment, statutory & payout details."
        steps={[
          { id: "personal", label: "Personal" },
          { id: "employment", label: "Employment" },
          { id: "statutory", label: "Statutory & Payout" },
          { id: "review", label: "Review" },
        ]}
        currentStep={empStep}
        onStepChange={setEmpStep}
        onClose={() => {
          setEmpModalOpen(false);
          setEmpStep(0);
        }}
        canContinue={
          empStep === 0
            ? Boolean((empFirstName.trim() || empName.trim()) && empEmail.trim())
            : empStep === 1
            ? Boolean(empTitle.trim())
            : true
        }
        onSubmit={handleSaveEmployee}
        submitLabel={editingEmpId ? "Save Changes" : "Create Employee"}
      >
        {empStep === 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><FormLabel label="First Name" required /><input value={empFirstName} onChange={(e) => setEmpFirstName(e.target.value)} placeholder="e.g. Ama" className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            <div><FormLabel label="Last Name" /><input value={empLastName} onChange={(e) => setEmpLastName(e.target.value)} placeholder="e.g. Mensah" className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            <div><FormLabel label="Work Email" required /><input type="email" disabled={Boolean(editingEmpId)} value={empEmail} onChange={(e) => setEmpEmail(e.target.value)} placeholder="name@dellicstravels.com" className="w-full px-3 py-2 border border-slate-200 rounded-xl disabled:bg-slate-50" /></div>
            <div><FormLabel label="Phone" /><input value={empPhone} onChange={(e) => setEmpPhone(e.target.value)} placeholder="+233..." className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            <div><FormLabel label="Date of Birth" /><input type="date" value={empDob} onChange={(e) => setEmpDob(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            <div>
              <FormLabel label="Gender" />
              <select value={empGender} onChange={(e) => setEmpGender(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                <option value="">Select...</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <FormLabel label="Marital Status" />
              <select value={empMarital} onChange={(e) => setEmpMarital(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                <option value="">Select...</option>
                <option value="Single">Single</option>
                <option value="Married">Married</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
        )}

        {empStep === 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FormLabel label="Department" />
              <select value={empDeptId} onChange={(e) => setEmpDeptId(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                <option value="">Department...</option>
                {(hrSettings?.departments || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <FormLabel label="Job Title" required />
              <input value={empTitle} onChange={(e) => setEmpTitle(e.target.value)} list="hr-job-titles-list" placeholder="e.g. Travel Consultant" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              <datalist id="hr-job-titles-list">
                {(hrSettings?.jobTitles || [])
                  .filter((jt: any) => !empDeptId || !jt.department_id || jt.department_id === empDeptId)
                  .map((jt: any) => <option key={jt.id} value={jt.title} />)}
              </datalist>
            </div>
            <div>
              <FormLabel label="Job Grade (Optional)" />
              <select
                value={empGradeId}
                onChange={(e) => {
                  const gid = e.target.value;
                  setEmpGradeId(gid);
                  const g = (hrSettings?.jobGrades || []).find((x: any) => x.id === gid);
                  if (g && Number(g.min_salary) > 0 && !empSalary) {
                    setEmpSalary(String(g.min_salary));
                  }
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                <option value="">None</option>
                {(hrSettings?.jobGrades || []).map((g: any) => (
                  <option key={g.id} value={g.id}>{g.name} ({g.currency} {Number(g.min_salary)}–{Number(g.max_salary)})</option>
                ))}
              </select>
            </div>
            <div>
              <FormLabel label="Line Manager" />
              <select value={empManagerId} onChange={(e) => setEmpManagerId(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                <option value="">None</option>
                {employees.filter((x) => x.id !== editingEmpId).map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
              </select>
            </div>
            <div><FormLabel label="Start Date" /><input type="date" value={empStart} onChange={(e) => setEmpStart(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            <div>
              <FormLabel label="Contract Type" />
              <select value={empType} onChange={(e) => setEmpType(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                <option value="FULL_TIME">Full-time</option>
                <option value="PART_TIME">Part-time</option>
                <option value="CONTRACT">Contract</option>
                <option value="INTERN">Intern</option>
              </select>
            </div>
            {!editingEmpId && (
              <div className="sm:col-span-2">
                <FormLabel label="Monthly Basic Salary (GHS)" />
                <input type="number" step="0.01" value={empSalary} onChange={(e) => setEmpSalary(e.target.value)} placeholder="0.00" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
            )}
          </div>
        )}

        {empStep === 2 && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><FormLabel label="SSNIT Number" /><input value={empSsnitNo} onChange={(e) => setEmpSsnitNo(e.target.value)} placeholder="e.g. C0123456789" className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div><FormLabel label="TIN / Ghana Card Number" /><input value={empTinNo} onChange={(e) => setEmpTinNo(e.target.value)} placeholder="GHA-000000000-0" className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div><FormLabel label="Emergency Contact Name" /><input value={empEmergName} onChange={(e) => setEmpEmergName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div><FormLabel label="Emergency Contact Phone" /><input value={empEmergPhone} onChange={(e) => setEmpEmergPhone(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            </div>
            {!editingEmpId && (
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <FormLabel label="Payment Method" />
                <select value={empPayMethod} onChange={(e) => setEmpPayMethod(e.target.value as any)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="MOMO">Mobile Money (MoMo)</option>
                </select>
                {empPayMethod === "BANK_TRANSFER" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input value={empBankName} onChange={(e) => setEmpBankName(e.target.value)} placeholder="Bank Name" className="px-3 py-2 border border-slate-200 rounded-xl bg-white" />
                    <input value={empBankBranch} onChange={(e) => setEmpBankBranch(e.target.value)} placeholder="Branch" className="px-3 py-2 border border-slate-200 rounded-xl bg-white" />
                    <input value={empAcctName} onChange={(e) => setEmpAcctName(e.target.value)} placeholder="Account Name" className="px-3 py-2 border border-slate-200 rounded-xl bg-white" />
                    <input value={empAcctNo} onChange={(e) => setEmpAcctNo(e.target.value)} placeholder="Account Number" className="px-3 py-2 border border-slate-200 rounded-xl bg-white" />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input value={empMomoNet} onChange={(e) => setEmpMomoNet(e.target.value)} placeholder="MoMo Network" className="px-3 py-2 border border-slate-200 rounded-xl bg-white" />
                    <input value={empMomoNo} onChange={(e) => setEmpMomoNo(e.target.value)} placeholder="MoMo Number" className="px-3 py-2 border border-slate-200 rounded-xl bg-white" />
                  </div>
                )}
              </div>
            )}
            <PrivateAttachmentsField entityType="HR_DOCUMENT" value={empDocs} onChange={setEmpDocs} label="Employee Documents (Contract, ID, Certificates)" />
          </div>
        )}

        {empStep === 3 && (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="font-bold text-slate-900">Review Employee Details</div>
            <div>Name: <strong>{`${empFirstName} ${empLastName}`.trim() || empName}</strong> · Email: <strong>{empEmail}</strong></div>
            <div>Job Title: <strong>{empTitle}</strong> · Contract: <strong>{empType}</strong></div>
            <div>SSNIT: <strong>{empSsnitNo || "—"}</strong> · TIN / Ghana Card: <strong>{empTinNo || "—"}</strong></div>
            {!editingEmpId && empSalary && <div>Monthly Basic Salary: <strong>GHS {Number(empSalary).toFixed(2)}</strong></div>}
          </div>
        )}
      </StepWizardModal>

      {/* Offboard Modal */}
      {offboardTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleOffboard} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 text-xs">
            <h3 className="font-bold text-sm">Offboard {offboardTarget.full_name}</h3>
            <p className="text-slate-500">Status will be set to LEFT while preserving leave, checklist, and policy history.</p>
            <input type="date" value={leavingDate} onChange={(e) => setLeavingDate(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            <textarea rows={2} value={leavingReason} onChange={(e) => setLeavingReason(e.target.value)} placeholder="Leaving reason *" required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOffboardTarget(null)} className="px-4 py-2 border border-slate-200 rounded-xl font-bold">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-amber-600 text-white rounded-xl font-bold">Confirm Offboard</button>
            </div>
          </form>
        </div>
      )}

      {/* Add Applicant Modal */}
      {applicantModalJob && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await adminApi.post(`/hr/hiring/jobs/${applicantModalJob.id}/applicants`, {
                fullName: appFullName,
                email: appEmail,
                phone: appPhone,
                cvAttachment: appCvs[0] || null,
              });
              notify("success", "Applicant added.");
              setApplicantModalJob(null);
              setAppFullName("");
              setAppEmail("");
              setAppPhone("");
              setAppCvs([]);
              loadTab();
            }}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 text-xs"
          >
            <h3 className="font-bold text-sm">Add Applicant: {applicantModalJob.title}</h3>
            <input value={appFullName} onChange={(e) => setAppFullName(e.target.value)} placeholder="Full Name *" required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            <input type="email" value={appEmail} onChange={(e) => setAppEmail(e.target.value)} placeholder="Email *" required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            <input value={appPhone} onChange={(e) => setAppPhone(e.target.value)} placeholder="Phone" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            <PrivateAttachmentsField entityType="HR_CV" value={appCvs} onChange={setAppCvs} label="Applicant CV (Private Bucket)" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setApplicantModalJob(null)} className="px-4 py-2 border border-slate-200 rounded-xl font-bold">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-[#0A0060] text-white rounded-xl font-bold">Save Applicant</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
