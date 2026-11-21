"use client";

import React, { useState, useEffect } from "react";
import {
  Award,
  ShieldCheck,
  Building2,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Globe,
  ExternalLink,
  MapPin,
  Save,
  Eye,
  EyeOff
} from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

interface ClaimsState {
  visaSuccessRate: string;
  visaSuccessEvidence: string;
  partnerUnisCount: string;
  partnerUnisEvidence: string;
  updatedAt?: string | null;
}

interface OfficialPartner {
  id: string;
  name: string;
  country: string;
  logoUrl?: string;
  websiteUrl?: string;
  partnershipTier?: string;
  accreditationNote?: string;
  isActive: boolean;
  createdAt?: string;
}

export function ConsultantClaimsAndPartnersManager() {
  const [claims, setClaims] = useState<ClaimsState>({
    visaSuccessRate: "",
    visaSuccessEvidence: "",
    partnerUnisCount: "",
    partnerUnisEvidence: "",
  });
  const [claimsLoading, setClaimsLoading] = useState(true);
  const [claimsSaving, setClaimsSaving] = useState(false);
  const [claimsFeedback, setClaimsFeedback] = useState<string | null>(null);

  const [partners, setPartners] = useState<OfficialPartner[]>([]);
  const [partnersLoading, setPartnersLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPartner, setEditingPartner] = useState<OfficialPartner | null>(null);
  const [partnerFormData, setPartnerFormData] = useState({
    name: "",
    country: "",
    logoUrl: "",
    websiteUrl: "",
    partnershipTier: "Official Representative",
    accreditationNote: "",
  });
  const [partnerSaving, setPartnerSaving] = useState(false);
  const [partnerFeedback, setPartnerFeedback] = useState<string | null>(null);

  useEffect(() => {
    fetchClaims();
    fetchPartners();
  }, []);

  const fetchClaims = async () => {
    setClaimsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/study/claims`);
      if (res.ok) {
        const data = await res.json();
        setClaims({
          visaSuccessRate: data.visaSuccessRate || "",
          visaSuccessEvidence: data.visaSuccessEvidence || "",
          partnerUnisCount: data.partnerUnisCount || "",
          partnerUnisEvidence: data.partnerUnisEvidence || "",
          updatedAt: data.updatedAt || null,
        });
      }
    } catch {
      // Ignore
    } finally {
      setClaimsLoading(false);
    }
  };

  const fetchPartners = async () => {
    setPartnersLoading(true);
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("admin_access_token") : null;
      const res = await fetch(`${API_BASE}/study/official-partners/admin`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const data = await res.json();
        setPartners(Array.isArray(data) ? data : []);
      }
    } catch {
      // Ignore
    } finally {
      setPartnersLoading(false);
    }
  };

  const handleSaveClaims = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimsSaving(true);
    setClaimsFeedback(null);
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("admin_access_token") : null;
      const res = await fetch(`${API_BASE}/study/claims`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(claims),
      });

      if (res.ok) {
        setClaimsFeedback("Marketing claims & evidence notes saved successfully!");
        fetchClaims();
      } else {
        setClaimsFeedback("Failed to save claims. Please check your admin permissions.");
      }
    } catch {
      setClaimsFeedback("Network error saving claims.");
    } finally {
      setClaimsSaving(false);
    }
  };

  const handleOpenAddModal = () => {
    setEditingPartner(null);
    setPartnerFormData({
      name: "",
      country: "",
      logoUrl: "",
      websiteUrl: "",
      partnershipTier: "Official Representative",
      accreditationNote: "",
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (p: OfficialPartner) => {
    setEditingPartner(p);
    setPartnerFormData({
      name: p.name,
      country: p.country,
      logoUrl: p.logoUrl || "",
      websiteUrl: p.websiteUrl || "",
      partnershipTier: p.partnershipTier || "Official Representative",
      accreditationNote: p.accreditationNote || "",
    });
    setIsModalOpen(true);
  };

  const handleSavePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerFormData.name.trim() || !partnerFormData.country.trim()) return;

    setPartnerSaving(true);
    setPartnerFeedback(null);
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("admin_access_token") : null;
      const url = editingPartner
        ? `${API_BASE}/study/official-partners/${editingPartner.id}`
        : `${API_BASE}/study/official-partners`;
      const method = editingPartner ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(partnerFormData),
      });

      if (res.ok) {
        setIsModalOpen(false);
        fetchPartners();
      } else {
        setPartnerFeedback("Failed to save partner university.");
      }
    } catch {
      setPartnerFeedback("Network error saving partner university.");
    } finally {
      setPartnerSaving(false);
    }
  };

  const handleDeletePartner = async (id: string) => {
    if (!confirm("Are you sure you want to remove this official partner university?")) return;
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("admin_access_token") : null;
      const res = await fetch(`${API_BASE}/study/official-partners/${id}`, {
        method: "DELETE",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        fetchPartners();
      }
    } catch {
      // Ignore
    }
  };

  const isVisaLive = !!(claims.visaSuccessRate.trim() && claims.visaSuccessEvidence.trim());
  const isPartnerCountLive = !!(claims.partnerUnisCount.trim() && claims.partnerUnisEvidence.trim());

  return (
    <div className="space-y-10">
      {/* SECTION 1: PUBLIC CLAIMS & EVIDENCE NOTE MANAGER */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700 mb-1">
              <Award className="w-4 h-4 text-amber-600" />
              <span>Public Claims &amp; Evidence Control</span>
            </div>
            <h2 className="text-xl font-display font-bold text-slate-900">
              Marketing Claims &amp; Substantiation Notes
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
              In strict accordance with consumer protection and advertising integrity standards, numerical claims are <strong>automatically hidden on the public site</strong> until both the figure and its source/evidence note are supplied.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 self-start sm:self-auto font-mono">
            Advertising Gate
          </span>
        </div>

        {claimsFeedback && (
          <div className="mt-4 p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
            <span>{claimsFeedback}</span>
          </div>
        )}

        <form onSubmit={handleSaveClaims} className="mt-6 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* Visa Success Rate Claim */}
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-navy uppercase tracking-wider">
                  Visa Success Rate Metric
                </span>
                {isVisaLive ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100/80 px-2.5 py-0.5 rounded-full border border-emerald-300">
                    <Eye className="w-3 h-3" /> Live on Public Site
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-200/80 px-2.5 py-0.5 rounded-full">
                    <EyeOff className="w-3 h-3" /> Hidden from Public
                  </span>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Metric Claim (e.g. 97.4%)
                </label>
                <input
                  type="text"
                  value={claims.visaSuccessRate}
                  onChange={(e) => setClaims({ ...claims, visaSuccessRate: e.target.value })}
                  placeholder="Leave blank to keep hidden"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#0A0060]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Source / Evidence Note *
                </label>
                <textarea
                  rows={2}
                  value={claims.visaSuccessEvidence}
                  onChange={(e) => setClaims({ ...claims, visaSuccessEvidence: e.target.value })}
                  placeholder="e.g. Based on 124 study visa applications processed in 2024-2025 cohort"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#0A0060]"
                />
                <span className="text-[10px] text-slate-500 block mt-1">
                  * Metric will stay hidden on the public site unless this evidence note is filled in.
                </span>
              </div>
            </div>

            {/* Partner Universities Count Claim */}
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-navy uppercase tracking-wider">
                  Partner Universities Metric
                </span>
                {isPartnerCountLive ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100/80 px-2.5 py-0.5 rounded-full border border-emerald-300">
                    <Eye className="w-3 h-3" /> Live on Public Site
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-200/80 px-2.5 py-0.5 rounded-full">
                    <EyeOff className="w-3 h-3" /> Hidden from Public
                  </span>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Metric Claim (e.g. 150+)
                </label>
                <input
                  type="text"
                  value={claims.partnerUnisCount}
                  onChange={(e) => setClaims({ ...claims, partnerUnisCount: e.target.value })}
                  placeholder="Leave blank to keep hidden"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#0A0060]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Source / Evidence Note *
                </label>
                <textarea
                  rows={2}
                  value={claims.partnerUnisEvidence}
                  onChange={(e) => setClaims({ ...claims, partnerUnisEvidence: e.target.value })}
                  placeholder="e.g. Direct institutional agreements and recognized pathway provider networks"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#0A0060]"
                />
                <span className="text-[10px] text-slate-500 block mt-1">
                  * Metric will stay hidden on the public site unless this evidence note is filled in.
                </span>
              </div>
            </div>

          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={claimsSaving}
              className="px-6 py-2.5 rounded-xl bg-[#0A0060] hover:bg-[#070044] text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {claimsSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Marketing Claims &amp; Evidence</span>
            </button>
          </div>
        </form>
      </div>

      {/* SECTION 2: OFFICIAL PARTNER UNIVERSITIES (ADMIN-MANAGED) */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Direct Representation Roster</span>
            </div>
            <h2 className="text-xl font-display font-bold text-slate-900">
              Official Partner Universities
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
              These are accredited institutions with direct representation agreements with Dellics Education Consult. They are displayed with their official logos on the public website separately from universities for which we offer admissions advisory.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Official Partner</span>
          </button>
        </div>

        {partnersLoading ? (
          <div className="py-12 flex justify-center items-center text-slate-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-xs">Loading official partners...</span>
          </div>
        ) : partners.length === 0 ? (
          <div className="py-12 text-center max-w-md mx-auto space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <Building2 className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-slate-800 text-sm">No Official Partners Added Yet</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              When you add official partner universities with direct agreements and logos, they will appear in the dedicated &ldquo;Official Partner Universities&rdquo; section on the public site.
            </p>
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="mt-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add First Official Partner</span>
            </button>
          </div>
        ) : (
          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                  <th className="pb-3 px-3">Institution</th>
                  <th className="pb-3 px-3">Country</th>
                  <th className="pb-3 px-3">Partnership Tier</th>
                  <th className="pb-3 px-3">Agreement Note</th>
                  <th className="pb-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {partners.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                          {p.logoUrl ? (
                            <img src={p.logoUrl} alt={p.name} className="w-full h-full object-contain" />
                          ) : (
                            <Building2 className="w-5 h-5 text-slate-400" />
                          )}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">{p.name}</div>
                          {p.websiteUrl && (
                            <a
                              href={p.websiteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-blue-600 hover:underline flex items-center gap-1"
                            >
                              <span>Website</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-slate-700">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-brand-orange shrink-0" />
                        <span>{p.country}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {p.partnershipTier || "Official Representative"}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-slate-500 max-w-xs truncate" title={p.accreditationNote || ""}>
                      {p.accreditationNote || "Direct agreement"}
                    </td>
                    <td className="py-3.5 px-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(p)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-navy transition-colors cursor-pointer"
                          title="Edit Partner"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePartner(p.id)}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                          title="Delete Partner"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL: ADD / EDIT OFFICIAL PARTNER */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200">
            <h3 className="text-lg font-display font-bold text-navy mb-1">
              {editingPartner ? "Edit Official Partner University" : "Add Official Partner University"}
            </h3>
            <p className="text-xs text-slate-500 mb-6">
              Enter official representation details and institution logo.
            </p>

            {partnerFeedback && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs font-medium">
                {partnerFeedback}
              </div>
            )}

            <form onSubmit={handleSavePartner} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Institution Name *</label>
                <input
                  type="text"
                  required
                  value={partnerFormData.name}
                  onChange={(e) => setPartnerFormData({ ...partnerFormData, name: e.target.value })}
                  placeholder="e.g. University of Central Lancashire"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0A0060]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Country *</label>
                <input
                  type="text"
                  required
                  value={partnerFormData.country}
                  onChange={(e) => setPartnerFormData({ ...partnerFormData, country: e.target.value })}
                  placeholder="e.g. United Kingdom"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0A0060]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Logo URL (or uploaded logo image path)</label>
                <input
                  type="text"
                  value={partnerFormData.logoUrl}
                  onChange={(e) => setPartnerFormData({ ...partnerFormData, logoUrl: e.target.value })}
                  placeholder="https://... or /universities/logo.png"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0A0060]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Partnership Tier</label>
                  <select
                    value={partnerFormData.partnershipTier}
                    onChange={(e) => setPartnerFormData({ ...partnerFormData, partnershipTier: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0A0060]"
                  >
                    <option value="Official Representative">Official Representative</option>
                    <option value="Direct Recruitment Partner">Direct Recruitment Partner</option>
                    <option value="Pathway Consortium Partner">Pathway Consortium Partner</option>
                    <option value="Strategic Global Partner">Strategic Global Partner</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Official Website URL</label>
                  <input
                    type="url"
                    value={partnerFormData.websiteUrl}
                    onChange={(e) => setPartnerFormData({ ...partnerFormData, websiteUrl: e.target.value })}
                    placeholder="https://www.uclan.ac.uk"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0A0060]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Agreement / Accreditation Note</label>
                <input
                  type="text"
                  value={partnerFormData.accreditationNote}
                  onChange={(e) => setPartnerFormData({ ...partnerFormData, accreditationNote: e.target.value })}
                  placeholder="e.g. Formal admissions agreement ref: DELLICS-UK-2025"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0A0060]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={partnerSaving}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {partnerSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingPartner ? "Update Partner" : "Add Partner"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
