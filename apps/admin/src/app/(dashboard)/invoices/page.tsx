"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Receipt,
  Plus,
  Search,
  Download,
  Mail,
  CreditCard,
  Edit3,
  Trash2,
  Ban,
  Eye,
  CheckCircle2,
  AlertCircle,
  X,
  Plane,
  Clock,
} from "lucide-react";
import { DELLICS_SHARED } from "@dellics/config";
import { adminApi } from "@/lib/api";
import { ADMIN_CONFIG } from "@/lib/config";
import { getAdminSession } from "@/lib/auth";
import { useRole } from "@/lib/roles";
import { RoleGuard } from "@/components/role-guard";
import { StandaloneReceiptsPanel } from "@/components/standalone-receipts-panel";

interface InvoiceItem {
  id?: string;
  itemType: string;
  description: string;
  passengerName: string;
  quantity: number;
  unitPrice: number;
  unitPriceText?: string;
  lineTotal?: number;
  airline?: string;
  route?: string;
  travelDate?: string;
  ticketNumber?: string;
}

interface TaxLine {
  name: string;
  rate: number;
  amount?: number;
}

interface InvoicePayment {
  id: string;
  paidAt: string;
  amount: number;
  method: string;
  reference: string;
  notes: string;
  recordedBy: string;
  balanceAfter?: number;
}

interface CurrencySummary {
  currency: string;
  totalInvoiced: number;
  totalReceived: number;
  totalOutstanding: number;
  overdueCount: number;
}

interface InvoiceActivity {
  id: string;
  action: string;
  actorEmail: string;
  targetEmail?: string | null;
  details?: Record<string, any>;
  createdAt: string;
}

interface ManualInvoice {
  id: string;
  invoiceNumber: string;
  status: string;
  storedStatus: string;
  percentPaid?: number;
  issueDate: string;
  dueDate: string;
  customerId: string | null;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string;
  customerAddress: string;
  partnerId: string | null;
  partnerName: string;
  bookingReference: string;
  ticketNumbers: string[];
  currency: string;
  subtotal: number;
  discountAmount: number;
  taxLines: TaxLine[];
  taxTotal: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  notes: string;
  voidReason: string;
  items: InvoiceItem[];
  payments: InvoicePayment[];
  activity?: InvoiceActivity[];
}

interface PartnerOption {
  id: string;
  name: string;
  type: string;
  types?: string[];
}

interface CustomerOption {
  id: string;
  name: string;
  email: string;
  phone?: string;
}

const STATUS_BADGES: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  SENT: "bg-blue-100 text-blue-800",
  PART_PAID: "bg-amber-100 text-amber-800",
  PAID: "bg-emerald-100 text-emerald-800",
  OVERDUE: "bg-rose-100 text-rose-800",
  VOID: "bg-zinc-200 text-zinc-600 line-through",
};

const ITEM_TYPES = [
  { value: "FLIGHT", label: "Flight" },
  { value: "HOTEL", label: "Hotel" },
  { value: "TOUR", label: "Tour" },
  { value: "VISA_SERVICE", label: "Visa Service" },
  { value: "SERVICE_FEE", label: "Service Fee" },
  { value: "OTHER", label: "Other" },
];

const ITEM_PLACEHOLDERS: Record<string, string> = {
  FLIGHT: "ACC -> LHR return, 12 Jan 2027, British Airways",
  HOTEL: "Hotel name, city, 3 nights from 12 Jan",
  TOUR: "Cape Coast & Kakum 2-day private tour",
  VISA_SERVICE: "UK Standard Visitor Visa advisory & filing",
  SERVICE_FEE: "Booking service fee",
  OTHER: "Describe travel service or fee",
};

const PAYMENT_METHODS = [
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "MOMO", label: "Mobile Money (MoMo)" },
  { value: "CASH", label: "Cash" },
  { value: "CARD", label: "Card" },
];

const QUICK_PARTNER_TYPES = [
  "GDS / Booking System",
  "Airline",
  "Hotel Supplier",
  "Tour Operator",
  "Transport / Transfers",
  "Insurance",
  "Visa Services",
  "Payment Provider",
  "eSIM / Connectivity",
  "Other",
];

function fmtMoney(currency: string, amount: number) {
  return `${currency} ${Number(amount || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function toCents(val: number | string): number {
  const n = Number(val);
  return Math.round((Number.isFinite(n) ? n : 0) * 100);
}

function formatActivityLabel(act: InvoiceActivity): string {
  switch (act.action) {
    case "INVOICE_CREATED":
      return `Created invoice (${act.details?.status || "DRAFT"})`;
    case "INVOICE_UPDATED":
      return "Updated invoice details";
    case "INVOICE_PAYMENT_RECORDED":
      return `Recorded payment of ${act.details?.paymentAmount ?? ""} via ${act.details?.method || ""}`;
    case "INVOICE_SENT":
      return `Emailed to ${act.targetEmail || "customer"}`;
    case "INVOICE_REMINDER_SENT":
      return `Sent balance reminder to ${act.targetEmail || "customer"}`;
    case "INVOICE_RECEIPT_DOWNLOADED":
      return `Downloaded payment receipt (${act.details?.amount ?? ""})`;
    case "INVOICE_VOIDED":
      return `Voided (${act.details?.reason || "No reason"})`;
    default:
      return act.action;
  }
}

export default function InvoicesPage() {
  const { checkPermission } = useRole();
  const canView = checkPermission("invoices.view");
  const canManage = checkPermission("invoices.manage");
  const canRecordPayment = checkPermission("invoices.record_payment");
  const canEmail = checkPermission("invoices.email");
  const canVoid = checkPermission("invoices.void");
  const canDeleteDraft = checkPermission("invoices.delete_draft");
  const canManagePartners = checkPermission("partners.manage");

  const [activeTab, setActiveTab] = useState<"INVOICES" | "RECEIPTS">("INVOICES");
  const [receiptCreateSignal, setReceiptCreateSignal] = useState(0);

  const [invoices, setInvoices] = useState<ManualInvoice[]>([]);
  const [summaryByCurrency, setSummaryByCurrency] = useState<CurrencySummary[]>([]);
  const [overdueCount, setOverdueCount] = useState(0);
  const [partners, setPartners] = useState<PartnerOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const [pageBannerError, setPageBannerError] = useState("");

  // Create / Edit Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<ManualInvoice | null>(null);
  const [saving, setSaving] = useState(false);
  const [issueDate, setIssueDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [bookingReference, setBookingReference] = useState("");
  const [ticketNumbersText, setTicketNumbersText] = useState("");
  const [currency, setCurrency] = useState("GHS");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [taxLines, setTaxLines] = useState<TaxLine[]>([]);
  const [items, setItems] = useState<InvoiceItem[]>([
    {
      itemType: "FLIGHT",
      description: "",
      passengerName: "",
      quantity: 1,
      unitPrice: 0,
      unitPriceText: "0.00",
      airline: "",
      route: "",
      travelDate: "",
      ticketNumber: "",
    },
  ]);
  const [notes, setNotes] = useState("");

  // Quick Add Partner inside Invoice Modal
  const [quickPartnerOpen, setQuickPartnerOpen] = useState(false);
  const [quickPartnerName, setQuickPartnerName] = useState("");
  const [quickPartnerType, setQuickPartnerType] = useState("GDS / Booking System");
  const [quickPartnerSaving, setQuickPartnerSaving] = useState(false);

  // Validation
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formBannerError, setFormBannerError] = useState("");
  const editorBodyRef = useRef<HTMLDivElement>(null);
  const dueDateRef = useRef<HTMLInputElement>(null);
  const customerNameRef = useRef<HTMLInputElement>(null);
  const customerEmailRef = useRef<HTMLInputElement>(null);

  // Detail / Payment / Void Modals
  const [viewTarget, setViewTarget] = useState<ManualInvoice | null>(null);
  const [viewEmailError, setViewEmailError] = useState("");
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);

  const [paymentTarget, setPaymentTarget] = useState<ManualInvoice | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("BANK_TRANSFER");
  const [payDate, setPayDate] = useState("");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [paySaving, setPaySaving] = useState(false);

  const [voidTarget, setVoidTarget] = useState<ManualInvoice | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidSaving, setVoidSaving] = useState(false);

  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 5000);
  };

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      const [invRes, partnerRes, custRes] = await Promise.allSettled([
        adminApi.get<{
          data: ManualInvoice[];
          summary?: { byCurrency: CurrencySummary[]; overdueCount: number };
        }>(
          `/invoices?status=${encodeURIComponent(statusFilter)}${
            search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ""
          }`
        ),
        adminApi.get<{ data: PartnerOption[] }>("/partners?activeOnly=true"),
        adminApi.get<{ data: CustomerOption[] }>("/crm/customers"),
      ]);
      if (invRes.status === "fulfilled") {
        setInvoices(invRes.value?.data || []);
        setSummaryByCurrency(invRes.value?.summary?.byCurrency || []);
        setOverdueCount(invRes.value?.summary?.overdueCount || 0);
      }
      if (partnerRes.status === "fulfilled") setPartners(partnerRes.value?.data || []);
      if (custRes.status === "fulfilled") setCustomers(custRes.value?.data || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const openCreate = () => {
    const today = new Date().toISOString().slice(0, 10);
    const due = new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10);
    setEditingInvoice(null);
    setIssueDate(today);
    setDueDate(due);
    setCustomerId("");
    setCustomerName("");
    setCustomerEmail("");
    setCustomerPhone("");
    setCustomerAddress("");
    setPartnerId("");
    setBookingReference("");
    setTicketNumbersText("");
    setCurrency("GHS");
    setDiscountAmount("0");
    setTaxLines([]);
    setItems([
      {
        itemType: "FLIGHT",
        description: "",
        passengerName: "",
        quantity: 1,
        unitPrice: 0,
        unitPriceText: "0.00",
        airline: "",
        route: "",
        travelDate: "",
        ticketNumber: "",
      },
    ]);
    setNotes("");
    setQuickPartnerOpen(false);
    setFieldErrors({});
    setFormBannerError("");
    setEditorOpen(true);
  };

  const openEdit = (inv: ManualInvoice) => {
    setEditingInvoice(inv);
    setIssueDate(new Date(inv.issueDate).toISOString().slice(0, 10));
    setDueDate(new Date(inv.dueDate).toISOString().slice(0, 10));
    setCustomerId(inv.customerId || "");
    setCustomerName(inv.customerName);
    setCustomerEmail(inv.customerEmail || "");
    setCustomerPhone(inv.customerPhone || "");
    setCustomerAddress(inv.customerAddress || "");
    setPartnerId(inv.partnerId || "");
    setBookingReference(inv.bookingReference || "");
    setTicketNumbersText((inv.ticketNumbers || []).join(", "));
    setCurrency(inv.currency);
    setDiscountAmount(String(inv.discountAmount || 0));
    setTaxLines((inv.taxLines || []).map((t) => ({ name: t.name, rate: t.rate })));
    setItems(
      inv.items.length > 0
        ? inv.items.map((it) => ({
            itemType: it.itemType,
            description: it.description,
            passengerName: it.passengerName || "",
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            unitPriceText: Number(it.unitPrice || 0).toFixed(2),
            airline: it.airline || "",
            route: it.route || "",
            travelDate: it.travelDate || "",
            ticketNumber: it.ticketNumber || "",
          }))
        : [
            {
              itemType: "FLIGHT",
              description: "",
              passengerName: "",
              quantity: 1,
              unitPrice: 0,
              unitPriceText: "0.00",
              airline: "",
              route: "",
              travelDate: "",
              ticketNumber: "",
            },
          ]
    );
    setNotes(inv.notes || "");
    setQuickPartnerOpen(false);
    setFieldErrors({});
    setFormBannerError("");
    setEditorOpen(true);
  };

  const openView = async (inv: ManualInvoice) => {
    setViewEmailError("");
    setViewTarget(inv);
    try {
      const res = await adminApi.get<{ data: ManualInvoice }>(`/invoices/${inv.id}`);
      if (res?.data) setViewTarget(res.data);
    } catch {
      // keep initial summary if detail fetch fails
    }
  };

  const handleSelectCustomer = (id: string) => {
    setCustomerId(id);
    const found = customers.find((c) => c.id === id);
    if (found) {
      setCustomerName(found.name || "");
      setCustomerEmail(found.email || "");
      setCustomerPhone(found.phone || "");
      setFieldErrors((p) => ({ ...p, customerName: "", customerEmail: "" }));
    }
  };

  const handleQuickCreatePartner = async () => {
    if (!quickPartnerName.trim()) {
      showToast("Enter a partner name.", "error");
      return;
    }
    try {
      setQuickPartnerSaving(true);
      const res = await adminApi.post<{ data: PartnerOption }>("/partners", {
        name: quickPartnerName.trim(),
        types: [quickPartnerType],
        type: quickPartnerType,
        isActive: true,
      });
      const created = res?.data;
      if (created) {
        setPartners((prev) => [...prev, created]);
        setPartnerId(created.id);
        setQuickPartnerName("");
        setQuickPartnerOpen(false);
        showToast(`Added partner "${created.name}".`);
      }
    } catch (err: any) {
      showToast(err?.message || "Failed to add partner.", "error");
    } finally {
      setQuickPartnerSaving(false);
    }
  };

  const handleRemoveLine = (idx: number) => {
    const line = items[idx];
    const hasContent =
      Boolean(line.description.trim()) ||
      Boolean(line.passengerName.trim()) ||
      line.unitPrice > 0 ||
      Boolean(line.airline?.trim()) ||
      Boolean(line.route?.trim()) ||
      Boolean(line.ticketNumber?.trim());
    if (hasContent && !confirm("Remove this line item?")) {
      return;
    }
    setItems(items.filter((_, i) => i !== idx));
  };

  // Integer-cent preview calculations
  const subtotalCents = items.reduce(
    (s, it) => s + toCents(it.unitPrice) * Math.max(1, Number(it.quantity) || 1),
    0
  );
  const discountCents = Math.min(subtotalCents, Math.max(0, toCents(discountAmount)));
  const taxableCents = Math.max(0, subtotalCents - discountCents);
  const computedTaxes = taxLines.map((t) => {
    const c = Math.round((taxableCents * (Number(t.rate) || 0)) / 100);
    return { ...t, amount: c / 100, cents: c };
  });
  const taxTotalCents = computedTaxes.reduce((s, t) => s + t.cents, 0);
  const totalCents = taxableCents + taxTotalCents;

  const handleSaveInvoice = async (targetStatus: "DRAFT" | "SENT") => {
    const errs: Record<string, string> = {};
    if (!dueDate) errs.dueDate = "Due date is required";
    if (!customerName.trim()) errs.customerName = "Customer name is required";
    if (customerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      errs.customerEmail = "Enter a valid email address";
    }
    if (items.length === 0) {
      errs.items = "Add at least one line item";
    } else {
      items.forEach((it, idx) => {
        if (!it.description.trim()) {
          errs[`item_${idx}_description`] = "Description is required";
        }
        if (!Number.isInteger(it.quantity) || it.quantity < 1) {
          errs[`item_${idx}_quantity`] = "Qty must be at least 1";
        }
        if (targetStatus === "SENT" && (!it.unitPrice || it.unitPrice <= 0)) {
          errs[`item_${idx}_unitPrice`] = "Unit price must be more than 0";
        }
      });
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormBannerError("Please fill in the highlighted fields");
      editorBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      if (errs.dueDate) dueDateRef.current?.focus();
      else if (errs.customerName) customerNameRef.current?.focus();
      else if (errs.customerEmail) customerEmailRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setFormBannerError("");

    try {
      setSaving(true);
      const payload = {
        issueDate: issueDate || undefined,
        dueDate,
        customerId: customerId || undefined,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        customerAddress: customerAddress.trim() || undefined,
        partnerId: partnerId || undefined,
        bookingReference: bookingReference.trim() || undefined,
        ticketNumbers: ticketNumbersText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        currency,
        discountAmount: Math.max(0, Number(discountAmount) || 0),
        taxLines: taxLines
          .filter((t) => t.name.trim())
          .map((t) => ({ name: t.name.trim(), rate: Math.max(0, Number(t.rate) || 0) })),
        items: items.map((it) => ({
          itemType: it.itemType,
          description: it.description.trim(),
          passengerName: it.passengerName.trim() || undefined,
          quantity: Math.max(1, Math.floor(Number(it.quantity) || 1)),
          unitPrice: Math.max(0, Number(it.unitPrice) || 0),
          ...(it.itemType === "FLIGHT"
            ? {
                airline: it.airline?.trim() || undefined,
                route: it.route?.trim() || undefined,
                travelDate: it.travelDate?.trim() || undefined,
                ticketNumber: it.ticketNumber?.trim() || undefined,
              }
            : {}),
        })),
        notes: notes.trim() || undefined,
        status: targetStatus,
      };

      if (editingInvoice) {
        await adminApi.patch(`/invoices/${editingInvoice.id}`, payload);
        showToast(`Invoice ${editingInvoice.invoiceNumber} updated.`);
      } else {
        await adminApi.post("/invoices", payload);
        showToast("Manual invoice created.");
      }
      setEditorOpen(false);
      await fetchAll();
    } catch (err: any) {
      setFormBannerError(err?.message || "Failed to save invoice.");
      editorBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async (inv: ManualInvoice) => {
    try {
      const token = getAdminSession()?.token;
      const res = await fetch(`${ADMIN_CONFIG.apiUrl}/invoices/${inv.id}/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed to download PDF.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${inv.invoiceNumber}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      showToast(err?.message || "Could not download PDF.", "error");
    }
  };

  const handleDownloadReceipt = async (inv: ManualInvoice, paymentId: string) => {
    try {
      const token = getAdminSession()?.token;
      const res = await fetch(
        `${ADMIN_CONFIG.apiUrl}/invoices/${inv.id}/payments/${paymentId}/receipt`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      if (!res.ok) throw new Error("Failed to download payment receipt.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `REC-${inv.invoiceNumber}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      if (viewTarget?.id === inv.id) await openView(inv);
    } catch (err: any) {
      showToast(err?.message || "Could not download receipt.", "error");
    }
  };

  const handleSendReminder = async (inv: ManualInvoice) => {
    if (!inv.customerEmail) {
      const msg = "This invoice has no customer email address.";
      if (viewTarget?.id === inv.id) setViewEmailError(msg);
      else setPageBannerError(msg);
      return;
    }
    try {
      setSendingEmailId(inv.id);
      setViewEmailError("");
      setPageBannerError("");
      const res = await adminApi.post<{ sent?: boolean; status?: string; message?: string }>(
        `/invoices/${inv.id}/reminder`,
        {}
      );
      if (res?.sent === false || res?.status === "failed") {
        const friendly =
          res?.message ||
          "We couldn't send the email. Download the PDF and send it manually, or try again later.";
        if (viewTarget?.id === inv.id) setViewEmailError(friendly);
        else setPageBannerError(friendly);
        showToast(friendly, "error");
        return;
      }
      showToast(res?.message || `Balance reminder sent for ${inv.invoiceNumber}.`);
      await fetchAll();
      if (viewTarget?.id === inv.id) await openView(inv);
    } catch (err: any) {
      const friendly =
        err?.message ||
        "We couldn't send the email. Download the PDF and send it manually, or try again later.";
      if (viewTarget?.id === inv.id) setViewEmailError(friendly);
      else setPageBannerError(friendly);
      showToast(friendly, "error");
    } finally {
      setSendingEmailId(null);
    }
  };

  const handleSendEmail = async (inv: ManualInvoice) => {
    if (!inv.customerEmail) {
      const msg = "This invoice has no customer email address.";
      if (viewTarget?.id === inv.id) setViewEmailError(msg);
      else setPageBannerError(msg);
      return;
    }
    try {
      setSendingEmailId(inv.id);
      setViewEmailError("");
      setPageBannerError("");
      const res = await adminApi.post<{ sent?: boolean; status?: string; message?: string }>(
        `/invoices/${inv.id}/send`,
        {}
      );
      if (res?.sent === false || res?.status === "failed") {
        const friendly =
          res?.message ||
          "We couldn't send the email. Download the PDF and send it manually, or try again later.";
        if (viewTarget?.id === inv.id) setViewEmailError(friendly);
        else setPageBannerError(friendly);
        showToast(friendly, "error");
        return;
      }
      showToast(res?.message || `Emailed ${inv.invoiceNumber}.`);
      await fetchAll();
      if (viewTarget?.id === inv.id) {
        await openView(inv);
      }
    } catch (err: any) {
      const friendly =
        err?.message ||
        "We couldn't send the email. Download the PDF and send it manually, or try again later.";
      if (viewTarget?.id === inv.id) setViewEmailError(friendly);
      else setPageBannerError(friendly);
      showToast(friendly, "error");
    } finally {
      setSendingEmailId(null);
    }
  };

  const openPaymentModal = (inv: ManualInvoice) => {
    setPaymentTarget(inv);
    setPayAmount(String(inv.balanceDue));
    setPayMethod("BANK_TRANSFER");
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayRef("");
    setPayNotes("");
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      showToast("Enter a valid payment amount.", "error");
      return;
    }
    if (amt > paymentTarget.balanceDue + 0.0001) {
      showToast("Payment cannot exceed balance due.", "error");
      return;
    }
    try {
      setPaySaving(true);
      await adminApi.post(`/invoices/${paymentTarget.id}/payments`, {
        paidAt: payDate || undefined,
        amount: amt,
        method: payMethod,
        reference: payRef.trim() || undefined,
        notes: payNotes.trim() || undefined,
      });
      showToast(`Payment recorded on ${paymentTarget.invoiceNumber}.`);
      const targetId = paymentTarget.id;
      setPaymentTarget(null);
      await fetchAll();
      if (viewTarget?.id === targetId) {
        await openView(viewTarget);
      }
    } catch (err: any) {
      showToast(err?.message || "Failed to record payment.", "error");
    } finally {
      setPaySaving(false);
    }
  };

  const handleVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget || !voidReason.trim()) return;
    try {
      setVoidSaving(true);
      await adminApi.post(`/invoices/${voidTarget.id}/void`, { reason: voidReason.trim() });
      showToast(`Invoice ${voidTarget.invoiceNumber} voided.`);
      const targetId = voidTarget.id;
      setVoidTarget(null);
      setVoidReason("");
      await fetchAll();
      if (viewTarget?.id === targetId) {
        await openView(viewTarget);
      }
    } catch (err: any) {
      showToast(err?.message || "Failed to void invoice.", "error");
    } finally {
      setVoidSaving(false);
    }
  };

  const handleDeleteDraft = async (inv: ManualInvoice) => {
    if (!confirm(`Delete draft invoice ${inv.invoiceNumber}?`)) return;
    try {
      await adminApi.delete(`/invoices/${inv.id}`);
      showToast(`Draft ${inv.invoiceNumber} deleted.`);
      if (viewTarget?.id === inv.id) setViewTarget(null);
      await fetchAll();
    } catch (err: any) {
      showToast(err?.message || "Failed to delete draft.", "error");
    }
  };

  const iataNumber = (DELLICS_SHARED as { iataNumber?: string }).iataNumber?.trim();

  return (
    <RoleGuard permission="invoices.view">
      <div className="space-y-6">
        {toast && (
          <div
            className={`fixed top-5 right-5 z-[70] flex items-center gap-2 px-4 py-3 rounded-2xl shadow-lg text-xs font-bold max-w-md ${
              toast.type === "error"
                ? "bg-rose-600 text-white"
                : "bg-emerald-600 text-white"
            }`}
          >
            {toast.type === "error" ? (
              <AlertCircle className="size-4 shrink-0" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0" />
            )}
            <span>{toast.msg}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0A0060] flex items-center gap-2.5">
              <Receipt className="size-6 text-[#F4740D]" />
              <span>Manual Invoices</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Create travel partner invoices (Amadeus, airlines, hotels, visas), record payments, download PDFs, and email customers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {(canRecordPayment || canManage) && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab("RECEIPTS");
                  setReceiptCreateSignal((n) => n + 1);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-sm transition-colors"
              >
                <Plus className="size-4" />
                <span>New receipt</span>
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab("INVOICES");
                  openCreate();
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0A0060] hover:bg-[#120088] text-white text-xs font-bold shadow-sm transition-colors"
              >
                <Plus className="size-4" />
                <span>Create Invoice</span>
              </button>
            )}
          </div>
        </div>

        {/* Mode Switch: Invoices vs Standalone Receipts */}
        <div className="inline-flex rounded-full bg-slate-100 p-1 border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab("INVOICES")}
            className={`px-4 py-1.5 rounded-full text-xs font-bold transition ${
              activeTab === "INVOICES"
                ? "bg-[#0A0060] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Invoices
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("RECEIPTS")}
            className={`px-4 py-1.5 rounded-full text-xs font-bold transition ${
              activeTab === "RECEIPTS"
                ? "bg-emerald-700 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Standalone Receipts
          </button>
        </div>

        {activeTab === "RECEIPTS" ? (
          <StandaloneReceiptsPanel createSignal={receiptCreateSignal} />
        ) : (
          <>

        {pageBannerError && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0 text-amber-600" />
              <span>{pageBannerError}</span>
            </div>
            <button
              type="button"
              onClick={() => setPageBannerError("")}
              className="text-amber-700 hover:text-amber-900"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {/* SUMMARY BAR */}
        {(summaryByCurrency.length > 0 || overdueCount > 0) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {summaryByCurrency.map((s) => (
              <div
                key={s.currency}
                className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-slate-400">
                    {s.currency} Summary
                  </span>
                  {s.overdueCount > 0 && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                      {s.overdueCount} overdue
                    </span>
                  )}
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Total Invoiced</span>
                  <span className="font-bold text-slate-900">
                    {fmtMoney(s.currency, s.totalInvoiced)}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Total Received</span>
                  <span className="font-bold text-emerald-700">
                    {fmtMoney(s.currency, s.totalReceived)}
                  </span>
                </div>
                <div className="flex justify-between text-xs pt-1 border-t border-slate-100">
                  <span className="text-slate-600 font-semibold">Outstanding</span>
                  <span className="font-bold text-[#F4740D]">
                    {fmtMoney(s.currency, s.totalOutstanding)}
                  </span>
                </div>
              </div>
            ))}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between shadow-xs">
              <span className="text-[11px] font-bold uppercase text-slate-400">
                Overdue Invoices
              </span>
              <div className="text-2xl font-bold text-rose-600 mt-1">{overdueCount}</div>
              <span className="text-[11px] text-slate-500">
                Past due date with remaining balance
              </span>
            </div>
          </div>
        )}

        <div className="bg-white rounded-3xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice #, customer, PNR, or partner..."
              className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2 text-xs text-slate-900 focus:border-[#0A0060] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PART_PAID">Part-paid</option>
            <option value="PAID">Paid</option>
            <option value="OVERDUE">Overdue</option>
            <option value="DRAFT">Draft</option>
            <option value="SENT">Sent</option>
            <option value="VOID">Void</option>
          </select>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-500">Loading invoices...</div>
          ) : invoices.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">No invoices found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-4">Invoice no.</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Total</th>
                    <th className="py-3 px-4">Paid</th>
                    <th className="py-3 px-4">Balance</th>
                    <th className="py-3 px-4">Due date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-[#0A0060]">
                        <div>{inv.invoiceNumber}</div>
                        {inv.partnerName && (
                          <div className="text-[10px] font-normal text-slate-400">
                            {inv.partnerName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{inv.customerName}</div>
                        <div className="text-[11px] text-slate-400">
                          {inv.customerEmail || "No email"}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {fmtMoney(inv.currency, inv.total)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-emerald-700">
                        {fmtMoney(inv.currency, inv.amountPaid)}
                      </td>
                      <td
                        className={`py-3 px-4 font-bold ${
                          inv.balanceDue <= 0
                            ? "text-emerald-700"
                            : inv.status === "OVERDUE"
                            ? "text-rose-600"
                            : "text-[#F4740D]"
                        }`}
                      >
                        {inv.balanceDue <= 0 && inv.status !== "VOID"
                          ? "Fully paid"
                          : fmtMoney(inv.currency, inv.balanceDue)}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {new Date(inv.dueDate).toLocaleDateString("en-GB")}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            STATUS_BADGES[inv.status] || "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {inv.status.replace("_", "-")}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          {canView && (
                            <>
                              <button
                                type="button"
                                onClick={() => openView(inv)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                                title="View Details"
                              >
                                <Eye className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadPdf(inv)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                                title="Download PDF"
                              >
                                <Download className="size-3.5" />
                              </button>
                            </>
                          )}
                          {inv.status !== "VOID" && (
                            <>
                              {canEmail && (
                                <button
                                  type="button"
                                  onClick={() => handleSendEmail(inv)}
                                  disabled={!inv.customerEmail || sendingEmailId === inv.id}
                                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                                  title={
                                    inv.customerEmail
                                      ? "Email Invoice PDF"
                                      : "Add customer email to send"
                                  }
                                >
                                  <Mail className="size-3.5" />
                                </button>
                              )}
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => openEdit(inv)}
                                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                                  title="Edit Invoice"
                                >
                                  <Edit3 className="size-3.5" />
                                </button>
                              )}
                              {canRecordPayment && inv.balanceDue > 0 && (
                                <button
                                  type="button"
                                  onClick={() => openPaymentModal(inv)}
                                  className="p-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                  title="Record Payment"
                                >
                                  <CreditCard className="size-3.5" />
                                </button>
                              )}
                              {inv.storedStatus === "DRAFT"
                                ? canDeleteDraft && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteDraft(inv)}
                                      className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                                      title="Delete Draft"
                                    >
                                      <Trash2 className="size-3.5" />
                                    </button>
                                  )
                                : canVoid && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setVoidTarget(inv);
                                        setVoidReason("");
                                      }}
                                      className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                                      title="Void Invoice"
                                    >
                                      <Ban className="size-3.5" />
                                    </button>
                                  )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* CREATE / EDIT INVOICE MODAL */}
        {editorOpen && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50">
            <div
              ref={editorBodyRef}
              className="bg-white rounded-3xl p-5 sm:p-6 max-w-5xl w-full border border-slate-200 shadow-2xl max-h-[92vh] overflow-y-auto space-y-5 text-xs"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#0A0060]">
                  {editingInvoice
                    ? `Edit Invoice ${editingInvoice.invoiceNumber}`
                    : "Create Manual Invoice"}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="p-1 rounded-full hover:bg-slate-100 text-slate-500"
                >
                  <X className="size-4" />
                </button>
              </div>

              {formBannerError && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{formBannerError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Issue Date</label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Due Date *</label>
                  <input
                    ref={dueDateRef}
                    type="date"
                    value={dueDate}
                    onChange={(e) => {
                      setDueDate(e.target.value);
                      if (fieldErrors.dueDate) setFieldErrors((p) => ({ ...p, dueDate: "" }));
                    }}
                    className={`w-full rounded-xl border px-3 py-2 ${
                      fieldErrors.dueDate ? "border-rose-500 bg-rose-50/40" : "border-slate-300"
                    }`}
                  />
                  {fieldErrors.dueDate && (
                    <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.dueDate}</p>
                  )}
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  >
                    <option value="GHS">GHS</option>
                    <option value="USD">USD</option>
                    <option value="GBP">GBP</option>
                    <option value="EUR">EUR</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Travel Partner / Supplier <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  {partners.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 px-3 py-2 text-[11px] text-slate-500 flex items-center justify-between gap-2">
                      <span>No travel partners yet</span>
                      {canManagePartners && (
                        <button
                          type="button"
                          onClick={() => setQuickPartnerOpen(true)}
                          className="text-[#0A0060] font-bold hover:underline shrink-0"
                        >
                          + Add one
                        </button>
                      )}
                    </div>
                  ) : (
                    <select
                      value={partnerId}
                      onChange={(e) => {
                        if (e.target.value === "__ADD_NEW__") {
                          setQuickPartnerOpen(true);
                          return;
                        }
                        setPartnerId(e.target.value);
                      }}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2"
                    >
                      <option value="">— Optional / None —</option>
                      {partners.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({(p.types?.length ? p.types : [p.type]).join(", ")})
                        </option>
                      ))}
                      {canManagePartners && (
                        <option value="__ADD_NEW__">+ Add new partner...</option>
                      )}
                    </select>
                  )}
                </div>
              </div>

              {quickPartnerOpen && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 flex flex-col sm:flex-row items-end gap-2.5">
                  <div className="flex-1 w-full">
                    <label className="block font-bold text-slate-700 mb-1">New Partner Name *</label>
                    <input
                      type="text"
                      value={quickPartnerName}
                      onChange={(e) => setQuickPartnerName(e.target.value)}
                      placeholder="e.g. Amadeus"
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 bg-white"
                    />
                  </div>
                  <div className="w-full sm:w-52">
                    <label className="block font-bold text-slate-700 mb-1">Type</label>
                    <select
                      value={quickPartnerType}
                      onChange={(e) => setQuickPartnerType(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 bg-white"
                    >
                      {QUICK_PARTNER_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setQuickPartnerOpen(false)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={quickPartnerSaving}
                      onClick={handleQuickCreatePartner}
                      className="px-4 py-1.5 rounded-xl bg-[#0A0060] text-white font-bold disabled:opacity-60"
                    >
                      {quickPartnerSaving ? "Adding..." : "Add & Select"}
                    </button>
                  </div>
                </div>
              )}

              {/* Customer */}
              <div className="bg-slate-50 rounded-2xl p-4 space-y-3 border border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">Customer Details</span>
                  {customers.length > 0 && (
                    <select
                      value={customerId}
                      onChange={(e) => handleSelectCustomer(e.target.value)}
                      className="rounded-xl border border-slate-300 px-3 py-1.5 bg-white text-xs"
                    >
                      <option value="">Pick existing customer (optional)</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.email})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <input
                      ref={customerNameRef}
                      type="text"
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        if (fieldErrors.customerName)
                          setFieldErrors((p) => ({ ...p, customerName: "" }));
                      }}
                      placeholder="Customer Full Name *"
                      className={`w-full rounded-xl border px-3 py-2 bg-white ${
                        fieldErrors.customerName ? "border-rose-500 bg-rose-50/40" : "border-slate-300"
                      }`}
                    />
                    {fieldErrors.customerName && (
                      <p className="text-[11px] text-rose-600 mt-1 font-medium">
                        {fieldErrors.customerName}
                      </p>
                    )}
                  </div>
                  <div>
                    <input
                      ref={customerEmailRef}
                      type="email"
                      value={customerEmail}
                      onChange={(e) => {
                        setCustomerEmail(e.target.value);
                        if (fieldErrors.customerEmail)
                          setFieldErrors((p) => ({ ...p, customerEmail: "" }));
                      }}
                      placeholder="Customer Email (optional)"
                      className={`w-full rounded-xl border px-3 py-2 bg-white ${
                        fieldErrors.customerEmail ? "border-rose-500 bg-rose-50/40" : "border-slate-300"
                      }`}
                    />
                    {fieldErrors.customerEmail && (
                      <p className="text-[11px] text-rose-600 mt-1 font-medium">
                        {fieldErrors.customerEmail}
                      </p>
                    )}
                  </div>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Phone"
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="text"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="Address"
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                </div>
              </div>

              {/* Booking Ref & Ticket Numbers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Booking Reference / PNR</label>
                  <input
                    type="text"
                    value={bookingReference}
                    onChange={(e) => setBookingReference(e.target.value)}
                    placeholder="e.g. 6Y9K2M"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Ticket Number(s) (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={ticketNumbersText}
                    onChange={(e) => setTicketNumbersText(e.target.value)}
                    placeholder="e.g. 125-2345678901, 125-2345678902"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-800 block">Line Items</span>
                    <span className="text-[11px] text-slate-500">
                      Add one line per ticket, hotel, tour or service. Line total = Qty &times; Unit price.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setItems([
                        ...items,
                        {
                          itemType: "FLIGHT",
                          description: "",
                          passengerName: "",
                          quantity: 1,
                          unitPrice: 0,
                          unitPriceText: "0.00",
                          airline: "",
                          route: "",
                          travelDate: "",
                          ticketNumber: "",
                        },
                      ])
                    }
                    className="text-[#0A0060] font-bold hover:underline inline-flex items-center gap-1 shrink-0"
                  >
                    <Plus className="size-3.5" /> Add Item
                  </button>
                </div>

                {fieldErrors.items && (
                  <p className="text-[11px] text-rose-600 font-medium">{fieldErrors.items}</p>
                )}

                {/* Desktop Column Headers */}
                <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-2.5 text-[10px] font-bold uppercase text-slate-500">
                  <div className="sm:col-span-2">Item type</div>
                  <div className="sm:col-span-3">Description</div>
                  <div className="sm:col-span-2">Passenger name</div>
                  <div className="sm:col-span-1 text-right">Qty</div>
                  <div className="sm:col-span-2 text-right">Unit price</div>
                  <div className="sm:col-span-1 text-right">Line total</div>
                  <div className="sm:col-span-1" />
                </div>

                {items.map((it, idx) => {
                  const lineTotal =
                    (toCents(it.unitPrice) * Math.max(1, Number(it.quantity) || 1)) / 100;
                  const descErr = fieldErrors[`item_${idx}_description`];
                  const qtyErr = fieldErrors[`item_${idx}_quantity`];
                  const priceErr = fieldErrors[`item_${idx}_unitPrice`];

                  return (
                    <div
                      key={idx}
                      className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
                        <div className="sm:col-span-2">
                          <label className="sm:hidden block text-[10px] font-bold uppercase text-slate-500 mb-1">
                            Item type
                          </label>
                          <select
                            value={it.itemType}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].itemType = e.target.value;
                              setItems(next);
                            }}
                            className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
                          >
                            {ITEM_TYPES.map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="sm:hidden block text-[10px] font-bold uppercase text-slate-500 mb-1">
                            Description
                          </label>
                          <input
                            type="text"
                            value={it.description}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].description = e.target.value;
                              setItems(next);
                              if (descErr)
                                setFieldErrors((p) => ({ ...p, [`item_${idx}_description`]: "" }));
                            }}
                            placeholder={ITEM_PLACEHOLDERS[it.itemType] || ITEM_PLACEHOLDERS.OTHER}
                            className={`w-full rounded-lg border px-2.5 py-1.5 bg-white ${
                              descErr ? "border-rose-500 bg-rose-50/40" : "border-slate-300"
                            }`}
                          />
                          {descErr && (
                            <p className="text-[10px] text-rose-600 mt-0.5 font-medium">{descErr}</p>
                          )}
                        </div>

                        <div className="sm:col-span-2">
                          <label className="sm:hidden block text-[10px] font-bold uppercase text-slate-500 mb-1">
                            Passenger name
                          </label>
                          <input
                            type="text"
                            value={it.passengerName}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].passengerName = e.target.value;
                              setItems(next);
                            }}
                            placeholder="Passenger name"
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                          />
                        </div>

                        <div className="sm:col-span-1">
                          <label className="sm:hidden block text-[10px] font-bold uppercase text-slate-500 mb-1">
                            Qty
                          </label>
                          <input
                            type="number"
                            min={1}
                            step={1}
                            value={it.quantity}
                            onChange={(e) => {
                              const val = Math.max(1, Math.floor(Number(e.target.value) || 1));
                              const next = [...items];
                              next[idx].quantity = val;
                              setItems(next);
                              if (qtyErr)
                                setFieldErrors((p) => ({ ...p, [`item_${idx}_quantity`]: "" }));
                            }}
                            className={`w-full rounded-lg border px-2 py-1.5 bg-white text-right ${
                              qtyErr ? "border-rose-500 bg-rose-50/40" : "border-slate-300"
                            }`}
                          />
                          {qtyErr && (
                            <p className="text-[10px] text-rose-600 mt-0.5 font-medium">{qtyErr}</p>
                          )}
                        </div>

                        <div className="sm:col-span-2">
                          <label className="sm:hidden block text-[10px] font-bold uppercase text-slate-500 mb-1">
                            Unit price
                          </label>
                          <div
                            className={`flex items-center rounded-lg border bg-white overflow-hidden ${
                              priceErr ? "border-rose-500 bg-rose-50/40" : "border-slate-300"
                            }`}
                          >
                            <span className="px-2 text-[10px] font-bold text-slate-400 bg-slate-100 py-1.5 border-r border-slate-200">
                              {currency}
                            </span>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={it.unitPriceText ?? String(it.unitPrice)}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const num = Math.max(0, Number(raw) || 0);
                                const next = [...items];
                                next[idx].unitPriceText = raw;
                                next[idx].unitPrice = num;
                                setItems(next);
                                if (priceErr && num > 0)
                                  setFieldErrors((p) => ({ ...p, [`item_${idx}_unitPrice`]: "" }));
                              }}
                              onBlur={() => {
                                const next = [...items];
                                const num = Math.max(0, Number(next[idx].unitPrice) || 0);
                                next[idx].unitPrice = num;
                                next[idx].unitPriceText = num.toFixed(2);
                                setItems(next);
                              }}
                              className="w-full px-2 py-1.5 text-right focus:outline-none bg-transparent"
                            />
                          </div>
                          {priceErr && (
                            <p className="text-[10px] text-rose-600 mt-0.5 font-medium">{priceErr}</p>
                          )}
                        </div>

                        <div className="sm:col-span-1 flex sm:block items-center justify-between pt-1 sm:pt-1.5 text-right">
                          <span className="sm:hidden text-[10px] font-bold uppercase text-slate-500">
                            Line total
                          </span>
                          <span className="font-bold text-slate-800 whitespace-nowrap">
                            {fmtMoney(currency, lineTotal)}
                          </span>
                        </div>

                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            disabled={items.length === 1}
                            onClick={() => handleRemoveLine(idx)}
                            title="Remove this line"
                            className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg disabled:opacity-30"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>

                      {it.itemType === "FLIGHT" && (
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200/80">
                          <input
                            type="text"
                            value={it.airline || ""}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].airline = e.target.value;
                              setItems(next);
                            }}
                            placeholder="Airline (optional, e.g. British Airways)"
                            className="rounded-lg border border-slate-300 px-2.5 py-1 bg-white text-[11px]"
                          />
                          <input
                            type="text"
                            value={it.route || ""}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].route = e.target.value;
                              setItems(next);
                            }}
                            placeholder="Route (optional, e.g. ACC -> LHR)"
                            className="rounded-lg border border-slate-300 px-2.5 py-1 bg-white text-[11px]"
                          />
                          <input
                            type="text"
                            value={it.travelDate || ""}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].travelDate = e.target.value;
                              setItems(next);
                            }}
                            placeholder="Travel date (optional, e.g. 12 Jan 2027)"
                            className="rounded-lg border border-slate-300 px-2.5 py-1 bg-white text-[11px]"
                          />
                          <input
                            type="text"
                            value={it.ticketNumber || ""}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].ticketNumber = e.target.value;
                              setItems(next);
                            }}
                            placeholder="Ticket number (optional)"
                            className="rounded-lg border border-slate-300 px-2.5 py-1 bg-white text-[11px]"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Discount, Custom Taxes, Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="space-y-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Discount ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700">Custom Tax Lines</span>
                      <button
                        type="button"
                        onClick={() => setTaxLines([...taxLines, { name: "", rate: 0 }])}
                        className="text-[#0A0060] font-bold hover:underline inline-flex items-center gap-1"
                      >
                        <Plus className="size-3.5" /> Add Tax
                      </button>
                    </div>
                    {taxLines.map((t, idx) => (
                      <div key={idx} className="flex gap-2 items-center">
                        <input
                          type="text"
                          value={t.name}
                          onChange={(e) => {
                            const next = [...taxLines];
                            next[idx].name = e.target.value;
                            setTaxLines(next);
                          }}
                          placeholder="Tax name (e.g. VAT)"
                          className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={t.rate}
                          onChange={(e) => {
                            const next = [...taxLines];
                            next[idx].rate = Math.max(0, Number(e.target.value) || 0);
                            setTaxLines(next);
                          }}
                          placeholder="%"
                          className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-right"
                        />
                        <button
                          type="button"
                          onClick={() => setTaxLines(taxLines.filter((_, i) => i !== idx))}
                          className="text-rose-600 p-1"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Notes</label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2"
                    />
                  </div>
                </div>

                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-2 h-fit">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Subtotal</span>
                    <span className="font-semibold">{fmtMoney(currency, subtotalCents / 100)}</span>
                  </div>
                  {discountCents > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span>-{fmtMoney(currency, discountCents / 100)}</span>
                    </div>
                  )}
                  {computedTaxes.map((t, i) => (
                    <div key={i} className="flex justify-between text-slate-600">
                      <span>
                        {t.name || "Tax"} ({t.rate}%)
                      </span>
                      <span>{fmtMoney(currency, t.amount)}</span>
                    </div>
                  ))}
                  <div className="border-t border-slate-200 pt-2 flex justify-between text-sm font-bold text-[#0A0060]">
                    <span>Total</span>
                    <span>{fmtMoney(currency, totalCents / 100)}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 rounded-full border border-slate-200 font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveInvoice("DRAFT")}
                  className="px-5 py-2 rounded-full border border-[#0A0060] text-[#0A0060] font-bold hover:bg-[#0A0060]/5 disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save as Draft"}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveInvoice("SENT")}
                  className="px-5 py-2 rounded-full bg-[#0A0060] hover:bg-[#120088] text-white font-bold disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save & Issue"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PDF-STYLE VIEW INVOICE DETAILS MODAL */}
        {viewTarget && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50">
            <div className="bg-white rounded-3xl max-w-4xl w-full border border-slate-200 shadow-2xl max-h-[92vh] overflow-y-auto text-xs">
              {/* Brand Header */}
              <div className="bg-[#0A0060] text-white p-5 sm:p-6 rounded-t-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <img
                    src="/logo.jpeg"
                    alt="Dellics Travels"
                    className="size-12 rounded-xl bg-white p-1 object-contain shrink-0"
                  />
                  <div>
                    <h3 className="text-lg font-bold tracking-tight">DELLICS TRAVELS</h3>
                    <p className="text-[11px] text-[#F4740D] font-bold">
                      CORPORATE &amp; LEISURE TRAVEL MANAGEMENT
                    </p>
                    <p className="text-[11px] text-white/80 mt-1">
                      {DELLICS_SHARED.hq.address} · {DELLICS_SHARED.hq.postalAddress}
                    </p>
                    <p className="text-[11px] text-white/80">
                      {DELLICS_SHARED.phones.primary} · {DELLICS_SHARED.emails.travelsInfo}
                    </p>
                    {iataNumber && (
                      <p className="text-[11px] text-amber-300 font-semibold mt-0.5">
                        IATA Accreditation No. {iataNumber}
                      </p>
                    )}
                  </div>
                </div>
                <div className="sm:text-right space-y-1">
                  <div className="flex sm:justify-end items-center gap-2">
                    <span className="text-base font-bold">{viewTarget.invoiceNumber}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        STATUS_BADGES[viewTarget.status] || "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {viewTarget.status.replace("_", "-")}
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewTarget(null)}
                      className="p-1 rounded-full bg-white/10 hover:bg-white/20 text-white ml-1"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <div className="text-[11px] text-white/80">
                    Issue Date: {new Date(viewTarget.issueDate).toLocaleDateString("en-GB")} · Due:{" "}
                    {new Date(viewTarget.dueDate).toLocaleDateString("en-GB")}
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                {viewEmailError && (
                  <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 font-semibold flex items-center gap-2">
                    <AlertCircle className="size-4 shrink-0 text-amber-600" />
                    <span>{viewEmailError}</span>
                  </div>
                )}

                {/* Bill To + Booking Meta */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                      Bill To
                    </span>
                    <p className="font-bold text-slate-900 text-sm">{viewTarget.customerName}</p>
                    {viewTarget.customerEmail && (
                      <p className="text-slate-600">{viewTarget.customerEmail}</p>
                    )}
                    {viewTarget.customerPhone && (
                      <p className="text-slate-600">{viewTarget.customerPhone}</p>
                    )}
                    {viewTarget.customerAddress && (
                      <p className="text-slate-500 mt-0.5">{viewTarget.customerAddress}</p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 mr-2">
                        Partner / Supplier:
                      </span>
                      <span className="font-semibold text-slate-800">
                        {viewTarget.partnerName || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 mr-2">
                        Booking Ref / PNR:
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        {viewTarget.bookingReference || "—"}
                      </span>
                    </div>
                    {viewTarget.ticketNumbers?.length > 0 && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 mr-2">
                          Ticket Numbers:
                        </span>
                        <span className="font-mono text-slate-700">
                          {viewTarget.ticketNumbers.join(", ")}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Items Table */}
                <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                        <th className="py-2.5 px-3">Type</th>
                        <th className="py-2.5 px-3">Description &amp; Details</th>
                        <th className="py-2.5 px-3">Passenger</th>
                        <th className="py-2.5 px-3 text-right">Qty</th>
                        <th className="py-2.5 px-3 text-right">Unit Price</th>
                        <th className="py-2.5 px-3 text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewTarget.items.map((it, idx) => (
                        <tr key={idx}>
                          <td className="py-2.5 px-3 font-semibold text-slate-600">
                            {it.itemType.replace("_", " ")}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">{it.description}</div>
                            {(it.airline || it.route || it.travelDate || it.ticketNumber) && (
                              <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                                <Plane className="size-3 text-[#0A0060]" />
                                {[
                                  it.airline && `Airline: ${it.airline}`,
                                  it.route && `Route: ${it.route}`,
                                  it.travelDate && `Date: ${it.travelDate}`,
                                  it.ticketNumber && `Ticket: ${it.ticketNumber}`,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{it.passengerName || "—"}</td>
                          <td className="py-2.5 px-3 text-right">{it.quantity}</td>
                          <td className="py-2.5 px-3 text-right">
                            {fmtMoney(viewTarget.currency, it.unitPrice)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                            {fmtMoney(
                              viewTarget.currency,
                              it.lineTotal ?? it.quantity * it.unitPrice
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Totals */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-3">
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
                      <span className="font-bold text-slate-700 block mb-1">Verified Company Payment Details</span>
                      <p className="text-slate-600">
                        {(() => {
                          const pd: any = (DELLICS_SHARED as any).paymentDetails || {};
                          const bank = [pd.bankName, pd.bankBranch, pd.accountName, pd.accountNumber].filter(Boolean).join(" · ");
                          const momo = [pd.momoNetwork, pd.momoNumber].filter(Boolean).join(" · ");
                          const combined = [bank && `Bank: ${bank}`, momo && `MoMo: ${momo}`].filter(Boolean).join(" | ");
                          return combined || "Payment details: contact Dellics Travels";
                        })()}
                      </p>
                    </div>
                    {viewTarget.notes && (
                      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
                        <span className="font-bold text-slate-700 block mb-1">Notes</span>
                        <p className="text-slate-600">{viewTarget.notes}</p>
                      </div>
                    )}

                    {viewTarget.voidReason && (
                      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 text-rose-800">
                        <span className="font-bold block mb-1">Void Reason</span>
                        <p>{viewTarget.voidReason}</p>
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 h-fit">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Subtotal</span>
                      <span className="font-semibold">
                        {fmtMoney(viewTarget.currency, viewTarget.subtotal)}
                      </span>
                    </div>
                    {viewTarget.discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Discount</span>
                        <span>-{fmtMoney(viewTarget.currency, viewTarget.discountAmount)}</span>
                      </div>
                    )}
                    {(viewTarget.taxLines || []).map((t, i) => (
                      <div key={i} className="flex justify-between text-slate-600">
                        <span>
                          {t.name} ({t.rate}%)
                        </span>
                        <span>{fmtMoney(viewTarget.currency, t.amount || 0)}</span>
                      </div>
                    ))}
                    <div className="border-t border-slate-200 pt-2 flex justify-between font-bold text-[#0A0060] text-sm">
                      <span>Total</span>
                      <span>{fmtMoney(viewTarget.currency, viewTarget.total)}</span>
                    </div>
                  </div>
                </div>

                {/* Boxed PAYMENT SUMMARY section */}
                {(() => {
                  const pct =
                    viewTarget.percentPaid ??
                    (viewTarget.total > 0
                      ? Math.min(
                          100,
                          Math.round((viewTarget.amountPaid / viewTarget.total) * 100)
                        )
                      : 0);
                  const isPaidFull =
                    viewTarget.balanceDue <= 0 && viewTarget.status !== "VOID";
                  const isOverdue = viewTarget.status === "OVERDUE";
                  const dueDateStr = new Date(viewTarget.dueDate).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  });
                  const statementDateStr = new Date().toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  });

                  return (
                    <div className="bg-slate-50 border border-slate-300 rounded-2xl p-4 space-y-3.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <h4 className="font-bold text-[#0A0060] text-sm">Payment Summary</h4>
                        <span className="text-[11px] text-slate-500">
                          Statement as of {statementDateStr}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="bg-white rounded-xl p-3 border border-slate-200">
                          <span className="text-[11px] text-slate-500 block">Total amount due</span>
                          <span className="text-sm font-bold text-slate-900">
                            {fmtMoney(viewTarget.currency, viewTarget.total)}
                          </span>
                        </div>
                        <div className="bg-white rounded-xl p-3 border border-slate-200">
                          <span className="text-[11px] text-slate-500 block">
                            Amount paid so far
                          </span>
                          <span className="text-sm font-bold text-emerald-700">
                            {fmtMoney(viewTarget.currency, viewTarget.amountPaid)}
                          </span>
                        </div>
                        <div
                          className={`bg-white rounded-xl p-3 border ${
                            isPaidFull
                              ? "border-emerald-300 bg-emerald-50/40"
                              : isOverdue
                              ? "border-rose-300 bg-rose-50/40"
                              : "border-[#F4740D]/40 bg-[#F4740D]/5"
                          }`}
                        >
                          <span className="text-[11px] text-slate-500 block">
                            Balance remaining
                          </span>
                          <span
                            className={`text-base font-bold ${
                              isPaidFull
                                ? "text-emerald-700"
                                : isOverdue
                                ? "text-rose-600"
                                : "text-[#F4740D]"
                            }`}
                          >
                            {isPaidFull
                              ? "Fully paid"
                              : fmtMoney(viewTarget.currency, viewTarget.balanceDue)}
                          </span>
                        </div>
                      </div>

                      {/* Progress bar */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold">
                          <span className="text-slate-600">Payment progress</span>
                          <span className={isPaidFull ? "text-emerald-700" : "text-[#0A0060]"}>
                            {pct}% paid
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              isPaidFull ? "bg-emerald-600" : "bg-[#0A0060]"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      {viewTarget.balanceDue > 0 && viewTarget.status !== "VOID" && (
                        <div
                          className={`text-xs font-semibold px-3 py-2 rounded-xl border ${
                            isOverdue
                              ? "bg-rose-50 border-rose-200 text-rose-700"
                              : "bg-amber-50 border-amber-200 text-amber-800"
                          }`}
                        >
                          Due date: {dueDateStr} — Please pay the balance of{" "}
                          {fmtMoney(viewTarget.currency, viewTarget.balanceDue)} by {dueDateStr}.
                        </div>
                      )}

                      {viewTarget.payments.length > 0 && (
                        <div className="overflow-x-auto bg-white rounded-xl border border-slate-200">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                                <th className="py-2 px-3">Date</th>
                                <th className="py-2 px-3 text-right">Amount</th>
                                <th className="py-2 px-3">Method</th>
                                <th className="py-2 px-3">Reference</th>
                                <th className="py-2 px-3 text-right">Balance After</th>
                                <th className="py-2 px-3 text-right">Receipt</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {[...viewTarget.payments].reverse().map((p) => (
                                <tr key={p.id}>
                                  <td className="py-2 px-3">
                                    {new Date(p.paidAt).toLocaleDateString("en-GB")}
                                  </td>
                                  <td className="py-2 px-3 text-right font-bold text-emerald-700">
                                    {fmtMoney(viewTarget.currency, p.amount)}
                                  </td>
                                  <td className="py-2 px-3">{p.method.replace("_", " ")}</td>
                                  <td className="py-2 px-3 text-slate-500">
                                    {p.reference || "—"}
                                  </td>
                                  <td className="py-2 px-3 text-right font-bold text-slate-900">
                                    {fmtMoney(viewTarget.currency, p.balanceAfter ?? 0)}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    <button
                                      type="button"
                                      onClick={() => handleDownloadReceipt(viewTarget, p.id)}
                                      className="inline-flex items-center gap-1 text-[#0A0060] font-bold hover:underline"
                                    >
                                      <Download className="size-3" />
                                      <span>Download receipt</span>
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Activity History */}
                {viewTarget.activity && viewTarget.activity.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
                    <h4 className="font-bold text-slate-700 flex items-center gap-1.5">
                      <Clock className="size-3.5 text-[#0A0060]" />
                      <span>Activity History</span>
                    </h4>
                    <div className="space-y-1">
                      {viewTarget.activity.map((act) => (
                        <div
                          key={act.id}
                          className="flex flex-col sm:flex-row sm:justify-between text-[11px] text-slate-600"
                        >
                          <span>{formatActivityLabel(act)}</span>
                          <span className="text-slate-400">
                            {act.actorEmail} · {new Date(act.createdAt).toLocaleString("en-GB")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Role-gated Action Bar */}
                <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200">
                  {canManage && viewTarget.storedStatus === "DRAFT" && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = viewTarget;
                        setViewTarget(null);
                        openEdit(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-300 font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="size-3.5" />
                      <span>Edit Draft</span>
                    </button>
                  )}
                  {canView && (
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(viewTarget)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#0A0060] text-[#0A0060] font-bold hover:bg-[#0A0060]/5"
                    >
                      <Download className="size-3.5" />
                      <span>Download PDF</span>
                    </button>
                  )}
                  {canEmail && viewTarget.status !== "VOID" && (
                    <>
                      <button
                        type="button"
                        disabled={!viewTarget.customerEmail || sendingEmailId === viewTarget.id}
                        onClick={() => handleSendEmail(viewTarget)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0A0060] hover:bg-[#120088] text-white font-bold disabled:opacity-40"
                      >
                        <Mail className="size-3.5" />
                        <span>
                          {sendingEmailId === viewTarget.id ? "Sending..." : "Email Invoice"}
                        </span>
                      </button>
                      {viewTarget.balanceDue > 0 && (
                        <button
                          type="button"
                          disabled={!viewTarget.customerEmail || sendingEmailId === viewTarget.id}
                          onClick={() => handleSendReminder(viewTarget)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F4740D] hover:bg-[#d96208] text-white font-bold disabled:opacity-40"
                        >
                          <Mail className="size-3.5" />
                          <span>Send balance reminder</span>
                        </button>
                      )}
                    </>
                  )}
                  {canRecordPayment &&
                    viewTarget.status !== "VOID" &&
                    viewTarget.balanceDue > 0 && (
                      <button
                        type="button"
                        onClick={() => openPaymentModal(viewTarget)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                      >
                        <CreditCard className="size-3.5" />
                        <span>Record Payment</span>
                      </button>
                    )}
                  {canVoid &&
                    viewTarget.status !== "VOID" &&
                    viewTarget.storedStatus !== "DRAFT" && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoidTarget(viewTarget);
                          setVoidReason("");
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold"
                      >
                        <Ban className="size-3.5" />
                        <span>Void</span>
                      </button>
                    )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* RECORD PAYMENT MODAL */}
        {paymentTarget && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-[60]">
            <form
              onSubmit={handleRecordPayment}
              className="bg-white rounded-3xl p-6 max-w-md w-full border border-slate-200 shadow-2xl space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#0A0060]">
                  Record Payment — {paymentTarget.invoiceNumber}
                </h3>
                <button type="button" onClick={() => setPaymentTarget(null)}>
                  <X className="size-4" />
                </button>
              </div>
              <p className="text-slate-500">
                Balance due:{" "}
                <strong className="text-slate-900">
                  {fmtMoney(paymentTarget.currency, paymentTarget.balanceDue)}
                </strong>
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Amount *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={paymentTarget.balanceDue}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Reference</label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="Tx / Receipt ID"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentTarget(null)}
                  className="px-4 py-2 rounded-full border border-slate-200 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paySaving}
                  className="px-5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-60"
                >
                  {paySaving ? "Saving..." : "Record Payment"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* VOID INVOICE MODAL */}
        {voidTarget && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-[60]">
            <form
              onSubmit={handleVoid}
              className="bg-white rounded-3xl p-6 max-w-md w-full border border-slate-200 shadow-2xl space-y-4 text-xs"
            >
              <h3 className="text-base font-bold text-rose-700">
                Void Invoice {voidTarget.invoiceNumber}
              </h3>
              <p className="text-slate-500">
                Issued invoices cannot be deleted. Enter the reason for voiding this invoice (recorded in the Audit Log).
              </p>
              <textarea
                rows={3}
                required
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Reason for voiding..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setVoidTarget(null)}
                  className="px-4 py-2 rounded-full border border-slate-200 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={voidSaving}
                  className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-60"
                >
                  {voidSaving ? "Voiding..." : "Void Invoice"}
                </button>
              </div>
            </form>
          </div>
        )}
          </>
        )}
      </div>
    </RoleGuard>
  );
}
