"use client";

import React, { useEffect, useState } from "react";
import { Search, Download, RefreshCw, Shield } from "lucide-react";
import { RoleGuard } from "@/components/role-guard";
import { adminApi } from "@/lib/api";

interface AuditLogEntry {
  id: string;
  actorId: string | null;
  actorEmail: string;
  action: string;
  targetUserId: string | null;
  targetEmail: string | null;
  details: Record<string, any> | null;
  createdAt: string;
}

export default function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");

  const loadLogs = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (actionFilter !== "ALL") params.set("action", actionFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await adminApi.get<{ data: AuditLogEntry[] }>(
        `/roles/audit-logs${params.toString() ? `?${params.toString()}` : ""}`
      );
      setLogs(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [actionFilter]);

  const exportCsv = () => {
    const headers = ["Timestamp", "Actor Email", "Action", "Target Email", "Details"];
    const rows = logs.map((l) => [
      l.createdAt,
      l.actorEmail,
      l.action,
      l.targetEmail || "",
      JSON.stringify(l.details || {}),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dellics-admin-audit-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <RoleGuard permission="audit.view" moduleName="Audit Log">
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0A0060]">
              System Audit Trail &amp; Admin Activity Log
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Tamper-evident record of staff additions, role changes, password resets, deactivations, and removals.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadLogs}
              className="px-3.5 py-2 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-700 flex items-center gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={logs.length === 0}
              className="px-4 py-2 rounded-full bg-[#0A0060] hover:bg-[#140882] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="size-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") loadLogs();
              }}
              placeholder="Search actor email, target email, or action..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-[#0A0060]"
            />
          </div>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
          >
            <option value="ALL">All Actions</option>
            <option value="ADMIN_USER_ADDED">Staff Added</option>
            <option value="ADMIN_ROLE_UPDATED">Role Reassigned</option>
            <option value="ADMIN_PASSWORD_RESET">Password Reset (Admin)</option>
            <option value="ADMIN_PASSWORD_CHANGED">Password Changed</option>
            <option value="ADMIN_DEACTIVATED">Account Deactivated</option>
            <option value="ADMIN_REACTIVATED">Account Reactivated</option>
            <option value="ADMIN_REMOVED_FROM_TEAM">Removed from Team</option>
            <option value="ADMIN_USER_DELETED">User Deleted</option>
            <option value="ROLE_CREATED">Role Created</option>
            <option value="ROLE_PERMISSIONS_UPDATED">Role Permissions Edited</option>
            <option value="ROLE_DELETED">Role Deleted</option>
            <option value="TEST_DATA_CLEARED">Test Data Cleared</option>
            <option value="CUSTOMER_DELETED">Customer Deleted</option>
            <option value="BOOKING_DELETED">Booking Deleted</option>
            <option value="VISA_CASE_DELETED">Visa Case Deleted</option>
          </select>

          <button
            type="button"
            onClick={loadLogs}
            className="px-4 py-2 rounded-xl bg-[#0A0060] text-white text-xs font-bold"
          >
            Search
          </button>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-4">Timestamp</th>
                  <th className="px-5 py-4">Actor</th>
                  <th className="px-5 py-4">Action</th>
                  <th className="px-5 py-4">Target User</th>
                  <th className="px-5 py-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3.5 text-slate-500 whitespace-nowrap">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {entry.actorEmail}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                        <Shield className="size-3" />
                        {entry.action}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">
                      {entry.targetEmail || "—"}
                      {entry.action.includes("DELETED") && (
                        <span className="ml-2 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                          This record no longer exists
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[11px] text-slate-500 max-w-xs truncate">
                      {entry.details ? JSON.stringify(entry.details) : "—"}
                    </td>
                  </tr>
                ))}
                {!loading && logs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-slate-400">
                      No audit log entries recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </RoleGuard>
  );
}
