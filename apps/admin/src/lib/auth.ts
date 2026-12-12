// @ts-nocheck
"use client";

export interface AdminUserSession {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleTitle: string;
  token: string;
  otpEnabled: boolean;
  mustChangePassword?: boolean;
  loginAt: string;
}

const STORAGE_KEY_AUTH_SESSION = "dellics_admin_session_v1";
const STORAGE_KEY_AUTH_TOKEN = "dellics_admin_token";

export function getAdminSession(): AdminUserSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AUTH_SESSION);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function isAuthenticated(): boolean {
  if (typeof window === "undefined") return false;
  const session = getAdminSession();
  return Boolean(session && session.token && session.roleId && !session.mustChangePassword);
}

export function setAdminSession(session: AdminUserSession): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY_AUTH_SESSION, JSON.stringify(session));
  localStorage.setItem(STORAGE_KEY_AUTH_TOKEN, session.token);

  const isHttps = typeof window !== "undefined" && window.location.protocol === "https:";
  if (!session.mustChangePassword) {
    document.cookie = `dellics_admin_auth=${session.token}; path=/; max-age=86400; SameSite=Lax${isHttps ? "; Secure" : ""}`;
  }
  window.dispatchEvent(new Event("dellics_auth_changed"));
}

export function clearAdminSession(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEY_AUTH_SESSION);
  localStorage.removeItem(STORAGE_KEY_AUTH_TOKEN);
  document.cookie = "dellics_admin_auth=; path=/; max-age=0";
  window.dispatchEvent(new Event("dellics_auth_changed"));
}

export async function loginAdminAccountInit(
  email: string,
  password?: string
): Promise<{ success: boolean; requireOtp?: boolean; error?: string }> {
  try {
    const { adminApi } = require("./api");
    const loginRes = await adminApi.post("/auth/admin/login-init", {
      email: email.trim().toLowerCase(),
      password,
    });

    if (loginRes?.status === "success") {
      return { success: true, requireOtp: true };
    }
    return { success: false, error: loginRes?.message || "Invalid credentials" };
  } catch (err: any) {
    return {
      success: false,
      error: err.response?.data?.message || err.message || "An unexpected error occurred.",
    };
  }
}

export async function loginAdminAccount(
  email: string,
  password?: string,
  otp?: string
): Promise<{
  success: boolean;
  mustChangePassword?: boolean;
  session?: AdminUserSession;
  error?: string;
}> {
  try {
    const { adminApi } = require("./api");
    const loginRes = await adminApi.post("/auth/admin/login", {
      email: email.trim().toLowerCase(),
      password,
      otp,
    });

    if (!loginRes || !loginRes.token || loginRes.status === "error") {
      return { success: false, error: loginRes?.message || "Invalid credentials" };
    }

    const mustChange = Boolean(loginRes.mustChangePassword || loginRes.user?.mustChangePassword);

    const session: AdminUserSession = {
      id: loginRes.user.id,
      name: loginRes.user.name,
      email: loginRes.user.email,
      roleId: loginRes.user.roleId,
      roleTitle: loginRes.user.roleTitle,
      token: loginRes.token,
      otpEnabled: loginRes.user.otpEnabled ?? true,
      mustChangePassword: mustChange,
      loginAt: new Date().toISOString(),
    };

    setAdminSession(session);
    return { success: true, mustChangePassword: mustChange, session };
  } catch (err: any) {
    return {
      success: false,
      error: err.response?.data?.message || err.message || "An unexpected error occurred.",
    };
  }
}

export async function forceChangeAdminPassword(
  newPassword: string
): Promise<{ success: boolean; session?: AdminUserSession; error?: string }> {
  try {
    const { adminApi } = require("./api");
    const res = await adminApi.post("/auth/admin/force-change-password", {
      newPassword,
    });

    if (!res || !res.token) {
      return { success: false, error: res?.message || "Failed to update password." };
    }

    const session: AdminUserSession = {
      id: res.user.id,
      name: res.user.name,
      email: res.user.email,
      roleId: res.user.roleId,
      roleTitle: res.user.roleTitle,
      token: res.token,
      otpEnabled: true,
      mustChangePassword: false,
      loginAt: new Date().toISOString(),
    };

    setAdminSession(session);
    return { success: true, session };
  } catch (err: any) {
    return {
      success: false,
      error: err.response?.data?.message || err.message || "Failed to update password.",
    };
  }
}

export async function forgotAdminPasswordInit(
  email: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const { adminApi } = require("./api");
    const res = await adminApi.post("/auth/admin/forgot-password-init", {
      email: email.trim().toLowerCase(),
    });
    return {
      success: true,
      message:
        res?.message ||
        "If an active operations account exists for that work email, a password reset link has been sent.",
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.response?.data?.message || err.message || "Request failed.",
    };
  }
}

export async function resetAdminPassword(
  email: string,
  tokenOrOtp: string,
  newPassword: string,
  isTokenLink = false
): Promise<{ success: boolean; error?: string }> {
  try {
    const { adminApi } = require("./api");
    const payload = isTokenLink
      ? { email: email.trim().toLowerCase(), token: tokenOrOtp, newPassword }
      : { email: email.trim().toLowerCase(), otp: tokenOrOtp, newPassword };
    const res = await adminApi.post("/auth/admin/forgot-password-reset", payload);
    if (res?.status === "success") {
      return { success: true };
    }
    return { success: false, error: res?.message || "Failed to reset password." };
  } catch (err: any) {
    return {
      success: false,
      error: err.response?.data?.message || err.message || "Invalid or expired reset link.",
    };
  }
}
