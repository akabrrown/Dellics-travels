"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Download,
  Plus,
  Search,
  RefreshCw,
  Lock,
  Edit3,
  Ban,
  Upload,
  FileText,
  X,
  AlertCircle,
  CheckCircle2,
  Receipt,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import { ADMIN_CONFIG } from "@/lib/config";
import { getAdminSession } from "@/lib/auth";
import { useRole } from "@/lib/roles";
import { RoleGuard } from "@/components/role-guard";

interface AttachmentItem {
  name: string;
  url: string;
}

interface LedgerRow {
  id: string;
  origin: "WEBSITE_PAYMENT" | "INVOICE_PAYMENT" | "STANDALONE_RECEIPT" | "FINANCE_ENTRY";
  entryType: "INCOME" | "EXPENSE";
  category: string;
  description: string;
  vendorOrPayer?: string | null;
  amount: number;
  currency: string;
  method: string;
  reference?: string | null;
  entryDate: string;
  notes?: string | null;
  attachments?: AttachmentItem[];
  status: "ACTIVE" | "VOID";
  voidReason?: string | null;
  source: string;
  sourceLabel: string;
  locked: boolean;
}

interface CurrencyReport {
  currency: string;
  moneyIn: number;
  moneyOut: number;
  netProfit: number;
  outstandingInvoices: number;
}

const EXPENSE_CATEGORIES = [
  "Rent",
  "Salaries",
  "Supplier / Amadeus",
  "Marketing",
  "Utilities",
  "Refunds",
  "Other",
];

const INCOME_CATEGORIES = [
  "Other Income",
  "Commission",
  "Service Fee",
  "Consultation Fee",
  "Other",
];

const CURRENCIES = ["GHS", "USD", "GBP", "EUR"];
const METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "MOMO", label: "Mobile Money (MoMo)" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CARD", label: "Card" },
];

function fmtMoney(amount: number, currency: string) {
  return `${currency} ${Number(amount || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function currentMonthValue() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function FinanceAccountingPage() {
  const { checkPermission } = useRole();
  const canManage = checkPermission("finance.manage");
  const canExport = checkPermission("finance.export");

  const [month, setMonth] = useState<string>(currentMonthValue());
  const [currencyFilter, setCurrencyFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");

  const [entries, setEntries] = useState<LedgerRow[]>([]);
  const [reportByCurrency, setReportByCurrency] = useState<CurrencyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  // Entry modal (Add / Edit)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryType, setEntryType] = useState<"INCOME" | "EXPENSE">("EXPENSE");
  const [categoryPreset, setCategoryPreset] = useState<string>("Rent");
  const [customCategory, setCustomCategory] = useState<string>("");
  const [useCustomCategory, setUseCustomCategory] = useState(false);
  const [description, setDescription] = useState("");
  const [vendorOrPayer, setVendorOrPayer] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("GHS");
  const [method, setMethod] = useState("BANK_TRANSFER");
  const [reference, setReference] = useState("");
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Void modal
  const [voidTarget, setVoidTarget] = useState<LedgerRow | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidSaving, setVoidSaving] = useState(false);

  const showToast = useCallback((msg: string, type: "success" | "error" = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const fetchLedger = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (month && month !== "ALL") params.set("month", month);
      if (currencyFilter !== "ALL") params.set("currency", currencyFilter);
      if (typeFilter !== "ALL") params.set("type", typeFilter);
      if (categoryFilter !== "ALL") params.set("category", categoryFilter);
      if (search.trim()) params.set("search", search.trim());

      const res = await adminApi.get<{
        status: string;
        data: { entries: LedgerRow[]; reportByCurrency: CurrencyReport[] };
      }>(`/finance/ledger?${params.toString()}`);

      setEntries(res.data?.entries || []);
      setReportByCurrency(res.data?.reportByCurrency || []);
    } catch (err: any) {
      showToast(err?.message || "Failed to load finance ledger.", "error");
    } finally {
      setLoading(false);
    }
  }, [month, currencyFilter, typeFilter, categoryFilter, search, showToast]);

  useEffect(() => {
    fetchLedger();
  }, [fetchLedger]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(EXPENSE_CATEGORIES);
    entries.forEach((e) => {
      if (e.category) set.add(e.category);
    });
    return Array.from(set);
  }, [entries]);

  const openCreateModal = (type: "INCOME" | "EXPENSE") => {
    setEditingId(null);
    setEntryType(type);
    setUseCustomCategory(false);
    setCustomCategory("");
    setCategoryPreset(type === "EXPENSE" ? "Rent" : "Other Income");
    setDescription("");
    setVendorOrPayer("");
    setAmount("");
    setCurrency("GHS");
    setMethod("BANK_TRANSFER");
    setReference("");
    setEntryDate(new Date().toISOString().slice(0, 10));
    setNotes("");
    setAttachments([]);
    setFormErrors({});
    setModalOpen(true);
  };

  const openEditModal = (row: LedgerRow) => {
    setEditingId(row.id);
    setEntryType(row.entryType);
    const list = row.entryType === "EXPENSE" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
    if (list.includes(row.category)) {
      setUseCustomCategory(false);
      setCategoryPreset(row.category);
      setCustomCategory("");
    } else {
      setUseCustomCategory(true);
      setCategoryPreset(list[list.length - 1]);
      setCustomCategory(row.category);
    }
    setDescription(row.description);
    setVendorOrPayer(row.vendorOrPayer || "");
    setAmount(String(row.amount));
    setCurrency(row.currency);
    setMethod(row.method || "BANK_TRANSFER");
    setReference(row.reference || "");
    setEntryDate(row.entryDate ? row.entryDate.slice(0, 10) : new Date().toISOString().slice(0, 10));
    setNotes(row.notes || "");
    setAttachments(Array.isArray(row.attachments) ? row.attachments : []);
    setFormErrors({});
    setModalOpen(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingFile(true);
      const session = getAdminSession();
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload?scope=finance", {
        method: "POST",
        headers: session?.token ? { Authorization: `Bearer ${session.token}` } : undefined,
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Upload failed.");
      }
      setAttachments((prev) => [...prev, { name: file.name, url: json.url }]);
      showToast(`Attached ${file.name}`);
    } catch (err: any) {
      showToast(err?.message || "Failed to upload attachment.", "error");
    } finally {
      setUploadingFile(false);
      e.target.value = "";
    }
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const finalCategory = (useCustomCategory ? customCategory : categoryPreset).trim();
    const numericAmount = Number(amount);

    if (!finalCategory) errs.category = "Category is required";
    if (!description.trim()) errs.description = "Description is required";
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      errs.amount = "Amount must be greater than 0";
    }
    if (!entryDate) errs.entryDate = "Date is required";

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    try {
      setSaving(true);
      const payload = {
        entryType,
        category: finalCategory,
        description: description.trim(),
        vendorOrPayer: vendorOrPayer.trim() || undefined,
        amount: numericAmount,
        currency,
        method,
        reference: reference.trim() || undefined,
        entryDate,
        notes: notes.trim() || undefined,
        attachments,
      };

      if (editingId) {
        await adminApi.patch(`/finance/entries/${editingId}`, payload);
        showToast("Finance entry updated.");
      } else {
        await adminApi.post("/finance/entries", payload);
        showToast(`${entryType === "EXPENSE" ? "Expense" : "Income"} recorded.`);
      }
      setModalOpen(false);
      await fetchLedger();
    } catch (err: any) {
      showToast(err?.message || "Failed to save finance entry.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleVoidEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget || !voidReason.trim()) return;
    try {
      setVoidSaving(true);
      await adminApi.post(`/finance/entries/${voidTarget.id}/void`, {
        reason: voidReason.trim(),
      });
      showToast("Entry voided.");
      setVoidTarget(null);
      setVoidReason("");
      await fetchLedger();
    } catch (err: any) {
      showToast(err?.message || "Failed to void entry.", "error");
    } finally {
      setVoidSaving(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const session = getAdminSession();
      const params = new URLSearchParams();
      if (month && month !== "ALL") params.set("month", month);
      if (currencyFilter !== "ALL") params.set("currency", currencyFilter);
      if (typeFilter !== "ALL") params.set("type", typeFilter);

      const res = await fetch(`${ADMIN_CONFIG.apiUrl}/finance/export/csv?${params.toString()}`, {
        headers: session?.token ? { Authorization: `Bearer ${session.token}` } : undefined,
        credentials: "include",
      });
      if (!res.ok) throw new Error("Export failed.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dellics-finance-${month || "all"}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("CSV exported.");
    } catch (err: any) {
      showToast(err?.message || "Failed to export CSV.", "error");
    }
  };

  const categoryPresets = entryType === "EXPENSE" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  return (
    <RoleGuard permission="finance.view" moduleName="Finance & Accounting">
      <div className="space-y-6 pb-12">
        {toast && (
          <div
            className={`fixed top-5 right-5 z-[90] flex items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-medium shadow-xl border ${
              toast.type === "error"
                ? "bg-red-950 text-red-100 border-red-800"
                : "bg-emerald-950 text-emerald-100 border-emerald-800"
            }`}
          >
            {toast.type === "error" ? (
              <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            )}
            <span>{toast.msg}</span>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Finance &amp; Accounting
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Unified ledger of website payments, invoice/receipt payments, manual income, and expenses — zero double counting.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {canExport && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                <Download className="h-4 w-4" />
                Export CSV
              </button>
            )}
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => openCreateModal("INCOME")}
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 transition"
                >
                  <Plus className="h-4 w-4" />
                  Add Other Income
                </button>
                <button
                  type="button"
                  onClick={() => openCreateModal("EXPENSE")}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 transition"
                >
                  <Plus className="h-4 w-4" />
                  Add Expense
                </button>
              </>
            )}
          </div>
        </div>

        {/* Monthly Report Summary per Currency */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {reportByCurrency.length === 0 ? (
            <div className="col-span-full rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              No financial activity recorded for this filter.
            </div>
          ) : (
            reportByCurrency.map((rep) => (
              <div
                key={rep.currency}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    <DollarSign className="h-3.5 w-3.5" />
                    {rep.currency} Summary ({month === "ALL" ? "All Time" : month})
                  </span>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                      rep.netProfit >= 0
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-red-50 text-red-700"
                    }`}
                  >
                    Net: {fmtMoney(rep.netProfit, rep.currency)}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div>
                    <div className="flex items-center gap-1 text-xs text-slate-500">
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                      Money In
                    </div>
                    <div className="mt-1 text-sm font-bold text-slate-900">
                      {fmtMoney(rep.moneyIn, rep.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-1 text-xs text-slate-500">
                      <TrendingDown className="h-3.5 w-3.5 text-red-600" />
                      Money Out
                    </div>
                    <div className="mt-1 text-sm font-bold text-slate-900">
                      {fmtMoney(rep.moneyOut, rep.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-1 text-xs text-slate-500">
                      <Receipt className="h-3.5 w-3.5 text-amber-600" />
                      Outstanding
                    </div>
                    <div className="mt-1 text-sm font-bold text-amber-700">
                      {fmtMoney(rep.outstandingInvoices, rep.currency)}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Filters */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Month</label>
              <div className="flex gap-1.5">
                <input
                  type="month"
                  value={month === "ALL" ? "" : month}
                  onChange={(e) => setMonth(e.target.value || "ALL")}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800"
                />
                {month !== "ALL" && (
                  <button
                    type="button"
                    onClick={() => setMonth("ALL")}
                    className="rounded-lg border border-slate-200 px-2 text-xs text-slate-600 hover:bg-slate-50"
                    title="Show all months"
                  >
                    All
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Currency</label>
              <select
                value={currencyFilter}
                onChange={(e) => setCurrencyFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 bg-white"
              >
                <option value="ALL">All currencies</option>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Direction</label>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 bg-white"
              >
                <option value="ALL">Money In &amp; Out</option>
                <option value="INCOME">Money In only</option>
                <option value="EXPENSE">Money Out only</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Category</label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 bg-white"
              >
                <option value="ALL">All categories</option>
                {availableCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-500 mb-1">Search</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Vendor, payer, description, reference..."
                    className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-sm text-slate-800"
                  />
                </div>
                <button
                  type="button"
                  onClick={fetchLedger}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-600 hover:bg-slate-50"
                  title="Refresh"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Ledger Table */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type / Category</th>
                  <th className="px-4 py-3">Description &amp; Party</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Method / Ref</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      Loading finance ledger...
                    </td>
                  </tr>
                ) : entries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      No matching finance entries found.
                    </td>
                  </tr>
                ) : (
                  entries.map((row) => {
                    const isVoid = row.status === "VOID";
                    return (
                      <tr key={`${row.origin}-${row.id}`} className={isVoid ? "bg-slate-50 opacity-60" : "hover:bg-slate-50/70"}>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                          {new Date(row.entryDate).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                                row.entryType === "INCOME"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-red-50 text-red-700"
                              }`}
                            >
                              {row.entryType === "INCOME" ? "IN" : "OUT"}
                            </span>
                            <span className="font-medium text-slate-800">{row.category}</span>
                          </div>
                          {isVoid && (
                            <div className="text-xs text-red-600 mt-0.5">
                              VOID: {row.voidReason || "Voided"}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 max-w-xs">
                          <div className="font-medium text-slate-900 truncate">{row.description}</div>
                          {row.vendorOrPayer && (
                            <div className="text-xs text-slate-500 truncate">{row.vendorOrPayer}</div>
                          )}
                          {row.attachments && row.attachments.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {row.attachments.map((att, idx) => (
                                <a
                                  key={idx}
                                  href={att.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700 hover:bg-slate-200"
                                >
                                  <FileText className="h-3 w-3" />
                                  {att.name}
                                </a>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              row.source === "WEBSITE"
                                ? "bg-blue-50 text-blue-700"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {row.locked && <Lock className="h-3 w-3" />}
                            {row.sourceLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">
                          <div>{row.method}</div>
                          {row.reference && <div className="text-slate-400">{row.reference}</div>}
                        </td>
                        <td
                          className={`px-4 py-3 whitespace-nowrap text-right font-semibold ${
                            isVoid
                              ? "line-through text-slate-400"
                              : row.entryType === "INCOME"
                              ? "text-emerald-700"
                              : "text-red-700"
                          }`}
                        >
                          {row.entryType === "INCOME" ? "+" : "-"}
                          {fmtMoney(row.amount, row.currency)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-right">
                          {row.locked ? (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-400" title="Auto-synced record (locked)">
                              <Lock className="h-3.5 w-3.5" />
                              Locked
                            </span>
                          ) : canManage && !isVoid ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(row)}
                                className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
                                title="Edit entry"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setVoidTarget(row);
                                  setVoidReason("");
                                }}
                                className="rounded p-1.5 text-red-600 hover:bg-red-50"
                                title="Void entry"
                              >
                                <Ban className="h-4 w-4" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add / Edit Finance Entry Modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
            <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900">
                  {editingId
                    ? `Edit ${entryType === "EXPENSE" ? "Expense" : "Income"}`
                    : entryType === "EXPENSE"
                    ? "Record Manual Expense"
                    : "Record Manual Other Income"}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {Object.keys(formErrors).length > 0 && (
                <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                  Please fill in the highlighted fields below.
                </div>
              )}

              <form onSubmit={handleSaveEntry} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category *
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {categoryPresets.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setUseCustomCategory(false);
                          setCategoryPreset(cat);
                        }}
                        className={`rounded-full px-3 py-1 text-xs font-medium border transition ${
                          !useCustomCategory && categoryPreset === cat
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setUseCustomCategory(true)}
                      className={`rounded-full px-3 py-1 text-xs font-medium border transition ${
                        useCustomCategory
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      + Custom category
                    </button>
                  </div>
                  {useCustomCategory && (
                    <input
                      type="text"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder="Type custom category (e.g. Office Equipment)"
                      className={`w-full rounded-lg border px-3 py-2 text-sm ${
                        formErrors.category ? "border-red-500" : "border-slate-200"
                      }`}
                    />
                  )}
                  {formErrors.category && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.category}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Description *
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={
                      entryType === "EXPENSE"
                        ? "e.g. Community 25 office rent — Q1"
                        : "e.g. Walk-in consultation fee"
                    }
                    className={`w-full rounded-lg border px-3 py-2 text-sm ${
                      formErrors.description ? "border-red-500" : "border-slate-200"
                    }`}
                  />
                  {formErrors.description && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.description}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {entryType === "EXPENSE" ? "Vendor / Payee" : "Payer / Client"}
                    </label>
                    <input
                      type="text"
                      value={vendorOrPayer}
                      onChange={(e) => setVendorOrPayer(e.target.value)}
                      placeholder={entryType === "EXPENSE" ? "e.g. Amadeus Ghana" : "e.g. Kwame Mensah"}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Date *
                    </label>
                    <input
                      type="date"
                      value={entryDate}
                      onChange={(e) => setEntryDate(e.target.value)}
                      className={`w-full rounded-lg border px-3 py-2 text-sm ${
                        formErrors.entryDate ? "border-red-500" : "border-slate-200"
                      }`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Currency
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Amount *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                      className={`w-full rounded-lg border px-3 py-2 text-sm ${
                        formErrors.amount ? "border-red-500" : "border-slate-200"
                      }`}
                    />
                    {formErrors.amount && (
                      <p className="mt-1 text-xs text-red-600">{formErrors.amount}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Payment Method
                    </label>
                    <select
                      value={method}
                      onChange={(e) => setMethod(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
                    >
                      {METHODS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reference
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="e.g. MoMo TXN ID, bank slip, receipt no."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional internal notes for accountant"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Receipt / Supporting Document (PNG, JPG, WEBP, PDF — max 5 MB)
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                    <Upload className="h-4 w-4" />
                    {uploadingFile ? "Uploading..." : "Upload file"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      className="hidden"
                      disabled={uploadingFile}
                      onChange={handleFileUpload}
                    />
                  </label>
                  {attachments.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {attachments.map((att, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          {att.name}
                          <button
                            type="button"
                            onClick={() =>
                              setAttachments((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-slate-400 hover:text-red-600"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {saving ? "Saving..." : editingId ? "Save Changes" : "Save Entry"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Void Entry Modal */}
        {voidTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
              <h3 className="text-lg font-bold text-slate-900">Void Finance Entry</h3>
              <p className="mt-1 text-sm text-slate-600">
                Voiding <strong>{voidTarget.description}</strong> ({fmtMoney(voidTarget.amount, voidTarget.currency)}) keeps an audit trail instead of deleting it.
              </p>
              <form onSubmit={handleVoidEntry} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reason for voiding *
                  </label>
                  <input
                    type="text"
                    required
                    value={voidReason}
                    onChange={(e) => setVoidReason(e.target.value)}
                    placeholder="e.g. Duplicate entry / entered in error"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setVoidTarget(null)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={voidSaving || !voidReason.trim()}
                    className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {voidSaving ? "Voiding..." : "Confirm Void"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </RoleGuard>
  );
}
