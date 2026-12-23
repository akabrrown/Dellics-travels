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

// Module-level cache so navigating between sidebar pages does not reset to EMPTY_ROLE
let cachedToken: string | null = null;
let cachedActiveRole: AdminRole | null = null;
let cachedAllRoles: AdminRole[] = [];
let inflightPromise: Promise<void> | null = null;

export function hasPermission(role: AdminRole, permissionKey: string): boolean {
  if (role.id === "master_admin") return true;
  return Boolean(role.permissions?.[permissionKey]);
}

/**
 * Authoritative server-backed role & permissions hook.
 * Caches loaded role per session token, retries once on transient failure,
 * and never trusts localStorage for permission overrides.
 */
export function useRole() {
  const initialToken =
    typeof window !== "undefined" ? localStorage.getItem("dellics_admin_token") : null;
  const hasWarmCache = Boolean(initialToken && initialToken === cachedToken && cachedActiveRole);

  const [activeRole, setActiveRoleState] = useState<AdminRole>(
    hasWarmCache && cachedActiveRole ? cachedActiveRole : EMPTY_ROLE
  );
  const [allRoles, setAllRolesState] = useState<AdminRole[]>(
    hasWarmCache ? cachedAllRoles : []
  );
  const [roleLoaded, setRoleLoaded] = useState<boolean>(hasWarmCache);

  const syncFromServer = useCallback(async (force = false) => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("dellics_admin_token");
    if (!token) {
      cachedToken = null;
      cachedActiveRole = null;
      cachedAllRoles = [];
      setActiveRoleState(EMPTY_ROLE);
      setAllRolesState([]);
      setRoleLoaded(true);
      return;
    }

    if (!force && token === cachedToken && cachedActiveRole) {
      setActiveRoleState(cachedActiveRole);
      setAllRolesState(cachedAllRoles);
      setRoleLoaded(true);
      return;
    }

    if (inflightPromise && !force) {
      await inflightPromise;
      if (cachedActiveRole && token === cachedToken) {
        setActiveRoleState(cachedActiveRole);
        setAllRolesState(cachedAllRoles);
      }
      setRoleLoaded(true);
      return;
    }

    const fetchWithRetry = async () => {
      let lastErr: any = null;
      for (let attempt = 0; attempt < 2; attempt++) {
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
            let resolvedRole: AdminRole = {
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

            let rolesList = cachedAllRoles;
            if (resolvedRole.id === "master_admin" || resolvedRole.permissions["team.view"]) {
              const rolesRes = await adminApi
                .get<{ status: string; data: AdminRole[] }>("/roles")
                .catch(() => null);
              if (rolesRes?.data && Array.isArray(rolesRes.data)) {
                rolesList = rolesRes.data;
                const matched = rolesRes.data.find((r) => r.id === resolvedRole.id);
                if (matched) resolvedRole = matched;
              }
            }

            cachedToken = token;
            cachedActiveRole = resolvedRole;
            cachedAllRoles = rolesList;
            setActiveRoleState(resolvedRole);
            setAllRolesState(rolesList);
            return;
          }
        } catch (err) {
          lastErr = err;
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 350));
          }
        }
      }
      if (lastErr) {
        cachedActiveRole = null;
        setActiveRoleState(EMPTY_ROLE);
      }
    };

    try {
      inflightPromise = fetchWithRetry();
      await inflightPromise;
    } finally {
      inflightPromise = null;
      setRoleLoaded(true);
    }
  }, []);

  useEffect(() => {
    syncFromServer(false);
    const onAuthChanged = () => {
      syncFromServer(true);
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
    refreshRoles: () => syncFromServer(true),
    checkPermission,
  };
}
