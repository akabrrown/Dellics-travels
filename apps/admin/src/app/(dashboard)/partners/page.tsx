"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Handshake,
  Plus,
  Search,
  Edit3,
  Trash2,
  Power,
  Globe,
  CheckCircle2,
  AlertCircle,
  X,
  Upload,
  Tag,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import { getAdminSession } from "@/lib/auth";
import { useRole } from "@/lib/roles";
import { RoleGuard } from "@/components/role-guard";

interface Partner {
  id: string;
  name: string;
  type: string;
  types: string[];
  logoUrl: string;
  website: string;
  contactPerson: string;
  email: string;
  phone: string;
  notes: string;
  showOnWebsite: boolean;
  isActive: boolean;
  invoiceCount: number;
}

const SUGGESTED_PARTNER_TYPES = [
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

const EMPTY_FORM = {
  name: "",
  types: ["GDS / Booking System"] as string[],
  logoUrl: "",
  website: "",
  contactPerson: "",
  email: "",
  phone: "",
  notes: "",
  showOnWebsite: false,
  isActive: true,
};

export default function TravelPartnersPage() {
  const { checkPermission } = useRole();
  const canManage = checkPermission("partners.manage");
  const canRemove = checkPermission("partners.remove");

  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [customTypeInput, setCustomTypeInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Validation state
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formBannerError, setFormBannerError] = useState("");
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4500);
  };

  const fetchPartners = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminApi.get<{ data: Partner[] }>("/partners");
      setPartners(res?.data || []);
    } catch (err: any) {
      showToast(err?.message || "Failed to load travel partners.", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPartners();
  }, [fetchPartners]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, types: ["GDS / Booking System"] });
    setCustomTypeInput("");
    setFieldErrors({});
    setFormBannerError("");
    setModalOpen(true);
  };

  const openEdit = (p: Partner) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      types: p.types && p.types.length > 0 ? p.types : p.type ? [p.type] : ["Other"],
      logoUrl: p.logoUrl,
      website: p.website,
      contactPerson: p.contactPerson,
      email: p.email,
      phone: p.phone,
      notes: p.notes,
      showOnWebsite: p.showOnWebsite,
      isActive: p.isActive,
    });
    setCustomTypeInput("");
    setFieldErrors({});
    setFormBannerError("");
    setModalOpen(true);
  };

  const toggleTypeTag = (tag: string) => {
    const clean = tag.trim();
    if (!clean) return;
    setFieldErrors((prev) => ({ ...prev, types: "" }));
    setForm((prev) => {
      const exists = prev.types.some((t) => t.toLowerCase() === clean.toLowerCase());
      if (exists) {
        return {
          ...prev,
          types: prev.types.filter((t) => t.toLowerCase() !== clean.toLowerCase()),
        };
      }
      return { ...prev, types: [...prev.types, clean] };
    });
  };

  const handleAddCustomType = () => {
    const clean = customTypeInput.trim();
    if (!clean) return;
    if (!form.types.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setForm((prev) => ({ ...prev, types: [...prev.types, clean] }));
      setFieldErrors((prev) => ({ ...prev, types: "" }));
    }
    setCustomTypeInput("");
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const allowedTypes = ["image/png", "image/jpeg", "image/svg+xml", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      showToast("Logo must be PNG, JPG, SVG, or WEBP.", "error");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast("Logo file size must be 2 MB or less.", "error");
      return;
    }

    try {
      setUploadingLogo(true);
      const token = getAdminSession()?.token;
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload?scope=partners", {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || "Upload failed");
      }
      setForm((prev) => ({ ...prev, logoUrl: data.url }));
      showToast("Logo uploaded.");
    } catch (err: any) {
      showToast(err?.message || "Failed to upload logo.", "error");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};

    if (!form.name.trim()) {
      errs.name = "Partner name is required";
    }
    if (form.types.length === 0) {
      errs.types = "Select or add at least one partner type";
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errs.email = "Enter a valid email address";
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormBannerError("Please fill in the highlighted fields");
      modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      if (errs.name) nameInputRef.current?.focus();
      else if (errs.email) emailInputRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setFormBannerError("");

    try {
      setSaving(true);
      const payload = {
        name: form.name.trim(),
        types: form.types,
        type: form.types[0] || "Other",
        logoUrl: form.logoUrl.trim() || undefined,
        website: form.website.trim() || undefined,
        contactPerson: form.contactPerson.trim() || undefined,
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        notes: form.notes.trim() || undefined,
        showOnWebsite: form.showOnWebsite,
        isActive: form.isActive,
      };
      if (editingId) {
        await adminApi.patch(`/partners/${editingId}`, payload);
        showToast("Travel partner updated.");
      } else {
        await adminApi.post("/partners", payload);
        showToast("Travel partner added.");
      }
      setModalOpen(false);
      await fetchPartners();
    } catch (err: any) {
      setFormBannerError(err?.message || "Failed to save travel partner.");
      modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (p: Partner) => {
    try {
      await adminApi.patch(`/partners/${p.id}`, { isActive: !p.isActive });
      showToast(p.isActive ? `${p.name} deactivated.` : `${p.name} reactivated.`);
      await fetchPartners();
    } catch (err: any) {
      showToast(err?.message || "Failed to update partner status.", "error");
    }
  };

  const handleRemove = async (p: Partner) => {
    const promptMsg =
      p.invoiceCount > 0
        ? `"${p.name}" is used on ${p.invoiceCount} invoice(s) and will be deactivated instead of deleted. Continue?`
        : `Permanently delete travel partner "${p.name}"?`;
    if (!confirm(promptMsg)) return;
    try {
      const res = await adminApi.delete<{ message?: string }>(`/partners/${p.id}`);
      showToast(res?.message || "Travel partner removed.");
      await fetchPartners();
    } catch (err: any) {
      showToast(err?.message || "Failed to remove travel partner.", "error");
    }
  };

  const allKnownTypes = Array.from(
    new Set([
      ...SUGGESTED_PARTNER_TYPES,
      ...partners.flatMap((p) => (p.types?.length ? p.types : p.type ? [p.type] : [])),
    ])
  );

  const filtered = partners.filter((p) => {
    const pTypes = p.types?.length ? p.types : p.type ? [p.type] : [];
    const matchesType =
      typeFilter === "ALL" ||
      pTypes.some((t) => t.toLowerCase() === typeFilter.toLowerCase());
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.contactPerson.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q) ||
      pTypes.some((t) => t.toLowerCase().includes(q));
    return matchesType && matchesSearch;
  });

  return (
    <RoleGuard permission="partners.view">
      <div className="space-y-6">
        {toast && (
          <div
            className={`fixed top-5 right-5 z-[70] flex items-center gap-2 px-4 py-3 rounded-2xl shadow-lg text-xs font-bold ${
              toast.type === "error"
                ? "bg-rose-600 text-white"
                : "bg-emerald-600 text-white"
            }`}
          >
            {toast.type === "error" ? (
              <AlertCircle className="size-4" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            <span>{toast.msg}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0A0060] flex items-center gap-2.5">
              <Handshake className="size-6 text-[#F4740D]" />
              <span>Travel Partners</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Manage GDS systems (e.g. Amadeus), airlines, hotel suppliers, and travel partners. Active partners appear in the Manual Invoices dropdown.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0A0060] hover:bg-[#120088] text-white text-xs font-bold shadow-sm transition-colors"
            >
              <Plus className="size-4" />
              <span>Add Travel Partner</span>
            </button>
          )}
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search partner name, type, contact, or email..."
              className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2 text-xs text-slate-900 focus:border-[#0A0060] focus:outline-none"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-[#0A0060] focus:outline-none"
          >
            <option value="ALL">All Types</option>
            {allKnownTypes.map((label) => (
              <option key={label} value={label}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Loading travel partners...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No travel partners found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-4">Partner</th>
                    <th className="py-3 px-4">Types</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Website</th>
                    <th className="py-3 px-4">Invoices</th>
                    <th className="py-3 px-4">Status</th>
                    {(canManage || canRemove) && <th className="py-3 px-4 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.map((p) => {
                    const pTypes = p.types?.length ? p.types : p.type ? [p.type] : ["Other"];
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            {p.logoUrl ? (
                              <img
                                src={p.logoUrl}
                                alt={p.name}
                                className="size-8 rounded-lg object-contain border border-slate-200 bg-white p-0.5"
                              />
                            ) : (
                              <div className="size-8 rounded-lg bg-[#0A0060]/10 text-[#0A0060] font-bold flex items-center justify-center text-xs">
                                {p.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <div className="font-bold text-slate-900">{p.name}</div>
                              {p.notes && (
                                <div className="text-[11px] text-slate-400 truncate max-w-[220px]">
                                  {p.notes}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1 max-w-[240px]">
                            {pTypes.map((t) => (
                              <span
                                key={t}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {p.contactPerson && <div className="font-semibold">{p.contactPerson}</div>}
                          {p.email && <div className="text-[11px]">{p.email}</div>}
                          {p.phone && <div className="text-[11px] text-slate-400">{p.phone}</div>}
                          {!p.contactPerson && !p.email && !p.phone && "—"}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-1">
                            {p.website ? (
                              <a
                                href={p.website}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[#0A0060] hover:underline font-medium"
                              >
                                <Globe className="size-3" />
                                <span className="truncate max-w-[140px]">Website</span>
                              </a>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                            {p.showOnWebsite && (
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full w-fit">
                                Shown on website
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-700">
                          {p.invoiceCount}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              p.isActive
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {p.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        {(canManage || canRemove) && (
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => openEdit(p)}
                                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                                  title="Edit"
                                >
                                  <Edit3 className="size-3.5" />
                                </button>
                              )}
                              {canRemove && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleActive(p)}
                                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                                    title={p.isActive ? "Deactivate" : "Reactivate"}
                                  >
                                    <Power className="size-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemove(p)}
                                    className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                                    title={p.invoiceCount > 0 ? "Deactivate (used on invoices)" : "Delete"}
                                  >
                                    <Trash2 className="size-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {modalOpen && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div
              ref={modalBodyRef}
              className="bg-white rounded-3xl p-6 max-w-xl w-full border border-slate-200 shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-[#0A0060]">
                  {editingId ? "Edit Travel Partner" : "Add Travel Partner"}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1 rounded-full hover:bg-slate-100 text-slate-500"
                >
                  <X className="size-4" />
                </button>
              </div>

              {formBannerError && (
                <div className="mb-4 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{formBannerError}</span>
                </div>
              )}

              <form onSubmit={handleSave} noValidate className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Partner Name *</label>
                  <input
                    ref={nameInputRef}
                    type="text"
                    value={form.name}
                    onChange={(e) => {
                      setForm({ ...form, name: e.target.value });
                      if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: "" }));
                    }}
                    placeholder="e.g. Amadeus"
                    className={`w-full rounded-xl border px-3 py-2 text-slate-900 ${
                      fieldErrors.name ? "border-rose-500 bg-rose-50/40" : "border-slate-300"
                    }`}
                  />
                  {fieldErrors.name && (
                    <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.name}</p>
                  )}
                </div>

                {/* Multi-select + Type-in Partner Types */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Partner Types * <span className="font-normal text-slate-400">(select one or more, or type a new one)</span>
                  </label>
                  <div
                    className={`rounded-2xl border p-3 space-y-2.5 ${
                      fieldErrors.types ? "border-rose-500 bg-rose-50/40" : "border-slate-200 bg-slate-50/60"
                    }`}
                  >
                    {form.types.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {form.types.map((t) => (
                          <span
                            key={t}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#0A0060] text-white"
                          >
                            <Tag className="size-3" />
                            <span>{t}</span>
                            <button
                              type="button"
                              onClick={() => toggleTypeTag(t)}
                              className="hover:text-amber-300 ml-0.5"
                              title="Remove type"
                            >
                              <X className="size-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      {SUGGESTED_PARTNER_TYPES.map((opt) => {
                        const selected = form.types.some(
                          (t) => t.toLowerCase() === opt.toLowerCase()
                        );
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => toggleTypeTag(opt)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                              selected
                                ? "bg-[#0A0060]/10 border-[#0A0060] text-[#0A0060]"
                                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {selected ? "✓ " : "+ "}
                            {opt}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={customTypeInput}
                        onChange={(e) => setCustomTypeInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCustomType();
                          }
                        }}
                        placeholder="Type a custom partner type and press Add..."
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 bg-white text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomType}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-white font-bold hover:bg-slate-900"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                  {fieldErrors.types && (
                    <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.types}</p>
                  )}
                </div>

                {/* Logo URL + Upload Logo */}
                <div className="space-y-2">
                  <label className="block font-bold text-slate-700">Logo URL</label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={form.logoUrl}
                      onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                      placeholder="https://... or upload an image"
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
                    />
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".png,.jpg,.jpeg,.svg,.webp,image/png,image/jpeg,image/svg+xml,image/webp"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 disabled:opacity-60"
                    >
                      <Upload className="size-3.5" />
                      <span>{uploadingLogo ? "Uploading..." : "Upload logo"}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400">PNG, JPG, SVG or WEBP, max 2 MB.</p>
                  {form.logoUrl && (
                    <div className="flex items-center gap-3 p-2 bg-slate-50 rounded-xl border border-slate-200 w-fit">
                      <img
                        src={form.logoUrl}
                        alt="Logo preview"
                        className="h-10 w-16 object-contain rounded bg-white border border-slate-200 p-1"
                      />
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, logoUrl: "" })}
                        className="text-[11px] text-rose-600 font-semibold hover:underline"
                      >
                        Remove logo
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Website</label>
                  <input
                    type="text"
                    value={form.website}
                    onChange={(e) => setForm({ ...form, website: e.target.value })}
                    placeholder="https://amadeus.com"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Contact Person</label>
                    <input
                      type="text"
                      value={form.contactPerson}
                      onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Email</label>
                    <input
                      ref={emailInputRef}
                      type="email"
                      value={form.email}
                      onChange={(e) => {
                        setForm({ ...form, email: e.target.value });
                        if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: "" }));
                      }}
                      className={`w-full rounded-xl border px-3 py-2 text-slate-900 ${
                        fieldErrors.email ? "border-rose-500 bg-rose-50/40" : "border-slate-300"
                      }`}
                    />
                    {fieldErrors.email && (
                      <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.email}</p>
                    )}
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Phone</label>
                    <input
                      type="text"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Notes</label>
                  <textarea
                    rows={2}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>

                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.showOnWebsite}
                      onChange={(e) => setForm({ ...form, showOnWebsite: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    <span>Show on website</span>
                  </label>
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    <span>Active</span>
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-full border border-slate-200 font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-full bg-[#0A0060] hover:bg-[#120088] text-white font-bold disabled:opacity-60"
                  >
                    {saving ? "Saving..." : editingId ? "Save Changes" : "Add Partner"}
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
