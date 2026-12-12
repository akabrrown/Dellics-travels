"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "./api";

export interface PermissionDefinition {
  key: string;
  label: string;
  category:
    | "Core"
    | "Content & Commerce"
    | "Operations & Support"
    | "Finance & System"
    | "Administration"
    | "Consult";
  description: string;
}

export interface AdminRole {
  id: string;
  title: string;
  description: string;
  badgeColor: string;
  isCustom: boolean;
  permissions: Record<string, boolean>;
}

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  // Core
  { key: "dashboard.view", label: "Executive Dashboard", category: "Core", description: "Access top-level KPI metrics, revenue charts, and operational summary." },
  { key: "bookings.view", label: "View Bookings Hub", category: "Core", description: "Inspect flight, hotel, tour, and package reservations." },
  { key: "bookings.manage", label: "Manage & Override Bookings", category: "Core", description: "Manually confirm, modify, or cancel reservations." },
  { key: "travelers.view", label: "View Traveler Profiles", category: "Core", description: "Read traveler history, passport numbers, and preferences." },
  { key: "travelers.manage", label: "Manage Traveler Profiles", category: "Core", description: "Edit customer profile data and loyalty status." },

  // Content & Commerce
  { key: "content.view", label: "View Packages & Destinations", category: "Content & Commerce", description: "Browse curated holiday packages and tour catalog." },
  { key: "content.create", label: "Create & Design Packages", category: "Content & Commerce", description: "Design custom tours, day itineraries, and components." },
  { key: "content.publish", label: "Publish Packages Live", category: "Content & Commerce", description: "Push holiday packages to the public website." },
  { key: "content.delete", label: "Delete Packages", category: "Content & Commerce", description: "Remove tour packages from catalog." },
  { key: "promotions.manage", label: "Manage Promo Codes", category: "Content & Commerce", description: "Create and activate seasonal discount codes." },
  { key: "esims.view", label: "View eSIM Orders", category: "Content & Commerce", description: "Check Airalo eSIM order statuses and ICCIDs." },
  { key: "esims.manage", label: "Reprovision eSIM Orders", category: "Content & Commerce", description: "Manually trigger eSIM profile resends." },

  // Operations & Support
  { key: "support.view", label: "View Support Inquiries", category: "Operations & Support", description: "Read client inquiries and message threads." },
  { key: "support.reply", label: "Respond to Inquiries", category: "Operations & Support", description: "Send official customer responses and quotes." },
  { key: "reviews.manage", label: "Moderate Reviews", category: "Operations & Support", description: "Approve, feature, or reject client testimonials." },

  // Finance & System
  { key: "finance.view", label: "View Finance & Reconciliation", category: "Finance & System", description: "Inspect Paystack transactions, settlement ledger, and gross revenue." },
  { key: "finance.export", label: "Export Financial Reports", category: "Finance & System", description: "Download CSV audit reports and tax statements." },
  { key: "refunds.view", label: "View Refund Queue", category: "Finance & System", description: "Read pending refund requests." },
  { key: "refunds.approve", label: "Approve Refunds", category: "Finance & System", description: "Trigger Paystack merchant refund settlements." },
  { key: "health.view", label: "View Supplier Health", category: "Finance & System", description: "Monitor live latency of GDS, RateHawk, Airalo, and Paystack." },
  { key: "analytics.view", label: "View Analytics & BI", category: "Finance & System", description: "Inspect conversion funnels and cohort metrics." },

  // Administration
  { key: "membership.manage", label: "Manage Voyager Club", category: "Administration", description: "Grant points, adjust membership tiers." },
  { key: "team.view", label: "View Team & Roles", category: "Administration", description: "See admin team member list." },
  { key: "team.manage_roles", label: "Assign & Manage Staff", category: "Administration", description: "Invite staff, assign roles, reset passwords, deactivate or remove team members." },
  { key: "team.custom_roles", label: "Manage Custom Roles", category: "Administration", description: "Create, edit, and delete role definitions." },
  { key: "audit.view", label: "View Audit Log", category: "Administration", description: "Read immutable timeline of sensitive admin actions." },
  { key: "settings.manage", label: "Manage Security Settings", category: "Administration", description: "Configure 2FA policy, supplier syncs, and company profile." },

  // Consult
  { key: "consult.consultations.view", label: "View Consultations", category: "Consult", description: "Access student consultation booking requests." },
  { key: "consult.consultations.assign", label: "Assign Consultants", category: "Consult", description: "Assign certified consultants to student bookings." },
  { key: "consult.consultants.manage", label: "Manage Consultants", category: "Consult", description: "Add, edit, or deactivate consultants on the roster." },
  { key: "consult.students.view", label: "View Students & Documents", category: "Consult", description: "Access student onboarding files and dossiers." },
  { key: "consult.applications.update", label: "Update Application Status", category: "Consult", description: "Advance application pipeline stage and status." },
  { key: "consult.catalog.manage", label: "Manage University Catalog", category: "Consult", description: "Add, update, or remove partner universities in the catalog." },
  { key: "consult.events.manage", label: "Manage Consult Events", category: "Consult", description: "Create, publish, and manage Consult events and attendee registrations." },
  { key: "consult.past_questions.manage", label: "Manage Past Questions", category: "Consult", description: "Upload past question PDFs and administer the Dellics Library." },
  { key: "consult.claims_partners.manage", label: "Manage Claims & Partners", category: "Consult", description: "Update homepage claims, accreditations, and official partner institutions." },
];

const EMPTY_ROLE: AdminRole = {
  id: "unauthenticated",
  title: "Loading...",
  description: "",
  badgeColor: "bg-slate-100 text-slate-700 border-slate-200",
  isCustom: false,
  permissions: {},
};

export function hasPermission(role: AdminRole, permissionKey: string): boolean {
  if (role.id === "master_admin") return true;
  return Boolean(role.permissions?.[permissionKey]);
}

/**
 * Authoritative server-backed role & permissions hook.
 * Never trusts localStorage for roles or permission overrides.
 */
export function useRole() {
  const [activeRole, setActiveRoleState] = useState<AdminRole>(EMPTY_ROLE);
  const [allRoles, setAllRolesState] = useState<AdminRole[]>([]);
  const [roleLoaded, setRoleLoaded] = useState(false);

  const syncFromServer = useCallback(async () => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("dellics_admin_token");
    if (!token) {
      setActiveRoleState(EMPTY_ROLE);
      setAllRolesState([]);
      setRoleLoaded(true);
      return;
    }

    try {
      const meRes = await adminApi.get<{
        status: string;
        user: {
          id: string;
          name: string;
          email: string;
          roleId: string;
          roleTitle: string;
          permissions: Record<string, boolean>;
        };
      }>("/auth/admin/me");

      if (meRes?.user) {
        const serverRole: AdminRole = {
          id: meRes.user.roleId,
          title: meRes.user.roleTitle || meRes.user.roleId,
          description: "",
          badgeColor:
            meRes.user.roleId === "master_admin"
              ? "bg-purple-100 text-purple-800 border-purple-300"
              : "bg-slate-100 text-slate-800 border-slate-300",
          isCustom: false,
          permissions: meRes.user.permissions || {},
        };
        setActiveRoleState(serverRole);

        if (serverRole.id === "master_admin" || serverRole.permissions["team.view"]) {
          const rolesRes = await adminApi
            .get<{ status: string; data: AdminRole[] }>("/roles")
            .catch(() => null);
          if (rolesRes?.data && Array.isArray(rolesRes.data)) {
            setAllRolesState(rolesRes.data);
            const matched = rolesRes.data.find((r) => r.id === serverRole.id);
            if (matched) setActiveRoleState(matched);
          }
        }
      }
    } catch {
      setActiveRoleState(EMPTY_ROLE);
    } finally {
      setRoleLoaded(true);
    }
  }, []);

  useEffect(() => {
    syncFromServer();
    const onAuthChanged = () => {
      syncFromServer();
    };
    window.addEventListener("dellics_auth_changed", onAuthChanged);
    window.addEventListener("dellics_role_changed", onAuthChanged);
    return () => {
      window.removeEventListener("dellics_auth_changed", onAuthChanged);
      window.removeEventListener("dellics_role_changed", onAuthChanged);
    };
  }, [syncFromServer]);

  const checkPermission = useCallback(
    (key: string) => hasPermission(activeRole, key),
    [activeRole]
  );

  return {
    activeRole,
    allRoles,
    roleLoaded,
    refreshRoles: syncFromServer,
    checkPermission,
  };
}
