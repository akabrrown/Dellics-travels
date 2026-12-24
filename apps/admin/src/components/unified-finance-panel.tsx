"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  TrendingUp,
  TrendingDown,
  Download,
  RefreshCw,
  DollarSign,
  AlertTriangle,
  BarChart3,
  Layers,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import { ADMIN_CONFIG } from "@/lib/config";
import { getAdminSession } from "@/lib/auth";
import { useRole } from "@/lib/roles";

interface CurrencySummaryRow {
  currency: string;
  grossSales: number;
  refunds: number;
  netRevenue: number;
  expenses: number;
  netProfit: number;
  pctChangeVsPrev: number | null;
}

interface UnifiedSummaryData {
  range: string;
  summaryByCurrency: CurrencySummaryRow[];
  timeSeries: { period: string; moneyIn: number; moneyOut: number }[];
  receivables: {
    totalOwedByCurrency: Record<string, number>;
    overdueByCurrency: Record<string, number>;
    customerCountOwing: number;
    topBalances: {
      invoiceId: string;
      invoiceNumber: string;
      customerName: string;
      currency: string;
      balanceDue: number;
      dueDate: string;
      isOverdue: boolean;
    }[];
  };
  byProduct: { product: string; amount: number; count: number }[];
  bySource: {
    website: { amount: number; count: number };
    manual: { amount: number; count: number };
  };
}

function fmtMoney(amount: number, currency: string) {
  return `${currency} ${Number(amount || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function UnifiedFinancePanel({ title = "Connected Finance Overview" }: { title?: string }) {
  const { checkPermission } = useRole();
  const canViewFinance = checkPermission("finance.view");
  const canExport = checkPermission("finance.export");

  const [range, setRange] = useState<"today" | "week" | "month" | "year" | "custom">("month");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [currency, setCurrency] = useState("ALL");
  const [data, setData] = useState<UnifiedSummaryData | null>(null);
  const [loading, setLoading] = useState(false);

  const loadSummary = useCallback(async () => {
    if (!canViewFinance) return;
    try {
      setLoading(true);
      const params = new URLSearchParams({ range, currency });
      if (range === "custom" && startDate) params.set("start", startDate);
      if (range === "custom" && endDate) params.set("end", endDate);
      const res = await adminApi.get<{ status: string; data: UnifiedSummaryData }>(
        `/finance/summary?${params.toString()}`,
      );
      setData(res.data || null);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [canViewFinance, range, startDate, endDate, currency]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  if (!canViewFinance) {
    return null;
  }

  const handleExportCsv = async () => {
    const session = getAdminSession();
    const params = new URLSearchParams();
    if (currency !== "ALL") params.set("currency", currency);
    const res = await fetch(`${ADMIN_CONFIG.apiUrl}/finance/export/csv?${params.toString()}`, {
      headers: session?.token ? { Authorization: `Bearer ${session.token}` } : undefined,
      credentials: "include",
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dellics-finance-${range}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const maxTs = Math.max(
    1,
    ...(data?.timeSeries || []).map((t) => Math.max(t.moneyIn, t.moneyOut)),
  );

  return (
    <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0A0060] flex items-center gap-2">
            <DollarSign className="size-5 text-[#F4740D]" />
            <span>{title}</span>
          </h2>
          <p className="text-xs text-slate-500">
            Real-time website payments, invoice payments, standalone receipts, refunds, expenses &amp; receivables — zero double counting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(["today", "week", "month", "year", "custom"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 rounded-full font-bold capitalize transition ${
                range === r
                  ? "bg-[#0A0060] text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {r === "week" ? "This Week" : r === "month" ? "This Month" : r === "year" ? "This Year" : r}
            </button>
          ))}

          {range === "custom" && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
              />
              <span>–</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
              />
            </div>
          )}

          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700"
          >
            <option value="ALL">All Currencies</option>
            {["GHS", "USD", "GBP", "EUR"].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={loadSummary}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50"
            title="Refresh"
          >
            <RefreshCw className={`size-3.5 text-slate-600 ${loading ? "animate-spin" : ""}`} />
          </button>

          {canExport && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-slate-800"
            >
              <Download className="size-3.5" />
              <span>CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Per-Currency P&L Summary */}
      {!data || data.summaryByCurrency.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
          No financial activity recorded for this period yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.summaryByCurrency.map((row) => (
            <div key={row.currency} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase text-[#0A0060]">
                  {row.currency} Ledger
                </span>
                {row.pctChangeVsPrev !== null && (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      row.pctChangeVsPrev >= 0
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {row.pctChangeVsPrev >= 0 ? (
                      <TrendingUp className="size-3" />
                    ) : (
                      <TrendingDown className="size-3" />
                    )}
                    {row.pctChangeVsPrev >= 0 ? "+" : ""}
                    {row.pctChangeVsPrev}% vs prev period
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <div className="bg-white rounded-xl p-2.5 border border-slate-100">
                  <div className="text-[10px] text-slate-500 font-semibold">Gross Sales</div>
                  <div className="font-bold text-slate-900 mt-0.5">{fmtMoney(row.grossSales, row.currency)}</div>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-slate-100">
                  <div className="text-[10px] text-slate-500 font-semibold">Refunds</div>
                  <div className="font-bold text-rose-700 mt-0.5">{fmtMoney(row.refunds, row.currency)}</div>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-slate-100">
                  <div className="text-[10px] text-slate-500 font-semibold">Net Revenue</div>
                  <div className="font-bold text-[#0A0060] mt-0.5">{fmtMoney(row.netRevenue, row.currency)}</div>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-slate-100">
                  <div className="text-[10px] text-slate-500 font-semibold">Expenses</div>
                  <div className="font-bold text-amber-700 mt-0.5">{fmtMoney(row.expenses, row.currency)}</div>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-slate-100">
                  <div className="text-[10px] text-slate-500 font-semibold">Net Profit</div>
                  <div
                    className={`font-extrabold mt-0.5 ${
                      row.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {fmtMoney(row.netProfit, row.currency)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Time Series + Receivables + Product/Source */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          {/* Money In vs Money Out */}
          <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <BarChart3 className="size-4 text-[#0A0060]" />
              <span>Money In vs Money Out</span>
            </div>
            {data.timeSeries.length === 0 ? (
              <p className="text-slate-400 py-6 text-center">No cashflow entries in this period.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {data.timeSeries.slice(-14).map((t) => (
                  <div key={t.period} className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-600">
                      <span>{t.period}</span>
                      <span>
                        <strong className="text-emerald-700">+{t.moneyIn.toLocaleString()}</strong> /{" "}
                        <strong className="text-rose-700">-{t.moneyOut.toLocaleString()}</strong>
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 h-1.5">
                      <div className="bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500"
                          style={{ width: `${Math.min(100, (t.moneyIn / maxTs) * 100)}%` }}
                        />
                      </div>
                      <div className="bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-rose-500"
                          style={{ width: `${Math.min(100, (t.moneyOut / maxTs) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Outstanding Receivables */}
          <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="size-4 text-amber-600" />
                <span>Outstanding Receivables</span>
              </span>
              <Link href="/invoices" className="text-[11px] font-bold text-[#0A0060] hover:underline">
                View Invoices →
              </Link>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold">
                {data.receivables.customerCountOwing} customer(s) owing
              </span>
              {Object.entries(data.receivables.totalOwedByCurrency).map(([c, amt]) => (
                <span key={c} className="rounded-full bg-amber-50 text-amber-800 px-2.5 py-1 font-bold">
                  Owed: {fmtMoney(amt, c)}
                </span>
              ))}
              {Object.entries(data.receivables.overdueByCurrency).map(([c, amt]) => (
                <span key={c} className="rounded-full bg-rose-50 text-rose-700 px-2.5 py-1 font-bold">
                  Overdue: {fmtMoney(amt, c)}
                </span>
              ))}
            </div>
            {data.receivables.topBalances.length === 0 ? (
              <p className="text-slate-400 py-4 text-center">No outstanding invoice balances.</p>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {data.receivables.topBalances.map((b) => (
                  <div
                    key={b.invoiceId}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{b.customerName}</div>
                      <div className="text-[10px] text-slate-500">
                        {b.invoiceNumber} • Due {new Date(b.dueDate).toLocaleDateString()}
                      </div>
                    </div>
                    <span
                      className={`font-bold ${b.isOverdue ? "text-rose-700" : "text-amber-700"}`}
                    >
                      {fmtMoney(b.balanceDue, b.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Product & Source Breakdown */}
          <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <Layers className="size-4 text-[#0A0060]" />
              <span>By Source &amp; Product</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-blue-50 p-2.5">
                <div className="text-[10px] font-bold text-blue-700 uppercase">Website</div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {data.bySource.website.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </div>
                <div className="text-[10px] text-slate-500">{data.bySource.website.count} txns</div>
              </div>
              <div className="rounded-xl bg-amber-50 p-2.5">
                <div className="text-[10px] font-bold text-amber-800 uppercase">Manual</div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {data.bySource.manual.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </div>
                <div className="text-[10px] text-slate-500">{data.bySource.manual.count} txns</div>
              </div>
            </div>
            {data.byProduct.length === 0 ? (
              <p className="text-slate-400 text-center py-2">No product sales recorded yet.</p>
            ) : (
              <div className="space-y-1.5">
                {data.byProduct.map((p) => (
                  <div key={p.product} className="flex justify-between text-[11px]">
                    <span className="text-slate-700 font-medium">
                      {p.product} ({p.count})
                    </span>
                    <span className="font-bold text-slate-900">
                      {p.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
