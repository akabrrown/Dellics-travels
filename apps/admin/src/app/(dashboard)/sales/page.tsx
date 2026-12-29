"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BarChart3,
  DollarSign,
  TrendingUp,
  Receipt,
  Download,
  Plus,
  Edit2,
  Ban,
  Trash2,
  AlertTriangle,
  RefreshCw,
  X,
  Tag,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import { ADMIN_CONFIG, sanitizeApiUrl } from "@/lib/config";
import { getAdminSession } from "@/lib/auth";
import { useRole } from "@/lib/roles";
import { AdminTileMenu, AdminTileBackHeader } from "@/components/AdminTileMenu";
import { QuickFormModal, FormLabel } from "@/components/CrmFormModals";
import {
  PrivateAttachmentsField,
  PrivateAttachmentMeta,
} from "@/components/private-attachments-field";

export type SalesSection = "overview" | "sales" | "profit" | "expenses";
const VALID_SECTIONS: SalesSection[] = ["overview", "sales", "profit", "expenses"];

function authHeader(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token = getAdminSession()?.token || localStorage.getItem("dellics_admin_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function SalesPage({ initialSection }: { initialSection?: SalesSection } = {}) {
  const searchParams = useSearchParams();
  const qTab = searchParams?.get("tab") as SalesSection | null;
  const resolved: SalesSection | null =
    initialSection || (qTab && VALID_SECTIONS.includes(qTab) ? qTab : null);

  const { checkPermission } = useRole();
  const canViewSales = checkPermission("sales.view");
  const canViewProfit = checkPermission("sales.view_profit");
  const canManageCosts = checkPermission("sales.manage_costs");
  const canViewExpenses = checkPermission("expenses.view");
  const canManageExpenses = checkPermission("expenses.manage");

  const [section, setSection] = useState<SalesSection | null>(resolved);
  useEffect(() => {
    setSection(initialSection || (qTab && VALID_SECTIONS.includes(qTab) ? qTab : null));
  }, [initialSection, qTab]);

  // Filters
  const [range, setRange] = useState("this_month");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [business, setBusiness] = useState("ALL");
  const [serviceType, setServiceType] = useState("ALL");
  const [staff, setStaff] = useState("");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [overview, setOverview] = useState<any>(null);
  const [salesData, setSalesData] = useState<any>(null);
  const [profitData, setProfitData] = useState<any>(null);
  const [expensesData, setExpensesData] = useState<any>(null);

  // Modals
  const [selectedSale, setSelectedSale] = useState<any>(null);
  const [editCostTarget, setEditCostTarget] = useState<any>(null);
  const [costAmount, setCostAmount] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [commissionAmount, setCommissionAmount] = useState("0");
  const [editServiceType, setEditServiceType] = useState("FLIGHT");

  const [expModalOpen, setExpModalOpen] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expCat, setExpCat] = useState("");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expPaidTo, setExpPaidTo] = useState("");
  const [expMethod, setExpMethod] = useState("BANK_TRANSFER");
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState("");
  const [expFiles, setExpFiles] = useState<PrivateAttachmentMeta[]>([]);
  const [catInput, setCatInput] = useState("");

  const notify = (type: "success" | "error", text: string) => setToast({ type, text });

  const buildQs = useCallback(() => {
    const p = new URLSearchParams();
    p.set("range", range);
    if (range === "custom" && fromDate && toDate) {
      p.set("from", fromDate);
      p.set("to", toDate);
    }
    if (business !== "ALL") p.set("business", business);
    if (serviceType !== "ALL") p.set("serviceType", serviceType);
    if (staff.trim()) p.set("staff", staff.trim());
    if (search.trim()) p.set("search", search.trim());
    return p.toString();
  }, [range, fromDate, toDate, business, serviceType, staff, search]);

  const loadSection = useCallback(async () => {
    if (!section) return;
    setLoading(true);
    const qs = buildQs();
    try {
      if (section === "overview" && canViewSales) {
        const res = await adminApi.get<{ data: any }>(`/sales/overview?${qs}`);
        setOverview(res?.data || null);
      } else if (section === "sales" && canViewSales) {
        const res = await adminApi.get<any>(`/sales/list?${qs}`);
        setSalesData(res || null);
      } else if (section === "profit" && canViewProfit) {
        const res = await adminApi.get<any>(`/sales/profit?${qs}`);
        setProfitData(res || null);
      } else if (section === "expenses" && canViewExpenses) {
        const res = await adminApi.get<any>(`/sales/expenses?${qs}`);
        setExpensesData(res || null);
      }
    } catch (err: any) {
      notify("error", err?.message || "Failed to load sales data.");
    } finally {
      setLoading(false);
    }
  }, [section, buildQs, canViewSales, canViewProfit, canViewExpenses]);

  useEffect(() => {
    loadSection();
  }, [loadSection]);

  const handleExportCsv = async () => {
    if (!section) return;
    const qs = buildQs();
    const apiBase = sanitizeApiUrl(ADMIN_CONFIG.apiUrl);
    const res = await fetch(`${apiBase}/sales/export/csv?tab=${section}&${qs}`, { headers: authHeader() });
    if (!res.ok) {
      notify("error", "Not authorized or export failed.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dellics-${section}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tiles = [
    { id: "overview", label: "Overview", description: "Sales, gross & net profit, margins & top 5", icon: BarChart3, show: canViewSales },
    { id: "sales", label: "Sales", description: "Every booking & invoice sale + payments", icon: DollarSign, show: canViewSales },
    { id: "profit", label: "Profit", description: "Supplier costs, commissions & gross margins", icon: TrendingUp, show: canViewProfit },
    { id: "expenses", label: "Expenses", description: "Operating expenses, receipts & payroll", icon: Receipt, show: canViewExpenses },
  ];

  const activeMeta = tiles.find((t) => t.id === section);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {toast && (
        <div className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between ${toast.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-800 border border-rose-200"}`}>
          <span>{toast.text}</span>
          <button onClick={() => setToast(null)} className="cursor-pointer"><X className="size-4" /></button>
        </div>
      )}

      {!section ? (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6">
          <AdminTileMenu
            title="Sales & Profit"
            subtitle="Unified revenue, supplier costs, gross/net profit, and operating expenses synced with Finance."
            tiles={tiles
              .filter((t) => t.show)
              .map((t) => ({
                id: t.id,
                label: t.label,
                description: t.description,
                icon: t.icon,
                href: `/sales/${t.id}`,
              }))}
          />
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 space-y-5">
          <AdminTileBackHeader
            title={activeMeta?.label || "Sales & Profit"}
            subtitle={activeMeta?.description}
            backHref="/sales"
            rightSlot={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-3.5 py-2 text-xs font-bold border border-slate-200 bg-white rounded-xl hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="size-3.5" /> Export CSV
                </button>
                <button
                  type="button"
                  onClick={loadSection}
                  className="px-3.5 py-2 text-xs font-bold border border-slate-200 bg-white rounded-xl hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="size-3.5" /> Refresh
                </button>
              </div>
            }
          />

          {/* Shared Filter Bar */}
          <div className="flex flex-wrap items-center gap-2 text-xs bg-slate-50 p-3 rounded-2xl border border-slate-200">
            <select value={range} onChange={(e) => setRange(e.target.value)} className="px-3 py-1.5 border border-slate-200 rounded-xl bg-white font-semibold">
              <option value="this_month">This Month</option>
              <option value="last_month">Last Month</option>
              <option value="this_year">This Year</option>
              <option value="all">All Time</option>
              <option value="custom">Custom Range</option>
            </select>
            {range === "custom" && (
              <>
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-xl bg-white" />
                <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-xl bg-white" />
              </>
            )}
            <select value={business} onChange={(e) => setBusiness(e.target.value)} className="px-3 py-1.5 border border-slate-200 rounded-xl bg-white font-semibold">
              <option value="ALL">All Businesses</option>
              <option value="TRAVELS">Dellics Travels</option>
              <option value="CONSULT">Dellics Consult</option>
            </select>
            <select value={serviceType} onChange={(e) => setServiceType(e.target.value)} className="px-3 py-1.5 border border-slate-200 rounded-xl bg-white font-semibold">
              <option value="ALL">All Services</option>
              <option value="FLIGHT">Flights</option>
              <option value="HOTEL">Hotels</option>
              <option value="TOUR">Tours</option>
              <option value="VISA">Visas</option>
              <option value="ESIM">eSIM</option>
              <option value="STUDY_ABROAD">Study Abroad</option>
            </select>
            <input value={staff} onChange={(e) => setStaff(e.target.value)} placeholder="Staff..." className="px-3 py-1.5 border border-slate-200 rounded-xl bg-white w-32" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="px-3 py-1.5 border border-slate-200 rounded-xl bg-white flex-1 min-w-[140px]" />
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading {activeMeta?.label}...</div>
          ) : (
            <>
              {/* OVERVIEW */}
              {section === "overview" && canViewSales && overview && (
                <div className="space-y-6 text-xs">
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                    {[
                      { label: "Total Sales", value: `GHS ${Number(overview.cards.totalSales || 0).toFixed(2)}`, chg: overview.cards.salesChangePct },
                      ...(canViewProfit ? [{ label: "Gross Profit", value: `GHS ${Number(overview.cards.grossProfit || 0).toFixed(2)}`, chg: overview.cards.grossProfitChangePct }] : []),
                      ...(canViewExpenses || canViewProfit ? [{ label: "Expenses", value: `GHS ${Number(overview.cards.expenses || 0).toFixed(2)}`, chg: overview.cards.expensesChangePct }] : []),
                      ...(canViewProfit ? [{ label: "Net Profit", value: `GHS ${Number(overview.cards.netProfit || 0).toFixed(2)}`, chg: overview.cards.netProfitChangePct }] : []),
                      ...(canViewProfit ? [{ label: "Profit Margin", value: overview.cards.profitMarginPct !== null ? `${overview.cards.profitMarginPct}%` : "No data yet", chg: null }] : []),
                      { label: "Owed by Customers", value: `GHS ${Number(overview.cards.moneyOwed || 0).toFixed(2)}`, chg: overview.cards.owedChangePct },
                    ].map((c) => (
                      <div key={c.label} className="p-4 rounded-2xl border border-slate-200 bg-slate-50">
                        <div className="text-[11px] font-bold text-slate-500">{c.label}</div>
                        <div className="text-lg font-extrabold text-[#0A0060] mt-1">{c.value}</div>
                        {c.chg !== null && c.chg !== undefined && (
                          <div className={`text-[10px] font-bold mt-1 ${c.chg >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                            {c.chg >= 0 ? `+${c.chg}%` : `${c.chg}%`} vs previous period
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Monthly Chart */}
                  <div className="p-5 rounded-2xl border border-slate-200 space-y-3">
                    <h3 className="font-bold text-sm text-slate-900">Sales, Expenses &amp; Net Profit by Month</h3>
                    {(overview.monthlySeries || []).length === 0 ? (
                      <p className="text-slate-400">No data yet</p>
                    ) : (
                      <div className="space-y-2">
                        {overview.monthlySeries.map((m: any) => (
                          <div key={m.month} className="grid grid-cols-12 items-center gap-2">
                            <span className="col-span-2 font-bold">{m.month}</span>
                            <div className="col-span-10 flex flex-wrap items-center gap-4 text-[11px]">
                              <span className="px-2.5 py-1 rounded bg-indigo-50 text-indigo-800 font-bold">Sales: GHS {Number(m.sales).toFixed(2)}</span>
                              {(canViewExpenses || canViewProfit) && (
                                <span className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 font-bold">Expenses: GHS {Number(m.expenses).toFixed(2)}</span>
                              )}
                              {canViewProfit && (
                                <span className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 font-bold">Net: GHS {Number(m.netProfit).toFixed(2)}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Top 5 */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {[
                      { title: "Top 5 Services", rows: overview.topServices },
                      { title: "Top 5 Staff", rows: overview.topStaff },
                      { title: "Top 5 Customers", rows: overview.topCustomers },
                    ].map((blk) => (
                      <div key={blk.title} className="p-4 rounded-2xl border border-slate-200 space-y-2">
                        <h4 className="font-bold text-sm">{blk.title}</h4>
                        {(!blk.rows || blk.rows.length === 0) ? (
                          <p className="text-slate-400">No data yet</p>
                        ) : (
                          blk.rows.map((r: any) => (
                            <div key={r.name} className="flex justify-between py-1 border-b border-slate-100">
                              <span className="truncate pr-2">{r.name}</span>
                              <strong>GHS {Number(r.total).toFixed(2)}</strong>
                            </div>
                          ))
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SALES */}
              {section === "sales" && canViewSales && salesData && (
                <div className="space-y-4 text-xs">
                  <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                    <table className="w-full text-left min-w-[780px]">
                      <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Service / Business</th>
                          <th className="px-4 py-3">Staff</th>
                          <th className="px-4 py-3">Total</th>
                          <th className="px-4 py-3">Paid</th>
                          <th className="px-4 py-3">Balance</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(salesData.data || []).length === 0 ? (
                          <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">No data yet</td></tr>
                        ) : (
                          salesData.data.map((s: any) => (
                            <tr key={`${s.kind}-${s.id}`} onClick={() => setSelectedSale(s)} className="hover:bg-slate-50 cursor-pointer">
                              <td className="px-4 py-2.5">{new Date(s.date).toISOString().slice(0, 10)}</td>
                              <td className="px-4 py-2.5 font-bold text-slate-900">{s.customerName}</td>
                              <td className="px-4 py-2.5">
                                {s.serviceType === "OTHER" ? (
                                  <span className="inline-flex items-center gap-1.5">
                                    <span className="text-amber-700 font-semibold">Not set</span>
                                    {canManageCosts && (
                                      <button
                                        type="button"
                                        onClick={(ev) => {
                                          ev.stopPropagation();
                                          setEditCostTarget(s);
                                          setCostAmount("");
                                          setSupplierName("");
                                          setCommissionAmount("0");
                                          setEditServiceType("OTHER");
                                        }}
                                        className="px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-bold cursor-pointer"
                                      >
                                        Edit
                                      </button>
                                    )}
                                  </span>
                                ) : (
                                  <span>{s.serviceType}</span>
                                )}{" "}
                                · {s.business}
                              </td>
                              <td className="px-4 py-2.5">{s.staff}</td>
                              <td className="px-4 py-2.5 font-bold">{s.currency} {Number(s.sellingAmount).toFixed(2)}</td>
                              <td className="px-4 py-2.5 text-emerald-700 font-semibold">{s.currency} {Number(s.amountPaid).toFixed(2)}</td>
                              <td className="px-4 py-2.5 text-rose-600 font-semibold">{s.currency} {Number(s.balance).toFixed(2)}</td>
                              <td className="px-4 py-2.5">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${s.paymentStatus === "PAID" ? "bg-emerald-100 text-emerald-800" : s.paymentStatus === "PART_PAID" ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"}`}>
                                  {s.paymentStatus}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* PROFIT */}
              {section === "profit" && canViewProfit && profitData && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50">
                      <div className="text-slate-500 font-bold">Gross Profit</div>
                      <div className="text-lg font-extrabold text-[#0A0060]">GHS {Number(profitData.summary.grossProfit).toFixed(2)}</div>
                    </div>
                    <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50">
                      <div className="text-slate-500 font-bold">Expenses</div>
                      <div className="text-lg font-extrabold text-rose-700">GHS {Number(profitData.summary.expenses).toFixed(2)}</div>
                    </div>
                    <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50">
                      <div className="text-slate-500 font-bold">Net Profit</div>
                      <div className="text-lg font-extrabold text-emerald-700">GHS {Number(profitData.summary.netProfit).toFixed(2)}</div>
                    </div>
                    <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50">
                      <div className="text-amber-800 font-bold">Cost Missing</div>
                      <div className="text-lg font-extrabold text-amber-900">{profitData.summary.costMissingCount}</div>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                    <table className="w-full text-left min-w-[820px]">
                      <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Sale</th>
                          <th className="px-4 py-3">Selling Price</th>
                          <th className="px-4 py-3">Cost (Supplier)</th>
                          <th className="px-4 py-3">Commission</th>
                          <th className="px-4 py-3">Gross Profit</th>
                          <th className="px-4 py-3">Margin %</th>
                          <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(profitData.data || []).length === 0 ? (
                          <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No data yet</td></tr>
                        ) : (
                          profitData.data.map((r: any) => (
                            <tr key={`${r.kind}-${r.id}`}>
                              <td className="px-4 py-2.5">
                                <div className="font-bold text-slate-900">{r.reference} · {r.customerName}</div>
                                <div className="text-[10px] text-slate-500">
                                  {r.serviceType === "OTHER" ? <span className="text-amber-700 font-semibold">Not set</span> : r.serviceType} · {r.staff}
                                </div>
                              </td>
                              <td className="px-4 py-2.5 font-bold">{r.currency} {Number(r.sellingAmount).toFixed(2)}</td>
                              <td className="px-4 py-2.5">
                                {r.costMissing ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px]">
                                    <AlertTriangle className="size-3" /> Cost missing
                                  </span>
                                ) : (
                                  <span>{r.currency} {Number(r.costAmount).toFixed(2)} {r.supplierName ? `(${r.supplierName})` : ""}</span>
                                )}
                              </td>
                              <td className="px-4 py-2.5">{r.currency} {Number(r.commissionAmount || 0).toFixed(2)}</td>
                              <td className="px-4 py-2.5 font-bold text-emerald-700">
                                {r.grossProfit === null ? "—" : `${r.currency} ${Number(r.grossProfit).toFixed(2)}`}
                              </td>
                              <td className="px-4 py-2.5">{r.marginPct === null ? "—" : `${r.marginPct}%`}</td>
                              <td className="px-4 py-2.5 text-right">
                                {canManageCosts && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditCostTarget(r);
                                      setCostAmount(r.costAmount !== null ? String(r.costAmount) : "");
                                      setSupplierName(r.supplierName || "");
                                      setCommissionAmount(String(r.commissionAmount || 0));
                                      setEditServiceType(r.serviceType || "OTHER");
                                    }}
                                    className="px-2.5 py-1 bg-slate-100 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Edit2 className="size-3" /> Edit Cost
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* EXPENSES */}
              {section === "expenses" && canViewExpenses && expensesData && (
                <div className="space-y-6 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-sm font-extrabold text-slate-900">
                      Total Expenses: <span className="text-rose-700">GHS {Number(expensesData.total || 0).toFixed(2)}</span>
                    </div>
                    {canManageExpenses && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingExpenseId(null);
                          setExpCat(expensesData.categories?.[0]?.name || "Rent");
                          setExpDesc("");
                          setExpAmount("");
                          setExpPaidTo("");
                          setExpMethod("BANK_TRANSFER");
                          setExpDate(new Date().toISOString().slice(0, 10));
                          setExpNotes("");
                          setExpFiles([]);
                          setExpModalOpen(true);
                        }}
                        className="px-4 py-2 bg-indigo-600 text-white font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="size-3.5" /> Add Expense
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                    <table className="w-full text-left min-w-[780px]">
                      <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Description</th>
                          <th className="px-4 py-3">Paid To</th>
                          <th className="px-4 py-3">Amount</th>
                          <th className="px-4 py-3">Added By</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(expensesData.data || []).length === 0 ? (
                          <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No data yet</td></tr>
                        ) : (
                          expensesData.data.map((e: any) => (
                            <tr key={e.id}>
                              <td className="px-4 py-2.5">{new Date(e.entry_date).toISOString().slice(0, 10)}</td>
                              <td className="px-4 py-2.5 font-semibold">
                                {e.category}
                                {e.isPayroll && (
                                  <span className="ml-1.5 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                                    Payroll
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-2.5">{e.description}</td>
                              <td className="px-4 py-2.5">{e.vendor_or_payer || "—"}</td>
                              <td className="px-4 py-2.5 font-bold text-rose-700">{e.currency} {Number(e.amount).toFixed(2)}</td>
                              <td className="px-4 py-2.5">{e.created_by || "—"}</td>
                              <td className="px-4 py-2.5 text-right space-x-1.5">
                                {canManageExpenses && !e.isPayroll && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingExpenseId(e.id);
                                        setExpCat(e.category);
                                        setExpDesc(e.description);
                                        setExpAmount(String(e.amount));
                                        setExpPaidTo(e.vendor_or_payer || "");
                                        setExpMethod(e.method || "BANK_TRANSFER");
                                        setExpDate(new Date(e.entry_date).toISOString().slice(0, 10));
                                        setExpNotes(e.notes || "");
                                        setExpFiles(Array.isArray(e.attachments) ? e.attachments : []);
                                        setExpModalOpen(true);
                                      }}
                                      className="px-2 py-1 bg-slate-100 rounded font-bold cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        if (!confirm(`Are you sure you want to void expense "${e.description}"?`)) return;
                                        const reason = prompt("Void reason (required):");
                                        if (!reason?.trim()) return;
                                        await adminApi.post(`/sales/expenses/${e.id}/void`, { reason: reason.trim() });
                                        notify("success", "Expense voided.");
                                        loadSection();
                                      }}
                                      className="px-2 py-1 bg-rose-50 text-rose-600 rounded font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Ban className="size-3" /> Void
                                    </button>
                                  </>
                                )}
                                {e.isPayroll && <span className="text-[10px] text-slate-400">Read-only</span>}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Expense Categories Manager */}
                  <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                    <h4 className="font-bold text-sm flex items-center gap-1.5"><Tag className="size-4 text-indigo-600" /> Expense Categories</h4>
                    {canManageExpenses && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!catInput.trim()) return;
                          await adminApi.post("/sales/expense-categories", { name: catInput.trim() });
                          setCatInput("");
                          notify("success", "Category added.");
                          loadSection();
                        }}
                        className="flex gap-2 max-w-md"
                      >
                        <input value={catInput} onChange={(e) => setCatInput(e.target.value)} placeholder="New category (e.g. Rent, Utilities)" className="flex-1 px-3 py-2 border border-slate-200 rounded-xl" />
                        <button type="submit" className="px-4 py-2 bg-indigo-600 text-white font-bold rounded-xl cursor-pointer">Add</button>
                      </form>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {(expensesData.categories || []).map((c: any) => (
                        <div key={c.id} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 text-slate-800 font-semibold">
                          <span>{c.name}{!c.is_active ? " (Archived)" : ""}</span>
                          {canManageExpenses && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  const next = prompt("Rename category:", c.name);
                                  if (!next?.trim()) return;
                                  await adminApi.patch(`/sales/expense-categories/${c.id}`, { name: next.trim() });
                                  notify("success", "Category updated.");
                                  loadSection();
                                }}
                                className="text-indigo-700 cursor-pointer"
                              >
                                <Edit2 className="size-3" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!confirm(`Are you sure you want to delete/archive category "${c.name}"?`)) return;
                                  await adminApi.delete(`/sales/expense-categories/${c.id}`);
                                  notify("success", "Category updated.");
                                  loadSection();
                                }}
                                className="text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="size-3" />
                              </button>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Sale Detail Modal */}
      {selectedSale && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="font-bold text-sm">Sale Details: {selectedSale.reference}</h3>
              <button onClick={() => setSelectedSale(null)}><X className="size-4" /></button>
            </div>
            <div>Customer: <strong>{selectedSale.customerName}</strong> ({selectedSale.customerEmail || "—"})</div>
            <div>Service: <strong>{selectedSale.serviceType}</strong> · Business: <strong>{selectedSale.business}</strong> · Staff: <strong>{selectedSale.staff}</strong></div>
            <div>Total: <strong>{selectedSale.currency} {Number(selectedSale.sellingAmount).toFixed(2)}</strong> · Paid: <strong>{Number(selectedSale.amountPaid).toFixed(2)}</strong> · Balance: <strong>{Number(selectedSale.balance).toFixed(2)}</strong></div>
            <div className="pt-2 space-y-1">
              <div className="font-bold">Payments</div>
              {(selectedSale.payments || []).length === 0 ? <p className="text-slate-400">No payments recorded yet.</p> : selectedSale.payments.map((p: any) => (
                <div key={p.id} className="p-2 rounded bg-slate-50 flex justify-between">
                  <span>{new Date(p.date).toISOString().slice(0, 10)} · {p.method} ({p.reference || "—"})</span>
                  <strong>{selectedSale.currency} {Number(p.amount).toFixed(2)}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Edit Cost & Service Modal */}
      <QuickFormModal
        open={Boolean(editCostTarget)}
        title={`Edit Sale: ${editCostTarget?.reference || ""}`}
        description="Set the service type, actual supplier cost, and commission earned."
        onClose={() => setEditCostTarget(null)}
        onSubmit={async (e) => {
          e.preventDefault();
          await adminApi.patch(`/sales/cost/${editCostTarget.kind}/${editCostTarget.id}`, {
            ...(costAmount !== "" ? { costAmount: Number(costAmount) || 0 } : {}),
            supplierName,
            commissionAmount: Number(commissionAmount) || 0,
            serviceType: editServiceType,
          });
          notify("success", "Sale updated.");
          setEditCostTarget(null);
          loadSection();
        }}
        submitLabel="Save"
      >
        <div>
          <FormLabel label="Service Type" required />
          <select value={editServiceType} onChange={(e) => setEditServiceType(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
            <option value="OTHER">Not set</option>
            <option value="FLIGHT">Flight</option>
            <option value="HOTEL">Hotel</option>
            <option value="TOUR">Tour</option>
            <option value="VISA">Visa</option>
            <option value="ESIM">eSIM</option>
            <option value="STUDY_ABROAD">Study Abroad</option>
          </select>
        </div>
        <div>
          <FormLabel label="Supplier / Airline / Hotel Cost (GHS)" />
          <input type="number" step="0.01" min="0" value={costAmount} onChange={(e) => setCostAmount(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        </div>
        <div>
          <FormLabel label="Supplier Name" />
          <input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} placeholder="e.g. Amadeus / British Airways" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        </div>
        <div>
          <FormLabel label="Commission Earned (GHS)" />
          <input type="number" step="0.01" min="0" value={commissionAmount} onChange={(e) => setCommissionAmount(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        </div>
      </QuickFormModal>

      {/* Add / Edit Expense Modal */}
      <QuickFormModal
        open={expModalOpen}
        title={editingExpenseId ? "Edit Expense" : "Add Expense"}
        description="Record an operating expense with optional receipt upload."
        onClose={() => setExpModalOpen(false)}
        onSubmit={async (e) => {
          e.preventDefault();
          const payload = {
            category: expCat,
            description: expDesc,
            amount: Number(expAmount) || 0,
            paidTo: expPaidTo,
            method: expMethod,
            entryDate: expDate,
            notes: expNotes,
            attachments: expFiles,
          };
          if (editingExpenseId) {
            await adminApi.patch(`/sales/expenses/${editingExpenseId}`, payload);
            notify("success", "Expense updated.");
          } else {
            await adminApi.post("/sales/expenses", payload);
            notify("success", "Expense added.");
          }
          setExpModalOpen(false);
          loadSection();
        }}
        submitLabel={editingExpenseId ? "Update Expense" : "Save Expense"}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <FormLabel label="Category" required />
            <input required value={expCat} onChange={(e) => setExpCat(e.target.value)} placeholder="e.g. Rent, Marketing" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <FormLabel label="Amount (GHS)" required />
            <input required type="number" step="0.01" min="0.01" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
        </div>
        <div>
          <FormLabel label="Description" required />
          <input required value={expDesc} onChange={(e) => setExpDesc(e.target.value)} placeholder="What was paid for?" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <FormLabel label="Paid To" />
            <input value={expPaidTo} onChange={(e) => setExpPaidTo(e.target.value)} placeholder="Vendor / Payee" className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div>
            <FormLabel label="Method" />
            <select value={expMethod} onChange={(e) => setExpMethod(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="MOMO">MoMo</option>
              <option value="CASH">Cash</option>
              <option value="CARD">Card</option>
            </select>
          </div>
          <div>
            <FormLabel label="Date" required />
            <input required type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
        </div>
        <PrivateAttachmentsField entityType="FINANCE_ENTRY" value={expFiles} onChange={setExpFiles} label="Receipt (PDF / Image, Private Bucket)" />
      </QuickFormModal>
    </div>
  );
}
