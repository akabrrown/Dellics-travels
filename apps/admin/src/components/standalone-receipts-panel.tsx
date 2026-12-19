"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Search,
  Download,
  Mail,
  Ban,
  Eye,
  X,
  Upload,
  FileText,
  Plane,
  Trash2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { DELLICS_SHARED } from "@dellics/config";
import { adminApi } from "@/lib/api";
import { ADMIN_CONFIG } from "@/lib/config";
import { getAdminSession } from "@/lib/auth";
import { useRole } from "@/lib/roles";

export interface StandaloneReceiptItem {
  id?: string;
  itemType: string;
  description: string;
  passengerName?: string;
  quantity: number;
  unitPrice: number;
  lineTotal?: number;
  airline?: string;
  route?: string;
  travelDate?: string;
  ticketNumber?: string;
}

export interface StandaloneReceipt {
  id: string;
  receiptNumber: string;
  status: "PAID" | "VOID";
  receiptDate: string;
  customerId?: string | null;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  customerAddress?: string | null;
  partnerId?: string | null;
  partnerName?: string | null;
  bookingReference?: string | null;
  ticketNumbers?: string | null;
  currency: string;
  subtotal: number;
  discountAmount: number;
  taxLines?: { name: string; rate: number; amount?: number }[];
  taxTotal: number;
  amountPaid: number;
  paymentMethod: string;
  paymentReference?: string | null;
  notes?: string | null;
  attachments?: { name: string; url: string }[];
  source: string;
  sourceLabel: string;
  createdBy?: string | null;
  voidReason?: string | null;
  items: StandaloneReceiptItem[];
}

interface PartnerOption {
  id: string;
  name: string;
  isActive?: boolean;
}

interface CustomerOption {
  id: string;
  name: string;
  email: string;
  phone?: string;
}

const ITEM_TYPES = [
  { value: "FLIGHT", label: "Flight" },
  { value: "HOTEL", label: "Hotel" },
  { value: "TOUR", label: "Tour" },
  { value: "VISA_SERVICE", label: "Visa Service" },
  { value: "SERVICE_FEE", label: "Service Fee" },
  { value: "OTHER", label: "Other" },
];

const PAYMENT_METHODS = [
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "MOMO", label: "Mobile Money (MoMo)" },
  { value: "CASH", label: "Cash" },
  { value: "CARD", label: "Card" },
];

function fmtMoney(currency: string, amount: number) {
  return `${currency} ${Number(amount || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function StandaloneReceiptsPanel({
  createSignal,
}: {
  createSignal: number;
}) {
  const { checkPermission } = useRole();
  const canCreate = checkPermission("invoices.record_payment") || checkPermission("invoices.manage");
  const canEmail = checkPermission("invoices.email");
  const canVoid = checkPermission("invoices.void");

  const [receipts, setReceipts] = useState<StandaloneReceipt[]>([]);
  const [partners, setPartners] = useState<PartnerOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [receiptDate, setReceiptDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [bookingReference, setBookingReference] = useState("");
  const [ticketNumbers, setTicketNumbers] = useState("");
  const [currency, setCurrency] = useState("GHS");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [taxLines, setTaxLines] = useState<{ name: string; rate: number }[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("MOMO");
  const [paymentReference, setPaymentReference] = useState("");
  const [notes, setNotes] = useState("");
  const [attachments, setAttachments] = useState<{ name: string; url: string }[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [items, setItems] = useState<StandaloneReceiptItem[]>([
    {
      itemType: "FLIGHT",
      description: "",
      passengerName: "",
      quantity: 1,
      unitPrice: 0,
      airline: "",
      route: "",
      travelDate: "",
      ticketNumber: "",
    },
  ]);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Detail / Void modal state
  const [viewTarget, setViewTarget] = useState<StandaloneReceipt | null>(null);
  const [voidTarget, setVoidTarget] = useState<StandaloneReceipt | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidSaving, setVoidSaving] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);

  const showToast = useCallback((msg: string, type: "success" | "error" = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());

      const [rctRes, partnerRes, custRes] = await Promise.allSettled([
        adminApi.get<{ status: string; data: StandaloneReceipt[] }>(
          `/receipts?${params.toString()}`,
        ),
        adminApi.get<{ status: string; data: PartnerOption[] }>("/partners?activeOnly=true"),
        adminApi.get<{ status: string; data: CustomerOption[] }>("/crm/customers"),
      ]);

      if (rctRes.status === "fulfilled") {
        setReceipts(rctRes.value.data || []);
      }
      if (partnerRes.status === "fulfilled") {
        setPartners(partnerRes.value.data || []);
      }
      if (custRes.status === "fulfilled") {
        setCustomers(custRes.value.data || []);
      }
    } catch (err: any) {
      showToast(err?.message || "Failed to load standalone receipts.", "error");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, showToast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const openCreateModal = useCallback(() => {
    setReceiptDate(new Date().toISOString().slice(0, 10));
    setCustomerId("");
    setCustomerName("");
    setCustomerEmail("");
    setCustomerPhone("");
    setCustomerAddress("");
    setPartnerId("");
    setBookingReference("");
    setTicketNumbers("");
    setCurrency("GHS");
    setDiscountAmount("0");
    setTaxLines([]);
    setPaymentMethod("MOMO");
    setPaymentReference("");
    setNotes("");
    setAttachments([]);
    setItems([
      {
        itemType: "FLIGHT",
        description: "",
        passengerName: "",
        quantity: 1,
        unitPrice: 0,
        airline: "",
        route: "",
        travelDate: "",
        ticketNumber: "",
      },
    ]);
    setErrors({});
    setCreateOpen(true);
  }, []);

  useEffect(() => {
    if (createSignal > 0) {
      openCreateModal();
    }
  }, [createSignal, openCreateModal]);

  const handleCustomerPick = (id: string) => {
    setCustomerId(id);
    const found = customers.find((c) => c.id === id);
    if (found) {
      setCustomerName(found.name);
      setCustomerEmail(found.email || "");
      setCustomerPhone(found.phone || "");
    }
  };

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.quantity || 1) * Number(item.unitPrice || 0),
    0,
  );
  const discount = Math.max(0, Number(discountAmount || 0));
  const taxable = Math.max(0, subtotal - discount);
  const taxTotal = taxLines.reduce(
    (sum, t) => sum + (taxable * Number(t.rate || 0)) / 100,
    0,
  );
  const totalPaid = Math.max(0, taxable + taxTotal);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingFile(true);
      const session = getAdminSession();
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload?scope=receipts", {
        method: "POST",
        headers: session?.token ? { Authorization: `Bearer ${session.token}` } : undefined,
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Upload failed");
      setAttachments((prev) => [...prev, { name: file.name, url: json.url }]);
      showToast(`Attached ${file.name}`);
    } catch (err: any) {
      showToast(err?.message || "Failed to upload file.", "error");
    } finally {
      setUploadingFile(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!customerName.trim()) errs.customerName = "Customer name is required";
    if (items.length === 0) errs.items = "Add at least one item";
    items.forEach((it, idx) => {
      if (!it.description.trim()) errs[`item_desc_${idx}`] = "Description required";
      if (!it.unitPrice || Number(it.unitPrice) <= 0) errs[`item_price_${idx}`] = "Price > 0 required";
    });
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    try {
      setSaving(true);
      const res = await adminApi.post<{ status: string; data: StandaloneReceipt }>("/receipts", {
        receiptDate,
        customerId: customerId || undefined,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        customerAddress: customerAddress.trim() || undefined,
        partnerId: partnerId || undefined,
        bookingReference: bookingReference.trim() || undefined,
        ticketNumbers: ticketNumbers.trim() || undefined,
        currency,
        discountAmount: discount,
        taxLines: taxLines.filter((t) => t.name.trim()),
        items: items.map((it) => ({
          itemType: it.itemType,
          description: it.description.trim(),
          passengerName: it.passengerName?.trim() || undefined,
          quantity: Math.max(1, Math.round(Number(it.quantity || 1))),
          unitPrice: Number(it.unitPrice),
          airline: it.airline?.trim() || undefined,
          route: it.route?.trim() || undefined,
          travelDate: it.travelDate?.trim() || undefined,
          ticketNumber: it.ticketNumber?.trim() || undefined,
        })),
        paymentMethod,
        paymentReference: paymentReference.trim() || undefined,
        notes: notes.trim() || undefined,
        attachments,
      });
      showToast(`Receipt ${res.data.receiptNumber} created (PAID).`);
      setCreateOpen(false);
      await fetchAll();
    } catch (err: any) {
      showToast(err?.message || "Failed to create receipt.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async (rct: StandaloneReceipt) => {
    try {
      const session = getAdminSession();
      const res = await fetch(`${ADMIN_CONFIG.apiUrl}/receipts/${rct.id}/pdf`, {
        headers: session?.token ? { Authorization: `Bearer ${session.token}` } : undefined,
        credentials: "include",
      });
      if (!res.ok) throw new Error("PDF generation failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${rct.receiptNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      showToast(err?.message || "Failed to download PDF.", "error");
    }
  };

  const handleSendEmail = async (rct: StandaloneReceipt) => {
    try {
      setSendingId(rct.id);
      const res = await adminApi.post<{ status: string; sent: boolean; message: string }>(
        `/receipts/${rct.id}/send`,
        {},
      );
      if (res.sent) {
        showToast(res.message);
      } else {
        showToast(res.message, "error");
      }
    } catch (err: any) {
      showToast(err?.message || "Failed to send receipt email.", "error");
    } finally {
      setSendingId(null);
    }
  };

  const handleVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget || !voidReason.trim()) return;
    try {
      setVoidSaving(true);
      await adminApi.post(`/receipts/${voidTarget.id}/void`, { reason: voidReason.trim() });
      showToast(`Receipt ${voidTarget.receiptNumber} voided.`);
      setVoidTarget(null);
      setVoidReason("");
      if (viewTarget?.id === voidTarget.id) setViewTarget(null);
      await fetchAll();
    } catch (err: any) {
      showToast(err?.message || "Failed to void receipt.", "error");
    } finally {
      setVoidSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`fixed top-5 right-5 z-[90] flex items-center gap-2 px-4 py-3 rounded-2xl shadow-lg text-xs font-bold max-w-md ${
            toast.type === "error" ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"
          }`}
        >
          {toast.type === "error" ? <AlertCircle className="size-4" /> : <CheckCircle2 className="size-4" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-md">
            <Search className="size-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search receipt no., customer, PNR, reference..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="PAID">Paid</option>
            <option value="VOID">Void</option>
          </select>
          <button
            type="button"
            onClick={fetchAll}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50"
            title="Refresh"
          >
            <RefreshCw className={`size-4 text-slate-600 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs"
          >
            <Plus className="size-4" />
            <span>New receipt</span>
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Receipt No.</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Method &amp; Ref</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Amount Paid</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    Loading standalone receipts...
                  </td>
                </tr>
              ) : receipts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    No standalone receipts yet. Click &quot;New receipt&quot; for customers paying straight away.
                  </td>
                </tr>
              ) : (
                receipts.map((rct) => (
                  <tr key={rct.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-bold text-[#0A0060] whitespace-nowrap">
                      {rct.receiptNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{rct.customerName}</div>
                      {rct.customerEmail && (
                        <div className="text-[11px] text-slate-500">{rct.customerEmail}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                        {rct.sourceLabel}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <div>{rct.paymentMethod}</div>
                      {rct.paymentReference && (
                        <div className="text-[11px] text-slate-400">{rct.paymentReference}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {new Date(rct.receiptDate).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700 whitespace-nowrap">
                      {fmtMoney(rct.currency, rct.amountPaid)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          rct.status === "PAID"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-zinc-200 text-zinc-600 line-through"
                        }`}
                      >
                        {rct.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewTarget(rct)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
                          title="View receipt"
                        >
                          <Eye className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(rct)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
                          title="Download PDF"
                        >
                          <Download className="size-4" />
                        </button>
                        {canEmail && rct.customerEmail && rct.status === "PAID" && (
                          <button
                            type="button"
                            disabled={sendingId === rct.id}
                            onClick={() => handleSendEmail(rct)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-blue-700 disabled:opacity-50"
                            title="Email receipt"
                          >
                            <Mail className="size-4" />
                          </button>
                        )}
                        {canVoid && rct.status === "PAID" && (
                          <button
                            type="button"
                            onClick={() => {
                              setVoidTarget(rct);
                              setVoidReason("");
                            }}
                            className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600"
                            title="Void receipt"
                          >
                            <Ban className="size-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Receipt Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#0A0060]">New Standalone Receipt</h2>
                <p className="text-xs text-slate-500">
                  For walk-in, phone, or WhatsApp customers paying immediately (stamped PAID).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="size-5 text-slate-500" />
              </button>
            </div>

            {Object.keys(errors).length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                Please fill in the highlighted required fields.
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Customer & Payment Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Existing Customer (Optional)
                  </label>
                  <select
                    value={customerId}
                    onChange={(e) => handleCustomerPick(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                  >
                    <option value="">-- Type manually below --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.email})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className={`w-full rounded-xl border px-3 py-2 text-xs ${
                      errors.customerName ? "border-rose-500" : "border-slate-200"
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Customer Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                  <input
                    type="text"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Travel Partner (Optional)
                  </label>
                  <select
                    value={partnerId}
                    onChange={(e) => setPartnerId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                  >
                    <option value="">-- None --</option>
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Receipt Date
                  </label>
                  <input
                    type="date"
                    value={receiptDate}
                    onChange={(e) => setReceiptDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Reference
                  </label>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="e.g. MoMo TXN / POS slip"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                  >
                    {["GHS", "USD", "GBP", "EUR"].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PNR / Booking Ref
                  </label>
                  <input
                    type="text"
                    value={bookingReference}
                    onChange={(e) => setBookingReference(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ticket Number(s)
                  </label>
                  <input
                    type="text"
                    value={ticketNumbers}
                    onChange={(e) => setTicketNumbers(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-2 border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase text-slate-700">Line Items</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        {
                          itemType: "SERVICE_FEE",
                          description: "",
                          passengerName: "",
                          quantity: 1,
                          unitPrice: 0,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#0A0060]"
                  >
                    <Plus className="size-3.5" /> Add item
                  </button>
                </div>

                {items.map((item, idx) => (
                  <div key={idx} className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/50">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Type</label>
                        <select
                          value={item.itemType}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, itemType: e.target.value } : it)),
                            )
                          }
                          className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs bg-white"
                        >
                          {ITEM_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Description *
                        </label>
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, description: e.target.value } : it)),
                            )
                          }
                          className={`w-full rounded-lg border px-2 py-1.5 text-xs ${
                            errors[`item_desc_${idx}`] ? "border-rose-500" : "border-slate-200"
                          }`}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Passenger
                        </label>
                        <input
                          type="text"
                          value={item.passengerName || ""}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, passengerName: e.target.value } : it)),
                            )
                          }
                          className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Qty</label>
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, quantity: Math.max(1, Number(e.target.value) || 1) } : it,
                              ),
                            )
                          }
                          className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Unit Price ({currency}) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unitPrice || ""}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, unitPrice: Math.max(0, Number(e.target.value) || 0) } : it,
                              ),
                            )
                          }
                          className={`w-full rounded-lg border px-2 py-1.5 text-xs ${
                            errors[`item_price_${idx}`] ? "border-rose-500" : "border-slate-200"
                          }`}
                        />
                      </div>
                      <div className="sm:col-span-1 flex items-center justify-end">
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                            title="Remove this line"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {item.itemType === "FLIGHT" && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                        <input
                          type="text"
                          placeholder="Airline"
                          value={item.airline || ""}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, airline: e.target.value } : it)),
                            )
                          }
                          className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Route (e.g. ACC-LHR)"
                          value={item.route || ""}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, route: e.target.value } : it)),
                            )
                          }
                          className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Travel Date"
                          value={item.travelDate || ""}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, travelDate: e.target.value } : it)),
                            )
                          }
                          className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Ticket No."
                          value={item.ticketNumber || ""}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, ticketNumber: e.target.value } : it)),
                            )
                          }
                          className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] bg-white"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Discount, Taxes, Notes, Attachments */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 pt-4">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Discount ({currency})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Attachments (PNG, JPG, WEBP, PDF — max 5 MB)
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                      <Upload className="size-4" />
                      {uploadingFile ? "Uploading..." : "Attach supporting file"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        className="hidden"
                        disabled={uploadingFile}
                        onChange={handleUpload}
                      />
                    </label>
                    {attachments.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {attachments.map((att, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px]"
                          >
                            <FileText className="size-3" />
                            {att.name}
                            <button
                              type="button"
                              onClick={() =>
                                setAttachments((prev) => prev.filter((_, i) => i !== idx))
                              }
                            >
                              <X className="size-3 text-slate-500" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs self-start">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Subtotal</span>
                    <span className="font-semibold">{fmtMoney(currency, subtotal)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-rose-700">
                      <span>Discount</span>
                      <span>-{fmtMoney(currency, discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center pt-1">
                    <button
                      type="button"
                      onClick={() => setTaxLines((prev) => [...prev, { name: "VAT", rate: 0 }])}
                      className="text-[11px] font-bold text-[#0A0060] hover:underline"
                    >
                      + Add tax line
                    </button>
                  </div>
                  {taxLines.map((t, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={t.name}
                        onChange={(e) =>
                          setTaxLines((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                          )
                        }
                        placeholder="Tax name"
                        className="flex-1 rounded border border-slate-200 px-2 py-1 text-[11px] bg-white"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={t.rate}
                        onChange={(e) =>
                          setTaxLines((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, rate: Math.max(0, Number(e.target.value) || 0) } : x,
                            ),
                          )
                        }
                        className="w-16 rounded border border-slate-200 px-2 py-1 text-[11px] bg-white"
                      />
                      <span>%</span>
                      <button
                        type="button"
                        onClick={() => setTaxLines((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <X className="size-3.5 text-slate-400" />
                      </button>
                    </div>
                  ))}
                  <div className="border-t border-slate-200 pt-2 flex justify-between text-sm font-bold text-emerald-700">
                    <span>Amount Paid (PAID)</span>
                    <span>{fmtMoney(currency, totalPaid)}</span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-emerald-700 hover:bg-emerald-800 px-5 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Issue Receipt (PAID)"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Receipt Modal */}
      {viewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <img
                  src="/logo.jpeg"
                  alt="Dellics Travels"
                  className="h-12 w-12 rounded-lg object-contain border border-slate-100"
                />
                <div>
                  <h2 className="text-lg font-bold text-[#0A0060]">Dellics Travels</h2>
                  <p className="text-[11px] text-slate-500">{DELLICS_SHARED.hq.address}</p>
                  <p className="text-[11px] text-slate-500">
                    {DELLICS_SHARED.hq.postalAddress} • {DELLICS_SHARED.phones.primary} •{" "}
                    {DELLICS_SHARED.emails.travelsInfo}
                  </p>
                </div>
              </div>
              <div className="text-right space-y-1">
                <div className="text-sm font-bold text-slate-900">{viewTarget.receiptNumber}</div>
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    viewTarget.status === "PAID"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {viewTarget.status}
                </span>
                <div className="text-[11px] text-slate-500">
                  {new Date(viewTarget.receiptDate).toLocaleDateString()}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl bg-slate-50 p-3 space-y-1">
                <div className="font-bold text-slate-500 uppercase text-[10px]">Received From</div>
                <div className="font-bold text-slate-900">{viewTarget.customerName}</div>
                {viewTarget.customerEmail && <div>{viewTarget.customerEmail}</div>}
                {viewTarget.customerPhone && <div>{viewTarget.customerPhone}</div>}
                {viewTarget.customerAddress && <div>{viewTarget.customerAddress}</div>}
              </div>
              <div className="rounded-xl bg-slate-50 p-3 space-y-1">
                <div className="font-bold text-slate-500 uppercase text-[10px]">Payment &amp; Source</div>
                <div>Method: <strong>{viewTarget.paymentMethod}</strong></div>
                {viewTarget.paymentReference && <div>Reference: {viewTarget.paymentReference}</div>}
                {viewTarget.partnerName && <div>Partner: {viewTarget.partnerName}</div>}
                {viewTarget.bookingReference && <div>PNR: {viewTarget.bookingReference}</div>}
                <div>Source: <strong>{viewTarget.sourceLabel}</strong></div>
              </div>
            </div>

            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left font-bold text-slate-500">
                <tr>
                  <th className="px-3 py-2">Description</th>
                  <th className="px-3 py-2">Qty</th>
                  <th className="px-3 py-2 text-right">Unit Price</th>
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {viewTarget.items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-900">{it.description}</div>
                      {it.passengerName && (
                        <div className="text-[11px] text-slate-500">Passenger: {it.passengerName}</div>
                      )}
                      {(it.airline || it.route || it.travelDate) && (
                        <div className="text-[11px] text-slate-500 flex items-center gap-1">
                          <Plane className="size-3" />
                          {[it.airline, it.route, it.travelDate].filter(Boolean).join(" • ")}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2">{it.quantity}</td>
                    <td className="px-3 py-2 text-right">{fmtMoney(viewTarget.currency, it.unitPrice)}</td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {fmtMoney(viewTarget.currency, it.lineTotal ?? it.quantity * it.unitPrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-center justify-between text-sm font-bold text-emerald-900">
              <span>Amount Paid ({viewTarget.status})</span>
              <span>{fmtMoney(viewTarget.currency, viewTarget.amountPaid)}</span>
            </div>

            {viewTarget.attachments && viewTarget.attachments.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-700">Attachments</div>
                <div className="flex flex-wrap gap-2">
                  {viewTarget.attachments.map((att, idx) => (
                    <a
                      key={idx}
                      href={att.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-800 hover:bg-slate-200"
                    >
                      <FileText className="size-3.5" />
                      {att.name}
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => handleDownloadPdf(viewTarget)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Download className="size-4" /> Download PDF
              </button>
              {canEmail && viewTarget.customerEmail && viewTarget.status === "PAID" && (
                <button
                  type="button"
                  onClick={() => handleSendEmail(viewTarget)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <Mail className="size-4" /> Email Receipt
                </button>
              )}
              {canVoid && viewTarget.status === "PAID" && (
                <button
                  type="button"
                  onClick={() => {
                    setVoidTarget(viewTarget);
                    setVoidReason("");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
                >
                  <Ban className="size-4" /> Void
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewTarget(null)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Void Receipt Modal */}
      {voidTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Void Receipt {voidTarget.receiptNumber}
            </h3>
            <p className="text-xs text-slate-600">
              Voiding keeps the receipt in the audit log instead of deleting it.
            </p>
            <form onSubmit={handleVoid} className="space-y-4">
              <input
                type="text"
                required
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Reason for voiding *"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setVoidTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={voidSaving || !voidReason.trim()}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  {voidSaving ? "Voiding..." : "Confirm Void"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
