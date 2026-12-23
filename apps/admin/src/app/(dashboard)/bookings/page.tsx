"use client";

import { RoleGuard } from "@/components/role-guard";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { 
  Search,
  Filter,
  RefreshCw,
  Plus,
  Plane,
  Building2,
  Package,
  Smartphone,
  CheckCircle2,
  Clock,
  XCircle,
  FileSpreadsheet,
  ArrowUpRight,
  User,
  X,
  Eye,
  Trash2 } from "lucide-react";
import { adminApi } from "@/lib/api";
import { useRole } from "@/lib/roles";
import {
  PrivateAttachmentsField,
  PrivateAttachmentMeta,
} from "@/components/private-attachments-field";

interface BookingRecord {
  id: string;
  travelerName: string;
  travelerEmail: string;
  type: string;
  source?: string;
  sourceLabel?: string;
  notes?: string;
  attachments?: PrivateAttachmentMeta[];
  linkedInvoiceId?: string | null;
  linkedReceiptId?: string | null;
  tripTitle?: string;
  supplierRef?: string;
  amount: number;
  currency: string;
  status: string;
  paymentStatus: string;
  paymentReference?: string;
  createdAt: string;
}

const PIPELINE_STATUSES = [
  { key: "ALL", label: "All Statuses" },
  { key: "HELD", label: "Held / Pending Payment" },
  { key: "CONFIRMED", label: "Confirmed & Ticketed" },
  { key: "COMPLETED", label: "Completed Trips" },
  { key: "CANCELLED", label: "Cancelled / Voided" },
];

export default function BookingsManagement() {
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeStatus, setActiveStatus] = useState("ALL");
  const [selectedType, setSelectedType] = useState("ALL");
  const [search, setSearch] = useState("");
  const [offlineModal, setOfflineModal] = useState(false);

  // Offline Booking Form State
  const [offlineTraveler, setOfflineTraveler] = useState("");
  const [offlineEmail, setOfflineEmail] = useState("");
  const [offlineType, setOfflineType] = useState("FLIGHT");
  const [offlineTitle, setOfflineTitle] = useState("");
  const [offlineAmount, setOfflineAmount] = useState("");
  const [offlinePayment, setOfflinePayment] = useState("CASH_OFFICE");
  const [offlineNotes, setOfflineNotes] = useState("");
  const [offlineAttachments, setOfflineAttachments] = useState<PrivateAttachmentMeta[]>([]);
  const [offlineLinkedInvoiceId, setOfflineLinkedInvoiceId] = useState("");
  const [offlineLinkedReceiptId, setOfflineLinkedReceiptId] = useState("");
  const [invoicesList, setInvoicesList] = useState<{ id: string; invoiceNumber: string; customerName: string }[]>([]);
  const [receiptsList, setReceiptsList] = useState<{ id: string; receiptNumber: string; customerName: string }[]>([]);
  const { checkPermission } = useRole();
  const canManage = checkPermission("bookings.manage");
  const canDelete = checkPermission("bookings.delete");
  const [voidTarget, setVoidTarget] = useState<BookingRecord | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<BookingRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [offlineSuccess, setOfflineSuccess] = useState(false);

  const fetchBookings = async () => {
    try {
      setLoading(true);
      const params: Record<string, string> = {};
      if (activeStatus !== "ALL") params.status = activeStatus;
      if (selectedType !== "ALL") params.type = selectedType;
      if (search.trim()) params.search = search.trim();

      const query = Object.keys(params).length
        ? `?${new URLSearchParams(params).toString()}`
        : "";

      const res = await adminApi.get<{ data: BookingRecord[] }>(`/booking/admin/all${query}`);
      if (res && res.data) {
        setBookings(res.data);
      }
    } catch (err) {
      console.warn("[Bookings] Live sync unavailable, serving cached operational records:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, [activeStatus, selectedType]);

  useEffect(() => {
    const handleRefresh = () => {
      fetchBookings();
    };
    window.addEventListener("dellics:refresh-data", handleRefresh);
    return () => {
      window.removeEventListener("dellics:refresh-data", handleRefresh);
    };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchBookings();
  };

  const handleCreateOffline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offlineTraveler || !offlineEmail.trim() || !offlineAmount) {
      alert("Traveler name, traveler email, and amount are required.");
      return;
    }

    try {
      const res = await adminApi.post<{ data: any }>("/booking/admin/create-offline", {
        travelerName: offlineTraveler.trim(),
        travelerEmail: offlineEmail.trim().toLowerCase(),
        type: offlineType,
        tripTitle: offlineTitle || `${offlineType} Reservation`,
        amount: Number(offlineAmount) || 0,
        currency: "GHS",
        paymentMethod: offlinePayment,
        notes: offlineNotes.trim() || undefined,
        attachments: offlineAttachments,
        linkedInvoiceId: offlineLinkedInvoiceId || undefined,
        linkedReceiptId: offlineLinkedReceiptId || undefined,
      });

      if (res && res.data) {
        fetchBookings();
      }
      setOfflineSuccess(true);
      setTimeout(() => {
        setOfflineSuccess(false);
        setOfflineModal(false);
        setOfflineTraveler("");
        setOfflineEmail("");
        setOfflineAmount("");
        setOfflineTitle("");
        setOfflineNotes("");
        setOfflineAttachments([]);
        setOfflineLinkedInvoiceId("");
        setOfflineLinkedReceiptId("");
      }, 1200);
    } catch (err: any) {
      alert(`Offline booking creation failed: ${err.message}`);
    }
  };

  const handleDeleteOffline = async (bookingId: string) => {
    const target = bookings.find((b) => b.id === bookingId) || null;
    if (target) {
      setVoidTarget(target);
      setVoidReason("");
    }
  };

  const getProductIcon = (type: string) => {
    switch (type?.toUpperCase()) {
      case "FLIGHT":
        return <Plane className="size-4 text-[#0A0060]" />;
      case "HOTEL":
        return <Building2 className="size-4 text-[#00875A]" />;
      case "PACKAGE":
        return <Package className="size-4 text-[#F4740D]" />;
      case "ESIM":
        return <Smartphone className="size-4 text-purple-600" />;
      default:
        return <Plane className="size-4 text-slate-500" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status?.toUpperCase()) {
      case "CONFIRMED":
        return "bg-emerald-100 text-emerald-800 border-emerald-300";
      case "HELD":
        return "bg-amber-100 text-amber-800 border-amber-300";
      case "COMPLETED":
        return "bg-blue-100 text-blue-800 border-blue-300";
      case "CANCELLED":
        return "bg-rose-100 text-rose-800 border-rose-300";
      default:
        return "bg-slate-100 text-slate-800 border-slate-300";
    }
  };

  return (
    <RoleGuard permission="bookings.view" moduleName="Bookings Hub">
    <div className="space-y-8 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A0060]">
            Bookings Ledger & GDS Pipeline
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Section 5.2 A03: Multi-supplier booking lifecycle across FX Flights, RateHawk Stays, and Packages.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={fetchBookings}
            className="px-3.5 py-2.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setOfflineModal(true)}
            className="px-5 py-2.5 rounded-full bg-[#F4740D] hover:bg-[#d6660b] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 w-fit cursor-pointer"
          >
            <Plus className="size-3.5" />
            <span>Create Offline Booking</span>
          </button>
        </div>
      </div>

      {/* Filter Pipeline Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {PIPELINE_STATUSES.map((status) => (
          <button
            key={status.key}
            onClick={() => setActiveStatus(status.key)}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-all shrink-0 flex items-center gap-2 cursor-pointer ${
              activeStatus === status.key
                ? "bg-[#0A0060] text-white shadow-xs"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            <span>{status.label}</span>
          </button>
        ))}
      </div>

      {/* Search & Dropdown Filters */}
      <form onSubmit={handleSearchSubmit} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Traveler Name, Booking ID, Reference, or Email..."
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-[#0A0060] focus:ring-2 focus:ring-[#0A0060]/10 transition-all"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0A0060] focus:ring-2 focus:ring-[#0A0060]/10 transition-all cursor-pointer"
          >
            <option value="ALL">All Categories</option>
            <option value="FLIGHT">Flights (FX)</option>
            <option value="HOTEL">Hotels (RateHawk)</option>
            <option value="PACKAGE">Tour Packages</option>
            <option value="ESIM">eSIMs (Airalo)</option>
          </select>

          <button
            type="submit"
            className="px-4 py-2.5 bg-[#0A0060] hover:bg-[#140882] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            Search
          </button>
        </div>
      </form>

      {/* Bookings Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4">Booking ID</th>
                <th className="px-6 py-4">Traveler</th>
                <th className="px-6 py-4">Trip & Category</th>
                <th className="px-6 py-4">Financial Volume</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-xs text-slate-400">
                    Loading live bookings from database...
                  </td>
                </tr>
              ) : bookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <Plane className="size-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-slate-700">No bookings matching filter</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">New reservations will appear in real-time.</p>
                  </td>
                </tr>
              ) : (
                bookings.map((booking) => (
                  <tr key={booking.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <Link
                        href={`/bookings/${booking.id}`}
                        className="font-mono font-bold text-[#0A0060] hover:underline block"
                      >
                        {booking.id.slice(0, 8).toUpperCase()}
                      </Link>
                      {booking.supplierRef && (
                        <span className="text-[10px] text-slate-400 block">Ref: {booking.supplierRef}</span>
                      )}
                      <span
                        className={`inline-flex mt-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          booking.source === "MANUAL"
                            ? "bg-amber-50 text-amber-800"
                            : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        {booking.sourceLabel || (booking.source === "MANUAL" ? "Manual" : "Website")}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-bold text-slate-900">{booking.travelerName}</p>
                      <span className="text-[10px] text-slate-500 block">{booking.travelerEmail}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 text-slate-700 font-semibold">
                        {getProductIcon(booking.type)}
                        <span>{booking.tripTitle || booking.type}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-display font-extrabold text-slate-900">
                        {booking.currency} {booking.amount > 0 ? booking.amount.toLocaleString(undefined, { minimumFractionDigits: 2 }) : "Included"}
                      </p>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {booking.paymentReference ? booking.paymentReference.slice(0, 10) + "..." : booking.paymentStatus}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 rounded-full font-bold text-[10px] border ${getStatusBadge(booking.status)}`}>
                        {booking.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-500 text-[11px]">
                      {new Date(booking.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-right space-x-1.5 whitespace-nowrap">
                      <Link
                        href={`/bookings/${booking.id}`}
                        className="px-3 py-1 rounded-full bg-slate-100 hover:bg-[#0A0060] hover:text-white font-bold text-[11px] transition-colors inline-flex items-center gap-1"
                      >
                        <Eye className="size-3" />
                        <span>Detail</span>
                      </Link>
                      {canManage && booking.status !== "VOID" && (
                        <button
                          onClick={() => handleDeleteOffline(booking.id)}
                          className="px-3 py-1 rounded-full bg-amber-50 text-amber-800 hover:bg-amber-600 hover:text-white font-bold text-[11px] transition-colors inline-flex items-center gap-1"
                        >
                          <span>Void</span>
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => setDeleteTarget(booking)}
                          className="px-3 py-1 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white font-bold text-[11px] transition-colors inline-flex items-center gap-1"
                        >
                          <Trash2 className="size-3" />
                          <span>Delete</span>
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

      {/* Create Offline Booking Modal */}
      {offlineModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateOffline}
            className="bg-white rounded-3xl p-6 w-full max-w-lg border border-slate-200 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto mx-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-orange-50 text-[#F4740D]">
                  <Plus className="size-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Create Offline / Walk-in Booking
                  </h3>
                  <p className="text-[11px] text-slate-500">Record cash, corporate invoice, or manual wire bookings.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOfflineModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {offlineSuccess && (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="size-4 text-emerald-600" />
                <span>Offline booking successfully recorded and ticketed!</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Traveler Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ama Serwaa"
                  value={offlineTraveler}
                  onChange={(e) => setOfflineTraveler(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0A0060]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Traveler Email</label>
                  <input
                    type="email"
                    placeholder="ama.s@example.com"
                    value={offlineEmail}
                    onChange={(e) => setOfflineEmail(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-[#0A0060]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Service Type</label>
                  <select
                    value={offlineType}
                    onChange={(e) => setOfflineType(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 cursor-pointer"
                  >
                    <option value="FLIGHT">Flight Reservation</option>
                    <option value="HOTEL">Hotel Accommodation</option>
                    <option value="PACKAGE">Holiday Package</option>
                    <option value="ESIM">eSIM Roaming Data</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Trip Description / Route Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. Accra to London Heathrow (ACC → LHR)"
                  value={offlineTitle}
                  onChange={(e) => setOfflineTitle(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-[#0A0060]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Amount (GHS) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="2500"
                    value={offlineAmount}
                    onChange={(e) => setOfflineAmount(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-[#0A0060]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={offlinePayment}
                    onChange={(e) => setOfflinePayment(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 cursor-pointer"
                  >
                    <option value="CASH_OFFICE">Cash at Office Desk</option>
                    <option value="BANK_WIRE">Bank Wire Transfer (Stanbic/GCB)</option>
                    <option value="POS_TERMINAL">Physical POS Card Terminal</option>
                    <option value="CORP_INVOICE">Corporate Invoice (Net 30)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Linked Invoice (Optional)
                  </label>
                  <select
                    value={offlineLinkedInvoiceId}
                    onFocus={async () => {
                      if (invoicesList.length === 0) {
                        const r = await adminApi.get<{ data: any[] }>("/invoices").catch(() => ({ data: [] }));
                        setInvoicesList(r.data || []);
                      }
                    }}
                    onChange={(e) => setOfflineLinkedInvoiceId(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900"
                  >
                    <option value="">-- None --</option>
                    {invoicesList.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} — {inv.customerName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Linked Receipt (Optional)
                  </label>
                  <select
                    value={offlineLinkedReceiptId}
                    onFocus={async () => {
                      if (receiptsList.length === 0) {
                        const r = await adminApi.get<{ data: any[] }>("/receipts").catch(() => ({ data: [] }));
                        setReceiptsList(r.data || []);
                      }
                    }}
                    onChange={(e) => setOfflineLinkedReceiptId(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900"
                  >
                    <option value="">-- None --</option>
                    {receiptsList.map((rct) => (
                      <option key={rct.id} value={rct.id}>
                        {rct.receiptNumber} — {rct.customerName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={offlineNotes}
                  onChange={(e) => setOfflineNotes(e.target.value)}
                  placeholder="Optional ticket / voucher notes"
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900"
                />
              </div>

              <PrivateAttachmentsField
                entityType="BOOKING"
                value={offlineAttachments}
                onChange={setOfflineAttachments}
                label="Tickets, Vouchers & Confirmations (Private Bucket)"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setOfflineModal(false)}
                className="px-4 py-2 rounded-full border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-[#F4740D] hover:bg-[#d6660b] text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Save & Ticket
              </button>
            </div>
          </form>
        </div>
      )}

      {voidTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <h3 className="text-base font-bold text-slate-900">
              Void Offline Booking ({voidTarget.travelerName})
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!voidReason.trim()) return;
                try {
                  await adminApi.post(`/booking/admin/offline/${voidTarget.id}/void`, {
                    reason: voidReason.trim(),
                  });
                  setVoidTarget(null);
                  setVoidReason("");
                  fetchBookings();
                } catch (err: any) {
                  alert(err?.message || "Failed to void booking.");
                }
              }}
              className="space-y-3"
            >
              <input
                type="text"
                required
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Reason for voiding *"
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setVoidTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white"
                >
                  Confirm Void
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <h3 className="text-base font-bold text-rose-700">
              Delete Booking Permanently?
            </h3>
            <p className="text-slate-600">
              This permanently deletes the booking for <strong>{deleteTarget.travelerName}</strong> ({deleteTarget.tripTitle || deleteTarget.type}) and its private attached files. Bookings with a successful payment or linked paid invoice/receipt cannot be deleted — use <strong>Void</strong> instead so Finance totals remain accurate.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  try {
                    setDeleting(true);
                    await adminApi.delete(`/booking/admin/${deleteTarget.id}`);
                    setDeleteTarget(null);
                    fetchBookings();
                  } catch (err: any) {
                    alert(err?.message || "Failed to delete booking.");
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </RoleGuard>
  );
}

