"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
  Calculator,
  AlertTriangle,
  History,
  X,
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

interface PayeBracketRow {
  upTo: number | null;
  ratePct: number;
}

function previewPayeCalc(params: {
  grossSalary: number;
  ssnitEmpPct: number;
  tier3EmpPct: number;
  tier3ReliefLimitPct: number;
  brackets: PayeBracketRow[];
}) {
  const basic = Math.max(0, params.grossSalary || 0);
  const ssnitEmp = Math.round(basic * (params.ssnitEmpPct || 0)) / 100;
  const tier3Emp = Math.round(basic * (params.tier3EmpPct || 0)) / 100;
  const reliefLimit = params.tier3ReliefLimitPct > 0 ? Math.round(basic * params.tier3ReliefLimitPct) / 100 : 0;
  const tier3Relief = params.tier3ReliefLimitPct > 0 ? Math.min(tier3Emp, reliefLimit) : 0;
  const taxable = Math.max(0, basic - ssnitEmp - tier3Relief);

  let remaining = Math.round(taxable * 100);
  let prevCapCents = 0;
  let taxCents = 0;
  const breakdown: Array<{ from: number; to: number | null; ratePct: number; taxableInBand: number; tax: number }> = [];
  for (const b of params.brackets || []) {
    const rate = Number(b.ratePct || 0);
    if (b.upTo === null || b.upTo === undefined) {
      const bandTax = remaining > 0 ? Math.round((remaining * rate) / 100) : 0;
      taxCents += bandTax;
      breakdown.push({
        from: prevCapCents / 100,
        to: null,
        ratePct: rate,
        taxableInBand: remaining / 100,
        tax: bandTax / 100,
      });
      remaining = 0;
      break;
    }
    const capCents = Math.round(Number(b.upTo) * 100);
    const bandWidth = Math.max(0, capCents - prevCapCents);
    const inBand = remaining > 0 ? Math.min(remaining, bandWidth) : 0;
    const bandTax = Math.round((inBand * rate) / 100);
    taxCents += bandTax;
    breakdown.push({
      from: prevCapCents / 100,
      to: capCents / 100,
      ratePct: rate,
      taxableInBand: inBand / 100,
      tax: bandTax / 100,
    });
    remaining = Math.max(0, remaining - inBand);
    prevCapCents = capCents;
  }

  return {
    ssnitEmp,
    tier3Emp,
    taxable,
    paye: Math.max(0, taxCents / 100),
    breakdown,
  };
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
      <div className="p-5 rounded-2xl border border-slate-200 space-y-3 bg-white">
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

      <div className="p-5 rounded-2xl border border-slate-200 space-y-3 bg-white">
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
                {Array.isArray(rv.goals) && rv.goals.length > 0 && (
                  <ul className="list-disc list-inside text-[11px] text-slate-600 space-y-0.5">
                    {rv.goals.map((g: any, idx: number) => (
                      <li key={idx}>{g.title}</li>
                    ))}
                  </ul>
                )}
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

  const [rateVersions, setRateVersions] = useState<any[]>([]);
  const [ssnitEmp, setSsnitEmp] = useState("0");
  const [ssnitEr, setSsnitEr] = useState("0");
  const [ssnitTier1, setSsnitTier1] = useState("0");
  const [ssnitTier2, setSsnitTier2] = useState("0");
  const [ssnitTier3Emp, setSsnitTier3Emp] = useState("0");
  const [ssnitTier3Er, setSsnitTier3Er] = useState("0");
  const [ssnitTier3Limit, setSsnitTier3Limit] = useState("0");
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 7));
  const [sourceNote, setSourceNote] = useState("");
  const [brackets, setBrackets] = useState<PayeBracketRow[]>([]);
  const [newBandUpTo, setNewBandUpTo] = useState("");
  const [newBandRate, setNewBandRate] = useState("");
  const [newBandRemaining, setNewBandRemaining] = useState(false);
  const [editingBandIdx, setEditingBandIdx] = useState<number | null>(null);
  const [sampleSalary, setSampleSalary] = useState("5000");

  const [comps, setComps] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [periodMonth, setPeriodMonth] = useState(new Date().toISOString().slice(0, 7));

  // Edit compensation modal
  const [editingComp, setEditingComp] = useState<any>(null);
  const [compSalary, setCompSalary] = useState("0");
  const [compMethod, setCompMethod] = useState<"BANK_TRANSFER" | "MOMO">("BANK_TRANSFER");
  const [compBank, setCompBank] = useState("");
  const [compBranch, setCompBranch] = useState("");
  const [compAcctName, setCompAcctName] = useState("");
  const [compAcct, setCompAcct] = useState("");
  const [compMomoNet, setCompMomoNet] = useState("MTN MoMo");
  const [compMomo, setCompMomo] = useState("");
  const [compSsnitNo, setCompSsnitNo] = useState("");
  const [compTinNo, setCompTinNo] = useState("");
  const [compError, setCompError] = useState("");
  const [compSaving, setCompSaving] = useState(false);

  // View calculation modal
  const [calcItem, setCalcItem] = useState<{ run: any; item: any } | null>(null);

  // Allowances & Deductions manager modal
  const [compModalEmp, setCompModalEmp] = useState<any>(null);
  const [newCompType, setNewCompType] = useState<"ALLOWANCE" | "DEDUCTION">("ALLOWANCE");
  const [newCompName, setNewCompName] = useState("");
  const [newCompAmount, setNewCompAmount] = useState("");
  const [newCompTaxable, setNewCompTaxable] = useState(true);
  const [editingPayCompId, setEditingPayCompId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sRes, cRes, rRes] = await Promise.all([
        adminApi.get<{ data: any; rateVersions?: any[] }>("/hr/payroll/settings"),
        adminApi.get<{ data: any[] }>("/hr/payroll/compensations"),
        adminApi.get<{ data: any[] }>("/hr/payroll/runs"),
      ]);
      const s = sRes?.data;
      setRateVersions(Array.isArray(sRes?.rateVersions) ? sRes.rateVersions : []);
      if (s) {
        setSsnitEmp(String(s.ssnit_employee_pct ?? 0));
        setSsnitEr(String(s.ssnit_employer_pct ?? 0));
        setSsnitTier1(String(s.ssnit_tier1_pct ?? 0));
        setSsnitTier2(String(s.ssnit_tier2_pct ?? 0));
        setSsnitTier3Emp(String(s.ssnit_tier3_employee_pct ?? 0));
        setSsnitTier3Er(String(s.ssnit_tier3_employer_pct ?? 0));
        setSsnitTier3Limit(String(s.ssnit_tier3_relief_limit_pct ?? 0));
        if (s.effective_from) setEffectiveFrom(s.effective_from);
        setSourceNote(s.source_note || "");
        setBrackets(Array.isArray(s.paye_brackets) ? s.paye_brackets : []);
      }
      const compList = Array.isArray(cRes?.data) ? cRes.data : [];
      setComps(compList);
      setCompModalEmp((prev: any) => (prev ? compList.find((x) => x.employeeId === prev.employeeId) || null : null));
      setRuns(Array.isArray(rRes?.data) ? rRes.data : []);
    } catch (err: any) {
      notify("error", err?.message || "Failed to load payroll data.");
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const settingsEmpty =
    brackets.length === 0 &&
    Number(ssnitEmp) === 0 &&
    Number(ssnitEr) === 0 &&
    Number(ssnitTier3Emp) === 0;

  const hasAboveBand =
    brackets.length > 0 &&
    (brackets[brackets.length - 1].upTo === null || brackets[brackets.length - 1].upTo === undefined);

  const employerSsnitWarning =
    Number(ssnitEr || 0) === 0 || Number(ssnitTier1 || 0) === 0 || Number(ssnitTier2 || 0) === 0;

  const liveSample = useMemo(
    () =>
      previewPayeCalc({
        grossSalary: Number(sampleSalary) || 0,
        ssnitEmpPct: Number(ssnitEmp) || 0,
        tier3EmpPct: Number(ssnitTier3Emp) || 0,
        tier3ReliefLimitPct: Number(ssnitTier3Limit) || 0,
        brackets,
      }),
    [sampleSalary, ssnitEmp, ssnitTier3Emp, ssnitTier3Limit, brackets],
  );

  return (
    <div className="space-y-6 text-xs">
      {/* 1. GRA PAYE & SSNIT Configuration */}
      <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
            <DollarSign className="size-4 text-[#0A0060]" /> GRA PAYE &amp; SSNIT Settings (No Hardcoded Rates)
          </h3>
          {settingsEmpty && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 font-semibold text-[11px]">
              <AlertTriangle className="size-3.5" /> Settings empty — configure before generating runs
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="font-bold text-slate-600 block mb-1">Employee SSNIT %</label>
            <input disabled={!canManage} type="number" step="0.01" value={ssnitEmp} onChange={(e) => setSsnitEmp(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Employer SSNIT %</label>
            <input disabled={!canManage} type="number" step="0.01" value={ssnitEr} onChange={(e) => setSsnitEr(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Employer Tier 1 %</label>
            <input disabled={!canManage} type="number" step="0.01" value={ssnitTier1} onChange={(e) => setSsnitTier1(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Employer Tier 2 %</label>
            <input disabled={!canManage} type="number" step="0.01" value={ssnitTier2} onChange={(e) => setSsnitTier2(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Employee Tier 3 % (Optional)</label>
            <input disabled={!canManage} type="number" step="0.01" value={ssnitTier3Emp} onChange={(e) => setSsnitTier3Emp(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Employer Tier 3 % (Optional)</label>
            <input disabled={!canManage} type="number" step="0.01" value={ssnitTier3Er} onChange={(e) => setSsnitTier3Er(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Tier 3 Tax Relief Limit %</label>
            <input disabled={!canManage} type="number" step="0.01" value={ssnitTier3Limit} onChange={(e) => setSsnitTier3Limit(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="font-bold text-slate-600 block mb-1">Effective From Month</label>
            <input disabled={!canManage} type="month" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
        </div>

        <div>
          <label className="font-bold text-slate-600 block mb-1">Source / Note</label>
          <input
            disabled={!canManage}
            value={sourceNote}
            onChange={(e) => setSourceNote(e.target.value)}
            placeholder="e.g. GRA rates confirmed by accountant, Jan 2027"
            className="w-full px-3 py-2 border border-slate-200 rounded-xl"
          />
        </div>

        {employerSsnitWarning && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2 font-semibold">
            <AlertTriangle className="size-4 text-amber-600 shrink-0" />
            <span>
              Employer SSNIT warning: Employer SSNIT %, Tier 1 %, or Tier 2 % is currently 0%. Confirm with Finance/HR before generating payroll.
            </span>
          </div>
        )}

        {/* Tax Bands Table */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-slate-800">GRA Monthly PAYE Tax Bands (Cumulative From → To)</div>
            {!hasAboveBand && brackets.length > 0 && (
              <span className="text-[11px] font-bold text-rose-600">
                Missing final &ldquo;Above&rdquo; band — add a Remaining income band at the end
              </span>
            )}
          </div>
          <div className="overflow-x-auto bg-white rounded-xl border border-slate-200">
            <table className="w-full text-left">
              <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-100">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">From (GHS)</th>
                  <th className="px-3 py-2">To (GHS)</th>
                  <th className="px-3 py-2">Rate %</th>
                  {canManage && <th className="px-3 py-2 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {brackets.length === 0 ? (
                  <tr>
                    <td colSpan={canManage ? 5 : 4} className="px-3 py-4 text-center text-slate-400">
                      No tax bands configured yet. Add bands below ending with an &ldquo;Above&rdquo; band.
                    </td>
                  </tr>
                ) : (
                  brackets.map((b, idx) => {
                    const prevTo = idx === 0 ? 0 : Number(brackets[idx - 1]?.upTo ?? 0);
                    const isAbove = b.upTo === null || b.upTo === undefined;
                    return (
                    <tr key={idx}>
                      <td className="px-3 py-2 text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2 text-slate-600 font-mono">{prevTo.toFixed(2)}</td>
                      <td className="px-3 py-2 font-semibold">
                        {isAbove ? `Above ${prevTo.toFixed(2)} (Remaining income)` : Number(b.upTo).toFixed(2)}
                      </td>
                      <td className="px-3 py-2 font-bold text-[#0A0060]">{Number(b.ratePct).toFixed(2)}%</td>
                      {canManage && (
                        <td className="px-3 py-2 text-right space-x-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBandIdx(idx);
                              setNewBandRemaining(isAbove);
                              setNewBandUpTo(isAbove ? "" : String(b.upTo));
                              setNewBandRate(String(b.ratePct));
                            }}
                            className="px-2 py-1 bg-slate-100 rounded-md font-bold cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!confirm("Are you sure you want to delete this tax band?")) return;
                              setBrackets(brackets.filter((_, i) => i !== idx));
                            }}
                            className="px-2 py-1 bg-rose-50 text-rose-600 rounded-md font-bold cursor-pointer"
                          >
                            Delete
                          </button>
                        </td>
                      )}
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {canManage && (
            <div className="flex flex-wrap items-end gap-2 pt-1">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 pb-2">
                <input
                  type="checkbox"
                  checked={newBandRemaining}
                  onChange={(e) => setNewBandRemaining(e.target.checked)}
                />
                Above / Remaining income (last band)
              </label>
              {!newBandRemaining && (
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block">
                    To (GHS/mo) — From {((editingBandIdx !== null ? editingBandIdx : brackets.length) === 0 ? 0 : Number(brackets[(editingBandIdx !== null ? editingBandIdx : brackets.length) - 1]?.upTo ?? 0)).toFixed(2)}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={newBandUpTo}
                    onChange={(e) => setNewBandUpTo(e.target.value)}
                    placeholder="e.g. 490"
                    className="w-40 px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                  />
                </div>
              )}
              <div>
                <label className="text-[10px] font-bold text-slate-500 block">Rate %</label>
                <input
                  type="number"
                  step="0.01"
                  value={newBandRate}
                  onChange={(e) => setNewBandRate(e.target.value)}
                  placeholder="e.g. 5"
                  className="w-28 px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const rate = Number(newBandRate);
                  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
                    notify("error", "Enter a valid tax rate % (0 to 100).");
                    return;
                  }
                  const upTo = newBandRemaining ? null : Number(newBandUpTo);
                  if (!newBandRemaining && (!Number.isFinite(upTo) || (upTo as number) <= 0)) {
                    notify("error", "Enter a valid cumulative 'To' limit or tick 'Above / Remaining income'.");
                    return;
                  }
                  const row: PayeBracketRow = { upTo, ratePct: rate };
                  if (editingBandIdx !== null) {
                    setBrackets(brackets.map((b, i) => (i === editingBandIdx ? row : b)));
                    setEditingBandIdx(null);
                  } else {
                    setBrackets([...brackets, row]);
                  }
                  setNewBandUpTo("");
                  setNewBandRate("");
                  setNewBandRemaining(false);
                }}
                className="px-3 py-1.5 bg-slate-900 text-white font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="size-3" /> {editingBandIdx !== null ? "Update Band" : "Add Band"}
              </button>
              {editingBandIdx !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingBandIdx(null);
                    setNewBandUpTo("");
                    setNewBandRate("");
                    setNewBandRemaining(false);
                  }}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg font-semibold"
                >
                  Cancel
                </button>
              )}
            </div>
          )}

          {/* Live PAYE Calculator Preview */}
          <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2 text-indigo-950">
            <div className="flex flex-wrap items-center gap-2">
              <Calculator className="size-4 text-indigo-700 shrink-0" />
              <span>On a salary of GHS</span>
              <input
                type="number"
                value={sampleSalary}
                onChange={(e) => setSampleSalary(e.target.value)}
                className="w-24 px-2 py-1 border border-indigo-300 rounded-md bg-white font-bold text-indigo-950"
              />
              <span>
                the PAYE is <strong>GHS {liveSample.paye.toFixed(2)}</strong>
              </span>
              <span className="text-[11px] text-indigo-700">
                (SSNIT: GHS {liveSample.ssnitEmp.toFixed(2)}, Tier 3: GHS {liveSample.tier3Emp.toFixed(2)}, Taxable: GHS {liveSample.taxable.toFixed(2)})
              </span>
            </div>
            {liveSample.breakdown.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[10px]">
                {liveSample.breakdown.map((b, i) => (
                  <span key={i} className="px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-900">
                    {b.to === null ? `Above ${b.from.toFixed(0)}` : `${b.from.toFixed(0)}–${b.to.toFixed(0)}`} @ {b.ratePct}%: {b.taxableInBand.toFixed(2)} → <strong>{b.tax.toFixed(2)}</strong>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={async () => {
              if (brackets.length === 0 || !hasAboveBand) {
                notify("error", 'PAYE tax bands must end with an "Above / Remaining income" band before saving.');
                return;
              }
              try {
                await adminApi.patch("/hr/payroll/settings", {
                  ssnitEmployeePct: Number(ssnitEmp) || 0,
                  ssnitEmployerPct: Number(ssnitEr) || 0,
                  ssnitTier1Pct: Number(ssnitTier1) || 0,
                  ssnitTier2Pct: Number(ssnitTier2) || 0,
                  ssnitTier3EmployeePct: Number(ssnitTier3Emp) || 0,
                  ssnitTier3EmployerPct: Number(ssnitTier3Er) || 0,
                  ssnitTier3ReliefLimitPct: Number(ssnitTier3Limit) || 0,
                  effectiveFrom,
                  sourceNote,
                  payeBrackets: brackets,
                });
                notify("success", "Payroll rates saved and new immutable rate version recorded.");
                load();
              } catch (err: any) {
                notify("error", err?.message || "Failed to save payroll settings.");
              }
            }}
            className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer"
          >
            Save Tax &amp; SSNIT Settings
          </button>
        )}

        {rateVersions.length > 0 && (
          <div className="pt-2 space-y-2">
            <div className="font-bold text-slate-700 flex items-center gap-1.5">
              <History className="size-3.5" /> Saved Rate Versions (Immutable History)
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-1.5">Effective</th>
                    <th className="px-3 py-1.5">Emp SSNIT</th>
                    <th className="px-3 py-1.5">Er SSNIT (T1/T2)</th>
                    <th className="px-3 py-1.5">Tier 3 (Emp/Er/Limit)</th>
                    <th className="px-3 py-1.5">Source / Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rateVersions.map((v) => (
                    <tr key={v.id}>
                      <td className="px-3 py-1.5 font-bold">{v.effective_from}</td>
                      <td className="px-3 py-1.5">{Number(v.ssnit_employee_pct)}%</td>
                      <td className="px-3 py-1.5">{Number(v.ssnit_employer_pct)}% ({Number(v.ssnit_tier1_pct)}% / {Number(v.ssnit_tier2_pct)}%)</td>
                      <td className="px-3 py-1.5">{Number(v.ssnit_tier3_employee_pct)}% / {Number(v.ssnit_tier3_employer_pct)}% / {Number(v.ssnit_tier3_relief_limit_pct)}%</td>
                      <td className="px-3 py-1.5 text-slate-600">{v.source_note || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* 2. Employee Compensation & Payout Details */}
      <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
        <h3 className="font-bold text-sm text-slate-900">Employee Compensation, Bank / MoMo &amp; Pay Components</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[780px]">
            <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-100">
              <tr>
                <th className="py-2">Employee</th>
                <th className="py-2">Basic Salary</th>
                <th className="py-2">Allowances / Deductions</th>
                <th className="py-2">Payment Method &amp; Account</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {comps.length === 0 ? (
                <tr><td colSpan={5} className="py-6 text-center text-slate-400">No active employees yet.</td></tr>
              ) : comps.map((c) => {
                const allowCount = (c.payComponents || []).filter((p: any) => p.type === "ALLOWANCE").length;
                const dedCount = (c.payComponents || []).filter((p: any) => p.type === "DEDUCTION").length;
                return (
                  <tr key={c.employeeId}>
                    <td className="py-2.5">
                      <div className="font-bold text-slate-900">{c.fullName}</div>
                      <div className="text-[10px] text-slate-500">
                        SSNIT: {c.ssnitNumber || "—"} · TIN/Card: {c.tinOrGhanaCard || "—"}
                      </div>
                    </td>
                    <td className="py-2.5 font-semibold">
                      {canViewSalaries ? `${c.currency} ${Number(c.basicSalary).toFixed(2)}` : "Restricted"}
                    </td>
                    <td className="py-2.5">
                      {canViewSalaries ? `${allowCount} allowance(s) · ${dedCount} deduction(s)` : "Restricted"}
                    </td>
                    <td className="py-2.5 font-mono text-[11px]">
                      {c.paymentMethod === "MOMO"
                        ? `MoMo (${c.momoNetwork || "—"}): ${c.momoNumber || "—"}`
                        : `${c.bankName || "Bank"} (${c.bankBranch || "—"}): ${c.accountNumber || "—"}`}
                    </td>
                    <td className="py-2.5 text-right space-x-1.5">
                      {canManage && canViewSalaries && (
                        <>
                          <button
                            type="button"
                            onClick={() => setCompModalEmp(c)}
                            className="px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="size-3" /> Components
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingComp(c);
                              setCompError("");
                              setCompSalary(String(c.basicSalary || 0));
                              setCompMethod(c.paymentMethod === "MOMO" ? "MOMO" : "BANK_TRANSFER");
                              setCompBank(c.bankName || "");
                              setCompBranch(c.bankBranch || "");
                              setCompAcctName(c.accountName || c.fullName || "");
                              setCompAcct(c.accountNumber || "");
                              setCompMomoNet(c.momoNetwork || "MTN MoMo");
                              setCompMomo(c.momoNumber || "");
                              setCompSsnitNo(c.ssnitNumber || "");
                              setCompTinNo(c.tinOrGhanaCard || "");
                            }}
                            className="px-2.5 py-1 bg-slate-100 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit2 className="size-3" /> Edit
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Monthly Payroll Runs */}
      <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-bold text-sm text-slate-900">Monthly Payroll Runs (Draft → Approved → Paid)</h3>
          {canManage && (
            <div className="flex items-center gap-2">
              <input type="month" value={periodMonth} onChange={(e) => setPeriodMonth(e.target.value)} className="px-3 py-1.5 border border-slate-200 rounded-xl" />
              <button
                type="button"
                onClick={async () => {
                  if (settingsEmpty || !hasAboveBand) {
                    notify("error", 'Payroll settings must include PAYE tax bands ending with an "Above / Remaining income" band before generating a run.');
                    return;
                  }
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
                              await adminApi.post(`/hr/payroll/runs/${run.id}/regenerate`, {});
                              notify("success", `Draft payroll ${run.period_month} regenerated with latest saved rates.`);
                              load();
                            } catch (err: any) {
                              notify("error", err?.message || "Regenerate failed.");
                            }
                          }}
                          className="px-3 py-1.5 bg-slate-200 text-slate-900 font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Calculator className="size-3" /> Regenerate Draft
                        </button>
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
                            if (!confirm(`Are you sure you want to delete DRAFT payroll ${run.period_month}?`)) return;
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
                  <table className="w-full text-left min-w-[740px]">
                    <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-100">
                      <tr>
                        <th className="px-3 py-2">Employee</th>
                        <th className="px-3 py-2">Gross</th>
                        <th className="px-3 py-2">Taxable</th>
                        <th className="px-3 py-2">SSNIT (Emp)</th>
                        <th className="px-3 py-2">Tier 3 (Emp)</th>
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
                          <td className="px-3 py-2">{canViewSalaries ? Number(it.taxable_income || 0).toFixed(2) : "—"}</td>
                          <td className="px-3 py-2">{canViewSalaries ? Number(it.ssnit_employee).toFixed(2) : "—"}</td>
                          <td className="px-3 py-2">{canViewSalaries ? Number(it.ssnit_tier3_employee || 0).toFixed(2) : "—"}</td>
                          <td className="px-3 py-2">{canViewSalaries ? Number(it.paye_tax).toFixed(2) : "—"}</td>
                          <td className="px-3 py-2 font-bold">{canViewSalaries ? Number(it.net_pay).toFixed(2) : "—"}</td>
                          <td className="px-3 py-2 text-right space-x-1">
                            {canViewSalaries && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setCalcItem({ run, item: it })}
                                  className="px-2 py-1 bg-indigo-50 text-indigo-700 rounded-md font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Calculator className="size-3" /> View calc
                                </button>
                                <button
                                  type="button"
                                  onClick={() => downloadPdf(`/hr/payroll/items/${it.id}/payslip`, `Payslip-${run.period_month}-${it.employee_name}.pdf`)}
                                  className="px-2 py-1 bg-slate-100 rounded-md font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Download className="size-3" /> PDF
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
            ))}
          </div>
        )}
      </div>

      {/* Edit Compensation & Bank/MoMo Modal */}
      {editingComp && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCompError("");
              const salaryNum = Number(compSalary);
              if (!Number.isFinite(salaryNum) || salaryNum < 0) {
                setCompError("Basic salary must be 0 or greater.");
                return;
              }
              setCompSaving(true);
              try {
                await adminApi.patch(`/hr/payroll/compensations/${editingComp.employeeId}`, {
                  basicSalary: salaryNum,
                  paymentMethod: compMethod,
                  bankName: compBank,
                  bankBranch: compBranch,
                  accountName: compAcctName,
                  accountNumber: compAcct,
                  momoNetwork: compMomoNet,
                  momoNumber: compMomo,
                  ssnitNumber: compSsnitNo,
                  tinOrGhanaCard: compTinNo,
                });
                notify("success", "Compensation & payment details updated.");
                setEditingComp(null);
                load();
              } catch (err: any) {
                const msg = err?.message || "Failed to update compensation.";
                setCompError(msg);
                notify("error", msg);
              } finally {
                setCompSaving(false);
              }
            }}
            className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="font-bold text-sm">Edit Compensation: {editingComp.fullName}</h3>
            {compError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                {compError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Basic Salary (GHS)</label>
                <input type="number" step="0.01" value={compSalary} onChange={(e) => setCompSalary(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Payment Method</label>
                <select value={compMethod} onChange={(e) => setCompMethod(e.target.value as any)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="MOMO">Mobile Money (MoMo)</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">SSNIT Number</label>
                <input value={compSsnitNo} onChange={(e) => setCompSsnitNo(e.target.value)} placeholder="e.g. C0123456789" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">TIN / Ghana Card Number</label>
                <input value={compTinNo} onChange={(e) => setCompTinNo(e.target.value)} placeholder="e.g. GHA-000000000-0" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
              </div>
            </div>

            {compMethod === "BANK_TRANSFER" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Bank Name</label>
                  <input value={compBank} onChange={(e) => setCompBank(e.target.value)} placeholder="e.g. Ecobank Ghana" className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Branch</label>
                  <input value={compBranch} onChange={(e) => setCompBranch(e.target.value)} placeholder="e.g. Tema Community 25" className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Account Name</label>
                  <input value={compAcctName} onChange={(e) => setCompAcctName(e.target.value)} placeholder="Full account name" className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Account Number</label>
                  <input value={compAcct} onChange={(e) => setCompAcct(e.target.value)} placeholder="Account number" className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">MoMo Network</label>
                  <select value={compMomoNet} onChange={(e) => setCompMomoNet(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                    <option value="MTN MoMo">MTN MoMo</option>
                    <option value="Telecel Cash">Telecel Cash</option>
                    <option value="AT Money">AT Money</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">MoMo Number</label>
                  <input value={compMomo} onChange={(e) => setCompMomo(e.target.value)} placeholder="024XXXXXXX" className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingComp(null)} disabled={compSaving} className="px-4 py-2 border border-slate-200 rounded-xl font-bold">Cancel</button>
              <button type="submit" disabled={compSaving} className="px-4 py-2 bg-[#0A0060] text-white rounded-xl font-bold disabled:opacity-60">
                {compSaving ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* View PAYE & Payroll Calculation Modal */}
      {calcItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Payroll Calculation: {calcItem.item.employee_name}</h3>
                <p className="text-[11px] text-slate-500">Pay Month: {calcItem.run.period_month} ({calcItem.run.currency})</p>
              </div>
              <button type="button" onClick={() => setCalcItem(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="size-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div>Gross Pay: <strong>{calcItem.run.currency} {Number(calcItem.item.gross_pay).toFixed(2)}</strong></div>
              <div>Employee SSNIT: <strong>{calcItem.run.currency} {Number(calcItem.item.ssnit_employee).toFixed(2)}</strong></div>
              <div>Tier 3 (Emp): <strong>{calcItem.run.currency} {Number(calcItem.item.ssnit_tier3_employee || 0).toFixed(2)}</strong></div>
              <div>Taxable Income: <strong>{calcItem.run.currency} {Number(calcItem.item.taxable_income || 0).toFixed(2)}</strong></div>
              <div>Total PAYE: <strong className="text-[#0A0060]">{calcItem.run.currency} {Number(calcItem.item.paye_tax).toFixed(2)}</strong></div>
              <div>Net Pay: <strong className="text-emerald-700">{calcItem.run.currency} {Number(calcItem.item.net_pay).toFixed(2)}</strong></div>
            </div>
            <div className="space-y-1.5">
              <div className="font-bold text-slate-700">Band-by-Band PAYE Breakdown</div>
              {(() => {
                const stored = Array.isArray(calcItem.item.paye_breakdown) && calcItem.item.paye_breakdown.length > 0
                  ? calcItem.item.paye_breakdown
                  : null;
                if (!stored) {
                  return <p className="text-slate-400">Regenerate this Draft run to store the band-by-band breakdown.</p>;
                }
                return (
                  <table className="w-full text-left border border-slate-200 rounded-xl overflow-hidden text-[11px]">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-2.5 py-1.5">Band (GHS)</th>
                        <th className="px-2.5 py-1.5">Rate</th>
                        <th className="px-2.5 py-1.5">Taxable in Band</th>
                        <th className="px-2.5 py-1.5 text-right">PAYE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stored.map((b: any, i: number) => (
                        <tr key={i}>
                          <td className="px-2.5 py-1.5">{b.to === null ? `Above ${Number(b.from).toFixed(2)}` : `${Number(b.from).toFixed(2)} – ${Number(b.to).toFixed(2)}`}</td>
                          <td className="px-2.5 py-1.5">{Number(b.ratePct).toFixed(2)}%</td>
                          <td className="px-2.5 py-1.5">{Number(b.taxableInBand).toFixed(2)}</td>
                          <td className="px-2.5 py-1.5 text-right font-bold">{Number(b.tax).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Allowances & Deductions Modal */}
      {compModalEmp && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Allowances &amp; Deductions: {compModalEmp.fullName}</h3>
              <button type="button" onClick={() => { setCompModalEmp(null); setEditingPayCompId(null); }} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-2">
              {(compModalEmp.payComponents || []).length === 0 ? (
                <p className="text-slate-400 py-2">No recurring allowances or deductions yet.</p>
              ) : (
                (compModalEmp.payComponents || []).map((pc: any) => (
                  <div key={pc.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold mr-2 ${pc.type === "ALLOWANCE" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                        {pc.type}
                      </span>
                      <span className="font-bold">{pc.name}</span>
                      <span className="ml-2 text-slate-600">GHS {Number(pc.amount).toFixed(2)}</span>
                      <span className="ml-2 text-[10px] text-slate-500">{pc.isTaxable ? "Taxable" : "Non-taxable"}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPayCompId(pc.id);
                          setNewCompType(pc.type);
                          setNewCompName(pc.name);
                          setNewCompAmount(String(pc.amount));
                          setNewCompTaxable(Boolean(pc.isTaxable));
                        }}
                        className="px-2 py-1 bg-white border border-slate-200 rounded font-bold cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirm(`Are you sure you want to delete "${pc.name}"?`)) return;
                          try {
                            await adminApi.delete(`/hr/payroll/components/${pc.id}`);
                            notify("success", "Component deleted.");
                            load();
                          } catch (err: any) {
                            notify("error", err?.message || "Failed to delete component.");
                          }
                        }}
                        className="px-2 py-1 bg-rose-50 text-rose-600 rounded font-bold cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  if (editingPayCompId) {
                    await adminApi.patch(`/hr/payroll/components/${editingPayCompId}`, {
                      name: newCompName,
                      amount: Number(newCompAmount) || 0,
                      isTaxable: newCompTaxable,
                    });
                    notify("success", "Component updated.");
                  } else {
                    await adminApi.post(`/hr/payroll/compensations/${compModalEmp.employeeId}/components`, {
                      type: newCompType,
                      name: newCompName,
                      amount: Number(newCompAmount) || 0,
                      isTaxable: newCompTaxable,
                    });
                    notify("success", "Component added.");
                  }
                  setEditingPayCompId(null);
                  setNewCompName("");
                  setNewCompAmount("");
                  setNewCompTaxable(true);
                  load();
                } catch (err: any) {
                  notify("error", err?.message || "Failed to save component.");
                }
              }}
              className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
            >
              <div className="font-bold text-slate-800">{editingPayCompId ? "Edit Component" : "Add Allowance or Deduction"}</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select disabled={Boolean(editingPayCompId)} value={newCompType} onChange={(e) => setNewCompType(e.target.value as any)} className="px-2.5 py-2 border border-slate-200 rounded-xl bg-white">
                  <option value="ALLOWANCE">Allowance</option>
                  <option value="DEDUCTION">Deduction</option>
                </select>
                <input required value={newCompName} onChange={(e) => setNewCompName(e.target.value)} placeholder="e.g. Transport, Loan" className="px-2.5 py-2 border border-slate-200 rounded-xl bg-white" />
                <input required type="number" step="0.01" min="0" value={newCompAmount} onChange={(e) => setNewCompAmount(e.target.value)} placeholder="Amount (GHS)" className="px-2.5 py-2 border border-slate-200 rounded-xl bg-white" />
              </div>
              <label className="inline-flex items-center gap-2 text-slate-700 font-semibold">
                <input type="checkbox" checked={newCompTaxable} onChange={(e) => setNewCompTaxable(e.target.checked)} />
                Taxable (applies to PAYE calculation)
              </label>
              <div className="flex justify-end gap-2">
                {editingPayCompId && (
                  <button type="button" onClick={() => { setEditingPayCompId(null); setNewCompName(""); setNewCompAmount(""); }} className="px-3 py-1.5 border border-slate-200 rounded-lg font-bold">
                    Cancel Edit
                  </button>
                )}
                <button type="submit" className="px-4 py-1.5 bg-[#0A0060] text-white rounded-lg font-bold cursor-pointer">
                  {editingPayCompId ? "Update" : "Add"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function HrPerformanceTab({ employees, notify }: { employees: any[]; notify: (t: "success" | "error", m: string) => void }) {
  const { checkPermission } = useRole();
  const canManage = checkPermission("hr.performance.manage");
  const [cycles, setCycles] = useState<any[]>([]);
  const [editingCycleId, setEditingCycleId] = useState<string | null>(null);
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
                if (editingCycleId) {
                  await adminApi.patch(`/hr/performance/cycles/${editingCycleId}`, { title, startDate, endDate });
                  notify("success", "Review cycle updated.");
                } else {
                  await adminApi.post("/hr/performance/cycles", { title, startDate, endDate });
                  notify("success", "Review cycle created.");
                }
                setEditingCycleId(null);
                setTitle("");
                setStartDate("");
                setEndDate("");
                load();
              } catch (err: any) {
                notify("error", err?.message || "Failed to save review cycle.");
              }
            }}
            className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2.5"
          >
            <h3 className="font-bold text-sm flex items-center gap-1.5">
              <TrendingUp className="size-4 text-[#0A0060]" /> {editingCycleId ? "Edit Review Cycle" : "New Review Cycle"}
            </h3>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Cycle Title (e.g. Q1 2027)" required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            <div className="grid grid-cols-2 gap-2">
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required className="px-3 py-2 border border-slate-200 rounded-xl" />
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required className="px-3 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="px-4 py-2 bg-[#0A0060] text-white font-bold rounded-xl cursor-pointer">
                {editingCycleId ? "Update Cycle" : "Create Cycle"}
              </button>
              {editingCycleId && (
                <button type="button" onClick={() => { setEditingCycleId(null); setTitle(""); setStartDate(""); setEndDate(""); }} className="px-3 py-2 border border-slate-200 rounded-xl font-bold">
                  Cancel
                </button>
              )}
            </div>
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
            className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2.5"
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
          <div key={c.id} className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-sm text-slate-900">
                {c.title} ({c.start_date?.slice(0, 10)} → {c.end_date?.slice(0, 10)})
              </div>
              {canManage && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCycleId(c.id);
                      setTitle(c.title);
                      setStartDate(c.start_date?.slice(0, 10) || "");
                      setEndDate(c.end_date?.slice(0, 10) || "");
                    }}
                    className="px-2.5 py-1 bg-slate-100 rounded-lg font-bold cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!confirm(`Are you sure you want to delete review cycle "${c.title}"?`)) return;
                      try {
                        await adminApi.delete(`/hr/performance/cycles/${c.id}`);
                        notify("success", "Review cycle deleted.");
                        load();
                      } catch (err: any) {
                        notify("error", err?.message || "Failed to delete cycle.");
                      }
                    }}
                    className="px-2.5 py-1 bg-rose-50 text-rose-600 rounded-lg font-bold cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
            {(c.reviews || []).map((rv: any) => (
              <div key={rv.id} className="p-3 rounded-xl bg-slate-50 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-bold">{rv.employee?.full_name}</span> · <span className="text-slate-500">{rv.status}</span>
                    {rv.self_rating && <span className="ml-2 text-blue-700">Self: {rv.self_rating}/5</span>}
                    {rv.manager_rating && <span className="ml-2 text-emerald-700">Manager: {rv.manager_rating}/5</span>}
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const gText = prompt("Add a goal:", "");
                          if (!gText?.trim()) return;
                          const nextGoals = [...(Array.isArray(rv.goals) ? rv.goals : []), { title: gText.trim() }];
                          await adminApi.patch(`/hr/performance/reviews/${rv.id}/goals`, { goals: nextGoals });
                          notify("success", "Goal added.");
                          load();
                        }}
                        className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg font-bold cursor-pointer"
                      >
                        + Goal
                      </button>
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
                        className="px-3 py-1 bg-[#0A0060] text-white font-bold rounded-lg cursor-pointer"
                      >
                        Rate &amp; Comment
                      </button>
                    </div>
                  )}
                </div>
                {Array.isArray(rv.goals) && rv.goals.length > 0 && (
                  <div className="space-y-1 pl-2 border-l-2 border-slate-200">
                    {rv.goals.map((g: any, gIdx: number) => (
                      <div key={gIdx} className="flex items-center justify-between gap-2 text-[11px]">
                        <span>{g.title}</span>
                        {canManage && (
                          <span className="space-x-1 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                const nextTitle = prompt("Edit goal:", g.title);
                                if (!nextTitle?.trim()) return;
                                const nextGoals = rv.goals.map((x: any, i: number) => (i === gIdx ? { ...x, title: nextTitle.trim() } : x));
                                await adminApi.patch(`/hr/performance/reviews/${rv.id}/goals`, { goals: nextGoals });
                                notify("success", "Goal updated.");
                                load();
                              }}
                              className="text-indigo-700 font-bold cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!confirm(`Are you sure you want to delete goal "${g.title}"?`)) return;
                                const nextGoals = rv.goals.filter((_: any, i: number) => i !== gIdx);
                                await adminApi.patch(`/hr/performance/reviews/${rv.id}/goals`, { goals: nextGoals });
                                notify("success", "Goal deleted.");
                                load();
                              }}
                              className="text-rose-600 font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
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
        <div className="p-4 rounded-2xl border border-slate-200 bg-white">
          <div className="text-[11px] font-bold text-slate-500">Active Headcount</div>
          <div className="text-2xl font-extrabold text-[#0A0060] mt-1">{data.activeHeadcount}</div>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 bg-white">
          <div className="text-[11px] font-bold text-slate-500">Leavers (LEFT)</div>
          <div className="text-2xl font-extrabold text-slate-700 mt-1">{data.leaversCount}</div>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 bg-white">
          <div className="text-[11px] font-bold text-slate-500">Open Roles</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{data.openRoles}</div>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 bg-white">
          <div className="text-[11px] font-bold text-slate-500">Total Applicants</div>
          <div className="text-2xl font-extrabold text-[#EA580C] mt-1">{data.totalApplicants}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2">
          <h4 className="font-bold text-sm flex items-center gap-1.5"><BarChart3 className="size-4 text-[#0A0060]" /> Headcount by Department</h4>
          {data.headcountByDepartment.length === 0 ? (
            <p className="text-slate-400">No data yet</p>
          ) : data.headcountByDepartment.map((d: any) => (
            <div key={d.department} className="flex justify-between py-1 border-b border-slate-100">
              <span>{d.department}</span><strong>{d.count}</strong>
            </div>
          ))}
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2">
          <h4 className="font-bold text-sm">Approved Leave Taken</h4>
          {data.leaveTakenByType.length === 0 ? (
            <p className="text-slate-400">No data yet</p>
          ) : data.leaveTakenByType.map((l: any) => (
            <div key={l.type} className="flex justify-between py-1 border-b border-slate-100">
              <span>{l.type}</span><strong>{l.days}d</strong>
            </div>
          ))}
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2">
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
