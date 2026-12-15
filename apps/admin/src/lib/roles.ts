"use client";

import { useCallback, useEffect, useState } from "react";
import {
  PERMISSION_CATALOG as SHARED_PERMISSION_CATALOG,
  type SharedPermissionDefinition,
  type PermissionCategory,
} from "@dellics/config";
import { adminApi } from "./api";

export type PermissionDefinition = SharedPermissionDefinition;
export type { PermissionCategory };

export interface AdminRole {
  id: string;
  title: string;
  description: string;
  badgeColor: string;
  isCustom: boolean;
  permissions: Record<string, boolean>;
}

export const PERMISSION_CATALOG: PermissionDefinition[] =
  SHARED_PERMISSION_CATALOG as unknown as PermissionDefinition[];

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
