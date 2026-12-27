"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  DollarSign,
  TrendingUp,
  BarChart3,
  Download,
  Send,
  CheckCircle2,
  Lock,
  Unlock,
  Trash2,
  Plus,
  Edit2,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import { ADMIN_CONFIG, sanitizeApiUrl } from "@/lib/config";
import { getAdminSession } from "@/lib/auth";
import { useRole } from "@/lib/roles";

function authHeader(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token = getAdminSession()?.token || localStorage.getItem("dellics_admin_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function downloadPdf(path: string, filename: string) {
  const apiBase = sanitizeApiUrl(ADMIN_CONFIG.apiUrl);
  const res = await fetch(`${apiBase}${path}`, { headers: authHeader() });
  if (!res.ok) throw new Error("Failed to download PDF.");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function HrMyPayslipsAndReviews({ notify }: { notify: (t: "success" | "error", m: string) => void }) {
  const [payslips, setPayslips] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [selfTexts, setSelfTexts] = useState<Record<string, string>>({});
  const [selfRatings, setSelfRatings] = useState<Record<string, number>>({});

  const load = useCallback(async () => {
    try {
      const [pRes, rRes] = await Promise.all([
        adminApi.get<{ data: any[] }>("/hr/me/payslips"),
        adminApi.get<{ data: any[] }>("/hr/me/reviews"),
      ]);
      setPayslips(Array.isArray(pRes?.data) ? pRes.data : []);
      setReviews(Array.isArray(rRes?.data) ? rRes.data : []);
    } catch {
      // Ignore if employee profile not linked yet
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs pt-2">
      <div className="p-5 rounded-2xl border border-slate-200 space-y-3">
        <h3 className="font-bold text-sm text-slate-900">My Payslips</h3>
        {payslips.length === 0 ? (
          <p className="text-slate-400">No payslips issued yet.</p>
        ) : (
          <div className="space-y-2">
            {payslips.map((p) => (
              <div key={p.id} className="p-3 rounded-xl bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="font-bold text-slate-900">{p.run?.period_month}</div>
                  <div className="text-[11px] text-slate-500">
                    Net Pay: <strong>{p.run?.currency} {Number(p.net_pay).toFixed(2)}</strong> · {p.run?.status}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadPdf(`/hr/me/payslips/${p.id}/pdf`, `Payslip-${p.run?.period_month}.pdf`);
                    } catch (err: any) {
                      notify("error", err?.message || "Failed to download payslip.");
                    }
                  }}
                  className="px-3 py-1.5 bg-[#0A0060] text-white font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="size-3" /> PDF
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="p-5 rounded-2xl border border-slate-200 space-y-3">
        <h3 className="font-bold text-sm text-slate-900">My Performance Reviews</h3>
        {reviews.length === 0 ? (
          <p className="text-slate-400">No performance reviews assigned yet.</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((rv) => (
              <div key={rv.id} className="p-3 rounded-xl bg-slate-50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">{rv.cycle?.title}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700">{rv.status}</span>
                </div>
                {rv.manager_rating && (
                  <div className="text-[11px] text-emerald-700 font-semibold">
                    Manager Rating: {rv.manager_rating}/5 {rv.manager_comments ? `· ${rv.manager_comments}` : ""}
                  </div>
                )}
                <textarea
                  rows={2}
                  placeholder="Self-review reflection..."
                  value={selfTexts[rv.id] ?? rv.self_review_text ?? ""}
                  onChange={(e) => setSelfTexts({ ...selfTexts, [rv.id]: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                />
                <div className="flex items-center gap-2">
                  <select
                    value={selfRatings[rv.id] ?? rv.self_rating ?? 5}
                    onChange={(e) => setSelfRatings({ ...selfRatings, [rv.id]: Number(e.target.value) })}
                    className="px-2 py-1 border border-slate-200 rounded-lg bg-white"
                  >
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await adminApi.post(`/hr/me/reviews/${rv.id}/self`, {
                          selfReviewText: selfTexts[rv.id] ?? rv.self_review_text ?? "",
                          selfRating: selfRatings[rv.id] ?? rv.self_rating ?? 5,
                        });
                        notify("success", "Self-review submitted.");
                        load();
                      } catch (err: any) {
                        notify("error", err?.message || "Failed to submit self-review.");
                      }
                    }}
                    className="px-3 py-1 bg-[#0A0060] text-white font-bold rounded-lg cursor-pointer"
                  >
                    Submit Self-Review
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function HrPayrollTab({ notify }: { notify: (t: "success" | "error", m: string) => void }) {
  const { checkPermission } = useRole();
  const canManage = checkPermission("hr.payroll.manage");
  const canViewSalaries = checkPermission("hr.payroll.view_salaries");

  const [settings, setSettings] = useState<any>(null);
  const [ssnitEmp, setSsnitEmp] = useState("0");
  const [ssnitEr, setSsnitEr] = useState("0");
  const [payeJson, setPayeJson] = useState("[]");

  const [comps, setComps] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [periodMonth, setPeriodMonth] = useState(new Date().toISOString().slice(0, 7));

  const [editingComp, setEditingComp] = useState<any>(null);
  const [compSalary, setCompSalary] = useState("0");
  const [compBank, setCompBank] = useState("");
  const [compAcct, setCompAcct] = useState("");
  const [compMomo, setCompMomo] = useState("");

  const load = useCallback(async () => {
    try {
      const [sRes, cRes, rRes] = await Promise.all([
        adminApi.get<{ data: any }>("/hr/payroll/settings"),
        adminApi.get<{ data: any[] }>("/hr/payroll/compensations"),
        adminApi.get<{ data: any[] }>("/hr/payroll/runs"),
      ]);
      const s = sRes?.data;
      setSettings(s);
      if (s) {
        setSsnitEmp(String(s.ssnit_employee_pct ?? 0));
        setSsnitEr(String(s.ssnit_employer_pct ?? 0));
        setPayeJson(JSON.stringify(s.paye_brackets || [], null, 2));
      }
      setComps(Array.isArray(cRes?.data) ? cRes.data : []);
      setRuns(Array.isArray(rRes?.data) ? rRes.data : []);
    } catch (err: any) {
      notify("error", err?.message || "Failed to load payroll data.");
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6 text-xs">
      {/* 1. Configurable SSNIT & PAYE Rates */}
      <div className="p-5 rounded-2xl border border-slate-200 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
            <DollarSign className="size-4 text-[#0A0060]" /> Tax &amp; SSNIT Configuration (No Hardcoded Rates)
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="font-bold text-slate-600 block mb-1">SSNIT Employee %</label>
            <input disabled={!canManage} type="number" step="0.01" value={ssnitEmp} onChange={(e) => setSsnitEmp(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">SSNIT Employer %</label>
            <input disabled={!canManage} type="number" step="0.01" value={ssnitEr} onChange={(e) => setSsnitEr(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">PAYE Brackets JSON (upTo, ratePct)</label>
            <textarea disabled={!canManage} rows={2} value={payeJson} onChange={(e) => setPayeJson(e.target.value)} className="w-full px-3 py-1.5 border border-slate-200 rounded-xl font-mono text-[11px]" />
          </div>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={async () => {
              try {
                const parsed = JSON.parse(payeJson || "[]");
                await adminApi.patch("/hr/payroll/settings", {
                  ssnitEmployeePct: Number(ssnitEmp) || 0,
                  ssnitEmployerPct: Number(ssnitEr) || 0,
                  payeBrackets: parsed,
                });
                notify("success", "Payroll tax & SSNIT rates saved.");
                load();
              } catch (err: any) {
                notify("error", err?.message || "Invalid PAYE JSON or failed to save.");
              }
            }}
            className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer"
          >
            Save Tax &amp; SSNIT Settings
          </button>
        )}
      </div>

      {/* 2. Employee Compensation */}
      <div className="p-5 rounded-2xl border border-slate-200 space-y-3">
        <h3 className="font-bold text-sm text-slate-900">Employee Compensation &amp; Payout Details</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[650px]">
            <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-100">
              <tr>
                <th className="py-2">Employee</th>
                <th className="py-2">Basic Salary</th>
                <th className="py-2">Bank Account</th>
                <th className="py-2">MoMo Number</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {comps.length === 0 ? (
                <tr><td colSpan={5} className="py-6 text-center text-slate-400">No active employees yet.</td></tr>
              ) : comps.map((c) => (
                <tr key={c.employeeId}>
                  <td className="py-2.5 font-bold text-slate-900">{c.fullName}</td>
                  <td className="py-2.5">{canViewSalaries ? `${c.currency} ${Number(c.basicSalary).toFixed(2)}` : "Restricted"}</td>
                  <td className="py-2.5 font-mono">{c.accountNumber || "-"}</td>
                  <td className="py-2.5 font-mono">{c.momoNumber || "-"}</td>
                  <td className="py-2.5 text-right">
                    {canManage && canViewSalaries && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingComp(c);
                          setCompSalary(String(c.basicSalary || 0));
                          setCompBank(c.bankName || "");
                          setCompAcct(c.accountNumber || "");
                          setCompMomo(c.momoNumber || "");
                        }}
                        className="px-2.5 py-1 bg-slate-100 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="size-3" /> Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Monthly Payroll Runs */}
      <div className="p-5 rounded-2xl border border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-bold text-sm text-slate-900">Monthly Payroll Runs (Draft → Approved → Paid)</h3>
          {canManage && (
            <div className="flex items-center gap-2">
              <input type="month" value={periodMonth} onChange={(e) => setPeriodMonth(e.target.value)} className="px-3 py-1.5 border border-slate-200 rounded-xl" />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await adminApi.post("/hr/payroll/runs", { periodMonth });
                    notify("success", `Draft payroll generated for ${periodMonth}.`);
                    load();
                  } catch (err: any) {
                    notify("error", err?.message || "Failed to generate payroll run.");
                  }
                }}
                className="px-3.5 py-2 bg-[#0A0060] text-white font-bold rounded-xl inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="size-3.5" /> Generate Run
              </button>
            </div>
          )}
        </div>

        {runs.length === 0 ? (
          <p className="text-slate-400">No payroll runs generated yet.</p>
        ) : (
          <div className="space-y-4">
            {runs.map((run) => (
              <div key={run.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-extrabold text-sm text-[#0A0060]">{run.period_month}</span>
                    <span className={`ml-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      run.status === "PAID" ? "bg-emerald-100 text-emerald-800" : run.status === "APPROVED" ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800"
                    }`}>
                      {run.status}
                    </span>
                    <div className="text-[11px] text-slate-600 mt-1">
                      Net: <strong>{run.currency} {Number(run.total_net).toFixed(2)}</strong> · PAYE: {Number(run.total_paye).toFixed(2)} · SSNIT (Emp+Er): {(Number(run.total_ssnit_employee) + Number(run.total_ssnit_employer)).toFixed(2)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canManage && run.status === "DRAFT" && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await adminApi.post(`/hr/payroll/runs/${run.id}/approve`, {});
                              notify("success", "Payroll run approved and locked.");
                              load();
                            } catch (err: any) {
                              notify("error", err?.message || "Approval failed.");
                            }
                          }}
                          className="px-3 py-1.5 bg-blue-600 text-white font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Lock className="size-3" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!confirm(`Delete DRAFT payroll ${run.period_month}?`)) return;
                            try {
                              await adminApi.delete(`/hr/payroll/runs/${run.id}`);
                              notify("success", "Draft deleted.");
                              load();
                            } catch (err: any) {
                              notify("error", err?.message || "Cannot delete draft.");
                            }
                          }}
                          className="px-2.5 py-1.5 bg-rose-50 text-rose-600 font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="size-3" /> Delete
                        </button>
                      </>
                    )}
                    {canManage && run.status === "APPROVED" && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            const reason = prompt("Reason for moving approved run back to Draft:");
                            if (!reason) return;
                            try {
                              await adminApi.post(`/hr/payroll/runs/${run.id}/reopen`, { reason });
                              notify("success", "Moved back to Draft.");
                              load();
                            } catch (err: any) {
                              notify("error", err?.message || "Reopen failed.");
                            }
                          }}
                          className="px-3 py-1.5 bg-amber-100 text-amber-900 font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Unlock className="size-3" /> Reopen Draft
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await adminApi.post(`/hr/payroll/runs/${run.id}/mark-paid`, {});
                              notify("success", "Marked Paid & posted Net Salaries, PAYE, and SSNIT to Finance ledger.");
                              load();
                            } catch (err: any) {
                              notify("error", err?.message || "Mark paid failed.");
                            }
                          }}
                          className="px-3 py-1.5 bg-emerald-600 text-white font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="size-3" /> Mark Paid &amp; Post to Finance
                        </button>
                      </>
                    )}
                    {canManage && run.status !== "DRAFT" && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await adminApi.post<{ sentCount: number }>(`/hr/payroll/runs/${run.id}/send-payslips`, {});
                            notify("success", `Emailed ${res?.sentCount ?? 0} payslip(s).`);
                            load();
                          } catch (err: any) {
                            notify("error", err?.message || "Failed to send payslips.");
                          }
                        }}
                        className="px-3 py-1.5 bg-[#EA580C] text-white font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="size-3" /> Email Payslips
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto bg-white rounded-xl border border-slate-200">
                  <table className="w-full text-left min-w-[650px]">
                    <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-100">
                      <tr>
                        <th className="px-3 py-2">Employee</th>
                        <th className="px-3 py-2">Gross</th>
                        <th className="px-3 py-2">SSNIT (Emp)</th>
                        <th className="px-3 py-2">PAYE</th>
                        <th className="px-3 py-2">Net Pay</th>
                        <th className="px-3 py-2 text-right">Payslip</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(run.items || []).map((it: any) => (
                        <tr key={it.id}>
                          <td className="px-3 py-2 font-semibold">{it.employee_name}</td>
                          <td className="px-3 py-2">{canViewSalaries ? Number(it.gross_pay).toFixed(2) : "—"}</td>
                          <td className="px-3 py-2">{canViewSalaries ? Number(it.ssnit_employee).toFixed(2) : "—"}</td>
                          <td className="px-3 py-2">{canViewSalaries ? Number(it.paye_tax).toFixed(2) : "—"}</td>
                          <td className="px-3 py-2 font-bold">{canViewSalaries ? Number(it.net_pay).toFixed(2) : "—"}</td>
                          <td className="px-3 py-2 text-right">
                            {canViewSalaries && (
                              <button
                                type="button"
                                onClick={() => downloadPdf(`/hr/payroll/items/${it.id}/payslip`, `Payslip-${run.period_month}-${it.employee_name}.pdf`)}
                                className="px-2 py-1 bg-slate-100 rounded-md font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="size-3" /> PDF
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Compensation Modal */}
      {editingComp && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await adminApi.patch(`/hr/payroll/compensations/${editingComp.employeeId}`, {
                  basicSalary: Number(compSalary) || 0,
                  bankName: compBank,
                  accountNumber: compAcct,
                  momoNumber: compMomo,
                });
                notify("success", "Compensation updated.");
                setEditingComp(null);
                load();
              } catch (err: any) {
                notify("error", err?.message || "Failed to update compensation.");
              }
            }}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3"
          >
            <h3 className="font-bold text-sm">Edit Compensation: {editingComp.fullName}</h3>
            <input type="number" step="0.01" value={compSalary} onChange={(e) => setCompSalary(e.target.value)} placeholder="Basic Salary" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            <input value={compBank} onChange={(e) => setCompBank(e.target.value)} placeholder="Bank Name" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            <input value={compAcct} onChange={(e) => setCompAcct(e.target.value)} placeholder="Bank Account Number" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            <input value={compMomo} onChange={(e) => setCompMomo(e.target.value)} placeholder="MoMo Number" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingComp(null)} className="px-4 py-2 border border-slate-200 rounded-xl font-bold">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-[#0A0060] text-white rounded-xl font-bold">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function HrPerformanceTab({ employees, notify }: { employees: any[]; notify: (t: "success" | "error", m: string) => void }) {
  const { checkPermission } = useRole();
  const canManage = checkPermission("hr.performance.manage");
  const [cycles, setCycles] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [goalCycleId, setGoalCycleId] = useState("");
  const [goalEmpId, setGoalEmpId] = useState("");
  const [goalText, setGoalText] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await adminApi.get<{ data: any[] }>("/hr/performance/cycles");
      const list = Array.isArray(res?.data) ? res.data : [];
      setCycles(list);
      if (!goalCycleId && list[0]?.id) setGoalCycleId(list[0].id);
    } catch (err: any) {
      notify("error", err?.message || "Failed to load performance cycles.");
    }
  }, [goalCycleId, notify]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6 text-xs">
      {canManage && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await adminApi.post("/hr/performance/cycles", { title, startDate, endDate });
                notify("success", "Review cycle created.");
                setTitle("");
                setStartDate("");
                setEndDate("");
                load();
              } catch (err: any) {
                notify("error", err?.message || "Failed to create review cycle.");
              }
            }}
            className="p-4 rounded-2xl border border-slate-200 space-y-2.5"
          >
            <h3 className="font-bold text-sm flex items-center gap-1.5"><TrendingUp className="size-4 text-[#0A0060]" /> New Review Cycle</h3>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Cycle Title (e.g. Q1 2027)" required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            <div className="grid grid-cols-2 gap-2">
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required className="px-3 py-2 border border-slate-200 rounded-xl" />
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required className="px-3 py-2 border border-slate-200 rounded-xl" />
            </div>
            <button type="submit" className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer">Create Cycle</button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!goalCycleId || !goalEmpId) return;
              try {
                await adminApi.post(`/hr/performance/cycles/${goalCycleId}/reviews`, {
                  employeeId: goalEmpId,
                  goals: goalText.split("\n").map((g) => ({ title: g.trim() })).filter((g) => g.title),
                });
                notify("success", "Goals assigned.");
                setGoalText("");
                load();
              } catch (err: any) {
                notify("error", err?.message || "Failed to assign goals.");
              }
            }}
            className="p-4 rounded-2xl border border-slate-200 space-y-2.5"
          >
            <h3 className="font-bold text-sm">Assign Employee Goals</h3>
            <div className="grid grid-cols-2 gap-2">
              <select value={goalCycleId} onChange={(e) => setGoalCycleId(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-xl bg-white">
                {cycles.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
              <select value={goalEmpId} onChange={(e) => setGoalEmpId(e.target.value)} required className="px-3 py-2 border border-slate-200 rounded-xl bg-white">
                <option value="">Employee...</option>
                {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            </div>
            <textarea rows={2} value={goalText} onChange={(e) => setGoalText(e.target.value)} placeholder="One goal per line..." className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            <button type="submit" className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer">Assign Goals</button>
          </form>
        </div>
      )}

      {cycles.length === 0 ? (
        <p className="text-slate-400 py-6 text-center">No review cycles yet.</p>
      ) : (
        cycles.map((c) => (
          <div key={c.id} className="p-5 rounded-2xl border border-slate-200 space-y-3">
            <div className="font-bold text-sm text-slate-900">{c.title} ({c.start_date?.slice(0, 10)} → {c.end_date?.slice(0, 10)})</div>
            {(c.reviews || []).map((rv: any) => (
              <div key={rv.id} className="p-3 rounded-xl bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="font-bold">{rv.employee?.full_name}</span> · <span className="text-slate-500">{rv.status}</span>
                  {rv.self_rating && <span className="ml-2 text-blue-700">Self: {rv.self_rating}/5</span>}
                  {rv.manager_rating && <span className="ml-2 text-emerald-700">Manager: {rv.manager_rating}/5</span>}
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={async () => {
                      const rating = Number(prompt("Manager rating (1-5):", String(rv.manager_rating || 4)));
                      if (!rating) return;
                      const comments = prompt("Manager comments:", rv.manager_comments || "") || "";
                      await adminApi.patch(`/hr/performance/reviews/${rv.id}/manager`, {
                        managerRating: rating,
                        managerComments: comments,
                      });
                      notify("success", "Manager review saved.");
                      load();
                    }}
                    className="px-3 py-1 bg-[#0A0060] text-white font-bold rounded-lg cursor-pointer self-start"
                  >
                    Rate &amp; Comment
                  </button>
                )}
              </div>
            ))}
          </div>
        ))
      )}
    </div>
  );
}

export function HrInsightsTab() {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    adminApi.get<{ data: any }>("/hr/insights").then((res) => setData(res?.data || null)).catch(() => {});
  }, []);

  if (!data) return <div className="py-8 text-center text-xs text-slate-400">Loading insights...</div>;

  return (
    <div className="space-y-6 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-slate-200">
          <div className="text-[11px] font-bold text-slate-500">Active Headcount</div>
          <div className="text-2xl font-extrabold text-[#0A0060] mt-1">{data.activeHeadcount}</div>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200">
          <div className="text-[11px] font-bold text-slate-500">Leavers (LEFT)</div>
          <div className="text-2xl font-extrabold text-slate-700 mt-1">{data.leaversCount}</div>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200">
          <div className="text-[11px] font-bold text-slate-500">Open Roles</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{data.openRoles}</div>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200">
          <div className="text-[11px] font-bold text-slate-500">Total Applicants</div>
          <div className="text-2xl font-extrabold text-[#EA580C] mt-1">{data.totalApplicants}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-slate-200 space-y-2">
          <h4 className="font-bold text-sm flex items-center gap-1.5"><BarChart3 className="size-4 text-[#0A0060]" /> Headcount by Department</h4>
          {data.headcountByDepartment.length === 0 ? (
            <p className="text-slate-400">No data yet</p>
          ) : data.headcountByDepartment.map((d: any) => (
            <div key={d.department} className="flex justify-between py-1 border-b border-slate-100">
              <span>{d.department}</span><strong>{d.count}</strong>
            </div>
          ))}
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 space-y-2">
          <h4 className="font-bold text-sm">Approved Leave Taken</h4>
          {data.leaveTakenByType.length === 0 ? (
            <p className="text-slate-400">No data yet</p>
          ) : data.leaveTakenByType.map((l: any) => (
            <div key={l.type} className="flex justify-between py-1 border-b border-slate-100">
              <span>{l.type}</span><strong>{l.days}d</strong>
            </div>
          ))}
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 space-y-2">
          <h4 className="font-bold text-sm">Monthly Payroll Employer Cost</h4>
          {data.payrollByMonth.length === 0 ? (
            <p className="text-slate-400">No data yet</p>
          ) : data.payrollByMonth.map((p: any) => (
            <div key={p.month} className="flex justify-between py-1 border-b border-slate-100">
              <span>{p.month} ({p.status})</span><strong>{p.currency} {Number(p.employerCost).toFixed(2)}</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
