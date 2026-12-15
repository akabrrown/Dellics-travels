"use client";

import React, { useEffect, useState } from "react";
import {
  ShieldCheck,
  UserPlus,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  PenTool,
  Check,
  RefreshCw,
  Users,
  Shield,
  KeyRound,
  UserX,
  UserCheck,
  Edit3,
  AlertTriangle,
  X,
} from "lucide-react";
import { RoleGuard } from "@/components/role-guard";
import {
  useRole,
  PERMISSION_CATALOG,
  AdminRole,
  PermissionDefinition,
} from "@/lib/roles";
import { getAdminSession } from "@/lib/auth";
import { adminApi } from "@/lib/api";

interface TeamMember {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleTitle: string;
  status: "ACTIVE" | "INVITED" | "DEACTIVATED";
  otpEnabled: boolean;
  mustChangePassword?: boolean;
  lastLogin: string;
}

const COLOR_OPTIONS = [
  { id: "purple", label: "Purple (Executive)", badge: "bg-purple-100 text-purple-800 border-purple-300" },
  { id: "blue", label: "Blue (Operations)", badge: "bg-blue-100 text-blue-800 border-blue-300" },
  { id: "emerald", label: "Emerald (Support)", badge: "bg-emerald-100 text-emerald-800 border-emerald-300" },
  { id: "amber", label: "Amber (Finance)", badge: "bg-amber-100 text-amber-800 border-amber-300" },
  { id: "cyan", label: "Cyan (Consult)", badge: "bg-cyan-100 text-cyan-800 border-cyan-300" },
  { id: "rose", label: "Rose (Security)", badge: "bg-rose-100 text-rose-800 border-rose-300" },
  { id: "slate", label: "Slate (Custom)", badge: "bg-slate-100 text-slate-800 border-slate-300" },
];

const CATEGORIES: Array<PermissionDefinition["category"]> = [
  "Core",
  "Content & Commerce",
  "Operations & Support",
  "Finance & System",
  "Invoices",
  "Travel Partners",
  "Administration",
  "Consult",
];

export default function RolesAndTeamPage() {
  const { activeRole, allRoles, refreshRoles, checkPermission } = useRole();
  const currentSession = typeof window !== "undefined" ? getAdminSession() : null;

  const [activeTab, setActiveTab] = useState<"MEMBERS" | "MATRIX" | "BUILDER">("MEMBERS");
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INVITED" | "DEACTIVATED">("ALL");
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Add / Invite Modal
  const [inviteModal, setInviteModal] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("customer_service");
  const [inviteMode, setInviteMode] = useState<"invite" | "temp_password">("invite");
  const [inviteTempPassword, setInviteTempPassword] = useState("");
  const [inviteSubmitting, setInviteSubmitting] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<TeamMember | null>(null);
  const [resetMode, setResetMode] = useState<"link" | "temp_password">("link");
  const [resetTempPassword, setResetTempPassword] = useState("");
  const [resetSubmitting, setResetSubmitting] = useState(false);

  // Remove / Delete Confirmation Modal
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null);
  const [removeMode, setRemoveMode] = useState<"remove" | "delete">("remove");
  const [removeSubmitting, setRemoveSubmitting] = useState(false);

  // Custom Role Deletion Modal
  const [deleteRoleTarget, setDeleteRoleTarget] = useState<AdminRole | null>(null);
  const [deleteRoleSubmitting, setDeleteRoleSubmitting] = useState(false);

  // Role Re-assignment
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);

  // Matrix Role Permission Editor
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editingRolePerms, setEditingRolePerms] = useState<Record<string, boolean>>({});
  const [savingRolePerms, setSavingRolePerms] = useState(false);

  // Custom Role Builder
  const [roleTitle, setRoleTitle] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [selectedColor, setSelectedColor] = useState(COLOR_OPTIONS[1].badge);
  const [selectedPermissions, setSelectedPermissions] = useState<Record<string, boolean>>({});
  const [savingCustomRole, setSavingCustomRole] = useState(false);

  const canManageStaff = checkPermission("team.manage_roles");
  const canManageCustomRoles = checkPermission("team.custom_roles");

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5000);
  };

  const fetchMembers = async () => {
    try {
      setLoadingMembers(true);
      const res = await adminApi.get<{ data: TeamMember[] }>("/roles/team/members");
      setMembers(Array.isArray(res?.data) ? res.data : []);
    } catch (err: any) {
      showToast(err?.message || "Failed to load team members.", "error");
    } finally {
      setLoadingMembers(false);
    }
  };

  useEffect(() => {
    fetchMembers();
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail.endsWith("@dellicstravels.com")) {
      showToast("Staff members must use a @dellicstravels.com work email.", "error");
      return;
    }
    if (inviteMode === "temp_password" && inviteTempPassword.length < 8) {
      showToast("Temporary password must be at least 8 characters.", "error");
      return;
    }

    try {
      setInviteSubmitting(true);
      await adminApi.post("/roles/team/invite", {
        name: inviteName.trim(),
        email: cleanEmail,
        roleId: inviteRoleId,
        mode: inviteMode,
        ...(inviteMode === "temp_password" ? { tempPassword: inviteTempPassword } : {}),
      });

      showToast(
        inviteMode === "temp_password"
          ? `${cleanEmail} added with a 48h temporary password (must change at first login).`
          : `48-hour single-use invite link sent to ${cleanEmail}.`
      );

      setInviteName("");
      setInviteEmail("");
      setInviteTempPassword("");
      setInviteMode("invite");
      setInviteModal(false);
      await fetchMembers();
    } catch (err: any) {
      showToast(err?.message || "Failed to add team member.", "error");
    } finally {
      setInviteSubmitting(false);
    }
  };

  const handleUpdateMemberRole = async (memberId: string, newRoleId: string) => {
    try {
      await adminApi.patch(`/roles/team/${memberId}/role`, { roleId: newRoleId });
      showToast("Department role updated.");
      await fetchMembers();
    } catch (err: any) {
      showToast(err?.message || "Failed to update role.", "error");
    } finally {
      setEditingMemberId(null);
    }
  };

  const handleToggleMemberStatus = async (member: TeamMember) => {
    const nextStatus = member.status === "DEACTIVATED" ? "ACTIVE" : "DEACTIVATED";
    try {
      await adminApi.patch(`/roles/team/${member.id}/status`, { status: nextStatus });
      showToast(
        nextStatus === "DEACTIVATED"
          ? `${member.email} deactivated and active sessions revoked.`
          : `${member.email} reactivated.`
      );
      await fetchMembers();
    } catch (err: any) {
      showToast(err?.message || "Failed to update status.", "error");
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (resetMode === "temp_password" && resetTempPassword.length < 8) {
      showToast("Temporary password must be at least 8 characters.", "error");
      return;
    }

    try {
      setResetSubmitting(true);
      const res = await adminApi.post<{ message?: string }>(
        `/roles/team/${resetTarget.id}/reset-password`,
        {
          mode: resetMode,
          ...(resetMode === "temp_password" ? { tempPassword: resetTempPassword } : {}),
        }
      );
      showToast(res?.message || "Password reset updated.");
      setResetTarget(null);
      setResetTempPassword("");
      await fetchMembers();
    } catch (err: any) {
      showToast(err?.message || "Password reset failed.", "error");
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    try {
      setRemoveSubmitting(true);
      const res = await adminApi.delete<{ message?: string }>(
        `/roles/team/members/${removeTarget.id}?mode=${removeMode}`
      );
      showToast(res?.message || "Operator updated.");
      setRemoveTarget(null);
      await fetchMembers();
    } catch (err: any) {
      showToast(err?.message || "Failed to remove operator.", "error");
    } finally {
      setRemoveSubmitting(false);
    }
  };

  const startEditingRolePermissions = (role: AdminRole) => {
    if (role.id === "master_admin") return;
    setEditingRoleId(role.id);
    setEditingRolePerms({ ...(role.permissions || {}) });
  };

  const saveEditedRolePermissions = async () => {
    if (!editingRoleId) return;
    try {
      setSavingRolePerms(true);
      await adminApi.put(`/roles/${editingRoleId}`, {
        permissions: editingRolePerms,
      });
      showToast("Role permissions saved to server.");
      setEditingRoleId(null);
      await refreshRoles();
    } catch (err: any) {
      showToast(err?.message || "Failed to save role permissions.", "error");
    } finally {
      setSavingRolePerms(false);
    }
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleTitle.trim()) return;

    try {
      setSavingCustomRole(true);
      await adminApi.post("/roles/custom", {
        title: roleTitle.trim(),
        description: roleDescription.trim() || "Custom department role.",
        badgeColor: selectedColor,
        permissions: selectedPermissions,
      });

      showToast(`Custom role "${roleTitle.trim()}" created.`);
      setRoleTitle("");
      setRoleDescription("");
      setSelectedPermissions({});
      await refreshRoles();
      setActiveTab("MATRIX");
    } catch (err: any) {
      showToast(err?.message || "Failed to create custom role.", "error");
    } finally {
      setSavingCustomRole(false);
    }
  };

  const handleDeleteCustomRole = async () => {
    if (!deleteRoleTarget) return;
    try {
      setDeleteRoleSubmitting(true);
      await adminApi.delete(`/roles/${deleteRoleTarget.id}`);
      showToast(`Deleted custom role "${deleteRoleTarget.title}".`);
      setDeleteRoleTarget(null);
      await Promise.all([refreshRoles(), fetchMembers()]);
    } catch (err: any) {
      showToast(err?.message || "Failed to delete custom role.", "error");
    } finally {
      setDeleteRoleSubmitting(false);
    }
  };

  const handleSelectAllCategory = (cat: string) => {
    const catKeys = PERMISSION_CATALOG.filter((p) => p.category === cat).map((p) => p.key);
    const allSelected = catKeys.every((k) => selectedPermissions[k]);
    const updated = { ...selectedPermissions };
    catKeys.forEach((k) => {
      updated[k] = !allSelected;
    });
    setSelectedPermissions(updated);
  };

  const filteredMembers = members.filter((m) => {
    if (statusFilter !== "ALL" && m.status !== statusFilter) return false;
    if (memberSearch.trim()) {
      const q = memberSearch.toLowerCase();
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.roleTitle.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const getRoleMeta = (roleId: string): AdminRole | undefined =>
    allRoles.find((r) => r.id === roleId);

  return (
    <RoleGuard permission="team.view" moduleName="Roles & Team Access Control">
      <div className="space-y-6 max-w-7xl mx-auto pb-16">
        {toast && (
          <div
            className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-3 ${
              toast.type === "error"
                ? "bg-rose-50 border-rose-200 text-rose-800"
                : "bg-emerald-50 border-emerald-200 text-emerald-800"
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="size-4" />
            </button>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold text-[#0A0060]">
                Roles &amp; Team Access Control
              </h1>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${activeRole.badgeColor}`}>
                Acting as: {activeRole.title}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Manage department roles, module permissions, @dellicstravels.com staff credentials, and enterprise 2FA access.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageCustomRoles && (
              <button
                type="button"
                onClick={() => setActiveTab("BUILDER")}
                className="px-4 py-2.5 rounded-full bg-[#0A0060] hover:bg-[#12008f] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
              >
                <Plus className="size-3.5" />
                <span>Build Custom Role</span>
              </button>
            )}
            {canManageStaff && (
              <button
                type="button"
                onClick={() => setInviteModal(true)}
                className="px-4 py-2.5 rounded-full bg-[#F4740D] hover:bg-[#d6660b] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
              >
                <UserPlus className="size-3.5" />
                <span>Add Staff Member</span>
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 gap-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("MEMBERS")}
            className={`pb-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === "MEMBERS"
                ? "border-[#F4740D] text-[#0A0060]"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            <Users className="size-4" />
            <span>Active Administrative Operators ({members.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("MATRIX")}
            className={`pb-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === "MATRIX"
                ? "border-[#F4740D] text-[#0A0060]"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            <Shield className="size-4" />
            <span>Roles &amp; Permissions Matrix ({allRoles.length})</span>
          </button>

          {canManageCustomRoles && (
            <button
              type="button"
              onClick={() => setActiveTab("BUILDER")}
              className={`pb-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
                activeTab === "BUILDER"
                  ? "border-[#F4740D] text-[#0A0060]"
                  : "border-transparent text-slate-500 hover:text-slate-900"
              }`}
            >
              <PenTool className="size-4 text-[#F4740D]" />
              <span>Custom Role Builder</span>
            </button>
          )}
        </div>

        {/* TAB 1: MEMBERS */}
        {activeTab === "MEMBERS" && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="Search staff by name, email, or department..."
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  className="px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl w-64 focus:outline-none focus:border-[#0A0060]"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-semibold text-slate-700"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INVITED">Invited</option>
                  <option value="DEACTIVATED">Deactivated</option>
                </select>
                <button
                  type="button"
                  onClick={fetchMembers}
                  className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                  title="Refresh operators"
                >
                  <RefreshCw className={`size-3.5 ${loadingMembers ? "animate-spin" : ""}`} />
                </button>
              </div>
              <span className="text-xs text-emerald-700 font-semibold flex items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200/60 self-start sm:self-auto">
                <ShieldCheck className="size-3.5" />
                100% Email PIN 2FA Enforced
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-4">Admin User</th>
                    <th className="px-5 py-4">Department Role</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">Last Login</th>
                    {canManageStaff && <th className="px-5 py-4 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMembers.map((member) => {
                    const roleMeta = getRoleMeta(member.roleId);
                    const isSelf = currentSession?.id === member.id;
                    const isEditing = editingMemberId === member.id;

                    return (
                      <tr key={member.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="size-9 rounded-full bg-[#0A0060] text-white font-bold flex items-center justify-center text-xs shrink-0">
                              {member.name
                                .split(" ")
                                .map((n) => n[0])
                                .join("")
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>
                            <div>
                              <p className="font-bold text-slate-900">
                                {member.name}{" "}
                                {isSelf && (
                                  <span className="ml-1 text-[10px] font-semibold text-[#F4740D]">
                                    (You)
                                  </span>
                                )}
                              </p>
                              <p className="text-slate-500 text-[11px]">{member.email}</p>
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-4">
                          {isEditing && canManageStaff && !isSelf ? (
                            <select
                              value={member.roleId}
                              onChange={(e) => handleUpdateMemberRole(member.id, e.target.value)}
                              onBlur={() => setEditingMemberId(null)}
                              autoFocus
                              className="bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-semibold"
                            >
                              {allRoles.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.title} {r.isCustom ? "(Custom)" : ""}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`px-2.5 py-1 rounded-full font-bold text-[11px] border ${
                                roleMeta?.badgeColor || "bg-slate-100 text-slate-800 border-slate-300"
                              }`}
                            >
                              {roleMeta?.title || member.roleTitle}
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[10px] uppercase border ${
                              member.status === "ACTIVE"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : member.status === "INVITED"
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-rose-50 text-rose-700 border-rose-200"
                            }`}
                          >
                            {member.status}
                          </span>
                          {member.mustChangePassword && (
                            <span className="block text-[10px] text-amber-700 mt-0.5">
                              Must change password
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4 text-slate-500 font-medium">{member.lastLogin}</td>

                        {canManageStaff && (
                          <td className="px-5 py-4 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-2">
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => setEditingMemberId(isEditing ? null : member.id)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold"
                                >
                                  {isEditing ? "Cancel" : "Reassign"}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setResetTarget(member);
                                  setResetMode("link");
                                  setResetTempPassword("");
                                }}
                                className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold inline-flex items-center gap-1"
                              >
                                <KeyRound className="size-3" />
                                <span>Reset Password</span>
                              </button>

                              {!isSelf && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleMemberStatus(member)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                                      member.status === "DEACTIVATED"
                                        ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                                        : "bg-amber-50 hover:bg-amber-100 text-amber-800"
                                    }`}
                                  >
                                    {member.status === "DEACTIVATED" ? (
                                      <>
                                        <UserCheck className="size-3" />
                                        <span>Reactivate</span>
                                      </>
                                    ) : (
                                      <>
                                        <UserX className="size-3" />
                                        <span>Deactivate</span>
                                      </>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRemoveTarget(member);
                                      setRemoveMode("remove");
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1"
                                  >
                                    <Trash2 className="size-3" />
                                    <span>Remove</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {!loadingMembers && filteredMembers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-10 text-center text-slate-400">
                        No administrative operators match your filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: MATRIX */}
        {activeTab === "MATRIX" && (
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#0A0060]">
                  Department Permissions Matrix
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Server-enforced capabilities across sidebar routes and NestJS API endpoints.
                </p>
              </div>
              {editingRoleId && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingRoleId(null)}
                    className="px-4 py-2 rounded-full border border-slate-200 text-xs font-bold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingRolePerms}
                    onClick={saveEditedRolePermissions}
                    className="px-5 py-2 rounded-full bg-[#F4740D] hover:bg-[#d6660b] text-white text-xs font-bold"
                  >
                    {savingRolePerms ? "Saving..." : "Save Permissions"}
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border border-slate-200 rounded-2xl overflow-hidden">
                <thead className="bg-slate-50 text-slate-700 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="p-4 w-64">Capability / Module</th>
                    {allRoles.map((role) => (
                      <th key={role.id} className="p-3 text-center min-w-[115px]">
                        <div className="flex flex-col items-center gap-1">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${role.badgeColor}`}>
                            {role.title}
                          </span>
                          <div className="flex items-center gap-2 mt-0.5">
                            {canManageStaff && role.id !== "master_admin" && (
                              <button
                                type="button"
                                onClick={() => startEditingRolePermissions(role)}
                                className="text-[10px] text-[#0A0060] hover:underline inline-flex items-center gap-0.5 font-semibold"
                              >
                                <Edit3 className="size-3" />
                                <span>Edit</span>
                              </button>
                            )}
                            {canManageCustomRoles && role.isCustom && (
                              <button
                                type="button"
                                onClick={() => setDeleteRoleTarget(role)}
                                className="text-[10px] text-rose-600 hover:underline inline-flex items-center gap-0.5 font-semibold"
                              >
                                <Trash2 className="size-3" />
                                <span>Delete role</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {CATEGORIES.map((cat) => {
                    const catPerms = PERMISSION_CATALOG.filter((p) => p.category === cat);
                    return (
                      <React.Fragment key={cat}>
                        <tr className="bg-slate-100/70 font-bold text-slate-800 text-[11px]">
                          <td colSpan={allRoles.length + 1} className="px-4 py-2 uppercase tracking-wide">
                            {cat}
                          </td>
                        </tr>
                        {catPerms.map((perm) => (
                          <tr key={perm.key} className="hover:bg-slate-50/60">
                            <td className="p-3.5">
                              <p className="font-bold text-slate-900">{perm.label}</p>
                              <p className="text-[10px] text-slate-500 font-mono">{perm.key}</p>
                            </td>
                            {allRoles.map((role) => {
                              const isEditingThis = editingRoleId === role.id;
                              const hasPerm =
                                role.id === "master_admin" ||
                                (isEditingThis
                                  ? Boolean(editingRolePerms[perm.key])
                                  : Boolean(role.permissions?.[perm.key]));
                              return (
                                <td key={role.id} className="p-3 text-center">
                                  {isEditingThis ? (
                                    <input
                                      type="checkbox"
                                      checked={hasPerm}
                                      onChange={(e) =>
                                        setEditingRolePerms((prev) => ({
                                          ...prev,
                                          [perm.key]: e.target.checked,
                                        }))
                                      }
                                      className="size-4 rounded text-[#F4740D] cursor-pointer"
                                    />
                                  ) : hasPerm ? (
                                    <span className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                                      <Check className="size-3.5 stroke-[2.5]" />
                                    </span>
                                  ) : (
                                    <span className="inline-flex size-6 items-center justify-center rounded-full bg-slate-100 text-slate-300">
                                      <XCircle className="size-3.5" />
                                    </span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: CUSTOM ROLE BUILDER */}
        {activeTab === "BUILDER" && canManageCustomRoles && (
          <form onSubmit={handleCreateCustomRole} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  Role Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Visa Compliance Officer"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  Badge Color
                </label>
                <select
                  value={selectedColor}
                  onChange={(e) => setSelectedColor(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                >
                  {COLOR_OPTIONS.map((c) => (
                    <option key={c.id} value={c.badge}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  placeholder="Short description of duties"
                  value={roleDescription}
                  onChange={(e) => setRoleDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="space-y-4">
              {CATEGORIES.map((cat) => {
                const catPerms = PERMISSION_CATALOG.filter((p) => p.category === cat);
                return (
                  <div key={cat} className="rounded-2xl border border-slate-200 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase text-[#0A0060]">{cat}</h4>
                      <button
                        type="button"
                        onClick={() => handleSelectAllCategory(cat)}
                        className="text-[11px] font-bold text-[#F4740D] hover:underline"
                      >
                        Toggle All
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {catPerms.map((perm) => (
                        <label
                          key={perm.key}
                          className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 cursor-pointer text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(selectedPermissions[perm.key])}
                            onChange={() =>
                              setSelectedPermissions((prev) => ({
                                ...prev,
                                [perm.key]: !prev[perm.key],
                              }))
                            }
                            className="mt-0.5 size-3.5 rounded text-[#F4740D]"
                          />
                          <div>
                            <span className="font-bold text-slate-900 block">{perm.label}</span>
                            <span className="text-[10px] text-slate-500">{perm.description}</span>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("MATRIX")}
                className="px-5 py-2.5 rounded-full bg-slate-100 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCustomRole}
                className="px-6 py-2.5 rounded-full bg-[#F4740D] hover:bg-[#d6660b] text-white text-xs font-bold"
              >
                {savingCustomRole ? "Saving..." : "Save Custom Role"}
              </button>
            </div>
          </form>
        )}

        {/* ADD STAFF MEMBER MODAL */}
        {inviteModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-slate-200 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-display text-base font-bold text-[#0A0060]">
                  Add Administrative Staff Member
                </h3>
                <button type="button" onClick={() => setInviteModal(false)}>
                  <X className="size-4 text-slate-500" />
                </button>
              </div>

              <form onSubmit={handleInvite} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ama Darko"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    Work Email (@dellicstravels.com) *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="name@dellicstravels.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    Department Role *
                  </label>
                  <select
                    value={inviteRoleId}
                    onChange={(e) => setInviteRoleId(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  >
                    {allRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} {r.isCustom ? "(Custom)" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase text-slate-700">
                    Initial Password Setup
                  </label>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setInviteMode("invite")}
                      className={`p-2.5 rounded-xl border font-bold text-left ${
                        inviteMode === "invite"
                          ? "border-[#0A0060] bg-[#0A0060]/5 text-[#0A0060]"
                          : "border-slate-200 text-slate-600"
                      }`}
                    >
                      Email Invite Link
                      <span className="block text-[10px] font-normal text-slate-500">
                        48h single-use setup link
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInviteMode("temp_password")}
                      className={`p-2.5 rounded-xl border font-bold text-left ${
                        inviteMode === "temp_password"
                          ? "border-[#0A0060] bg-[#0A0060]/5 text-[#0A0060]"
                          : "border-slate-200 text-slate-600"
                      }`}
                    >
                      Temporary Password
                      <span className="block text-[10px] font-normal text-slate-500">
                        Must change at first login
                      </span>
                    </button>
                  </div>
                </div>

                {inviteMode === "temp_password" && (
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                      Temporary Password (min 8 chars) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={inviteTempPassword}
                      onChange={(e) => setInviteTempPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setInviteModal(false)}
                    className="px-4 py-2 rounded-full bg-slate-100 text-xs font-bold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={inviteSubmitting}
                    className="px-5 py-2 rounded-full bg-[#F4740D] text-white text-xs font-bold disabled:opacity-60"
                  >
                    {inviteSubmitting ? "Saving..." : "Add to Team"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* RESET PASSWORD MODAL */}
        {resetTarget && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-slate-200 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-display text-base font-bold text-[#0A0060]">
                  Reset Password: {resetTarget.name}
                </h3>
                <button type="button" onClick={() => setResetTarget(null)}>
                  <X className="size-4 text-slate-500" />
                </button>
              </div>
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setResetMode("link")}
                    className={`p-2.5 rounded-xl border font-bold text-left ${
                      resetMode === "link"
                        ? "border-[#0A0060] bg-[#0A0060]/5 text-[#0A0060]"
                        : "border-slate-200 text-slate-600"
                    }`}
                  >
                    Send Reset Link
                    <span className="block text-[10px] font-normal text-slate-500">
                      48h single-use email link
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetMode("temp_password")}
                    className={`p-2.5 rounded-xl border font-bold text-left ${
                      resetMode === "temp_password"
                        ? "border-[#0A0060] bg-[#0A0060]/5 text-[#0A0060]"
                        : "border-slate-200 text-slate-600"
                    }`}
                  >
                    Set Temp Password
                    <span className="block text-[10px] font-normal text-slate-500">
                      Must change on next login
                    </span>
                  </button>
                </div>

                {resetMode === "temp_password" && (
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                      New Temporary Password (min 8 chars) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={resetTempPassword}
                      onChange={(e) => setResetTempPassword(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="px-4 py-2 rounded-full bg-slate-100 text-xs font-bold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resetSubmitting}
                    className="px-5 py-2 rounded-full bg-[#0A0060] text-white text-xs font-bold"
                  >
                    {resetSubmitting ? "Applying..." : "Confirm Reset"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* REMOVE / DELETE MODAL */}
        {removeTarget && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-slate-200 shadow-2xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-2xl bg-rose-50 text-rose-600 shrink-0">
                  <AlertTriangle className="size-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Remove {removeTarget.name}?
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Removing from team revokes all administrative access and ends active sessions immediately while preserving any customer bookings, payments, or student records.
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                  <input
                    type="radio"
                    name="removeMode"
                    checked={removeMode === "remove"}
                    onChange={() => setRemoveMode("remove")}
                    className="mt-0.5"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block">
                      Remove from Team (Recommended)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Revokes admin role &amp; hides from Active Administrative Operators; keeps ecosystem account &amp; history.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-rose-200 bg-rose-50/40 cursor-pointer">
                  <input
                    type="radio"
                    name="removeMode"
                    checked={removeMode === "delete"}
                    onChange={() => setRemoveMode("delete")}
                    className="mt-0.5"
                  />
                  <div>
                    <span className="font-bold text-rose-800 block">
                      Permanently Delete User Row
                    </span>
                    <span className="text-[11px] text-rose-700">
                      Only allowed if the user has zero bookings, payments, or student records.
                    </span>
                  </div>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRemoveTarget(null)}
                  className="px-4 py-2 rounded-full bg-slate-100 text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={removeSubmitting}
                  onClick={handleConfirmRemove}
                  className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-60"
                >
                  {removeSubmitting
                    ? "Processing..."
                    : removeMode === "delete"
                    ? "Delete Permanently"
                    : "Remove from Team"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CUSTOM ROLE DELETE MODAL */}
        {deleteRoleTarget && (() => {
          const assignedUsers = members.filter((m) => m.roleId === deleteRoleTarget.id);
          return (
            <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
              <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-slate-200 shadow-2xl space-y-4">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-2xl bg-rose-50 text-rose-600 shrink-0">
                    <AlertTriangle className="size-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Delete Custom Role &ldquo;{deleteRoleTarget.title}&rdquo;
                    </h3>
                    {assignedUsers.length > 0 ? (
                      <p className="text-xs text-rose-700 mt-1 font-medium">
                        {assignedUsers.length} admin user(s) still have this role ({assignedUsers.map((u) => u.name).join(", ")}). Please reassign them to another role in Active Administrative Operators first.
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500 mt-1">
                        No users are assigned to this role. Deleting it will permanently remove this custom role definition and record the action in the Audit Log.
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeleteRoleTarget(null)}
                    className="px-4 py-2 rounded-full border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {assignedUsers.length > 0 ? "Close" : "Cancel"}
                  </button>
                  {assignedUsers.length === 0 && (
                    <button
                      type="button"
                      disabled={deleteRoleSubmitting}
                      onClick={handleDeleteCustomRole}
                      className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-60"
                    >
                      {deleteRoleSubmitting ? "Deleting..." : "Delete Role"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </RoleGuard>
  );
}
