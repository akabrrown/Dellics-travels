"use client";

import React, { useState } from "react";
import { Upload, FileText, ExternalLink, X } from "lucide-react";
import { ADMIN_CONFIG } from "@/lib/config";
import { getAdminSession } from "@/lib/auth";

export interface PrivateAttachmentMeta {
  id: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
}

export function PrivateAttachmentsField({
  entityType,
  entityId = "draft",
  value,
  onChange,
  readOnly = false,
  label = "Private Attachments (PNG, JPG, WEBP, PDF — max 5 MB)",
}: {
  entityType: "VISA_CASE" | "CUSTOMER" | "LEAD" | "INQUIRY" | "BOOKING" | "HR_DOCUMENT" | "HR_POLICY" | "HR_CV" | "FINANCE_ENTRY";
  entityId?: string;
  value: PrivateAttachmentMeta[];
  onChange?: (next: PrivateAttachmentMeta[]) => void;
  readOnly?: boolean;
  label?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onChange) return;
    setError("");
    try {
      setUploading(true);
      const session = getAdminSession();
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(
        `${ADMIN_CONFIG.apiUrl}/attachments/upload?entityType=${encodeURIComponent(
          entityType,
        )}&entityId=${encodeURIComponent(entityId)}`,
        {
          method: "POST",
          headers: session?.token ? { Authorization: `Bearer ${session.token}` } : undefined,
          credentials: "include",
          body: fd,
        },
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.message || json?.error || "Upload failed");
      }
      onChange([
        ...value,
        {
          id: json.data.id,
          name: json.data.name,
          mimeType: json.data.mimeType,
          sizeBytes: json.data.sizeBytes,
        },
      ]);
    } catch (err: any) {
      setError(err?.message || "Failed to upload private attachment.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleOpen = async (attId: string) => {
    setError("");
    try {
      const session = getAdminSession();
      const res = await fetch(
        `${ADMIN_CONFIG.apiUrl}/attachments/${encodeURIComponent(attId)}/signed-url`,
        {
          headers: session?.token ? { Authorization: `Bearer ${session.token}` } : undefined,
          credentials: "include",
        },
      );
      const json = await res.json();
      if (!res.ok || !json?.data?.url) {
        throw new Error(json?.message || "Could not generate expiring link.");
      }
      window.open(json.data.url, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      setError(err?.message || "Failed to open attachment.");
    }
  };

  return (
    <div className="space-y-1.5">
      {!readOnly && (
        <div className="flex items-center justify-between gap-2">
          <span className="block text-xs font-semibold text-slate-700">{label}</span>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
            <Upload className="h-3.5 w-3.5" />
            {uploading ? "Uploading..." : "Attach file"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              className="hidden"
              disabled={uploading}
              onChange={handleUpload}
            />
          </label>
        </div>
      )}

      {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((att, idx) => (
            <span
              key={att.id || idx}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700"
            >
              <FileText className="h-3 w-3 text-slate-500" />
              <button
                type="button"
                onClick={() => att.id && handleOpen(att.id)}
                className="inline-flex items-center gap-1 font-medium text-[#0A0060] hover:underline"
                title="Open with expiring private link"
              >
                <span>{att.name}</span>
                <ExternalLink className="h-3 w-3" />
              </button>
              {!readOnly && onChange && (
                <button
                  type="button"
                  onClick={() => onChange(value.filter((_, i) => i !== idx))}
                  className="text-slate-400 hover:text-rose-600"
                  title="Remove attachment"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
