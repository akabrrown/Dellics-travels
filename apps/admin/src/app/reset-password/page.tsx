"use client";

import React, { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  KeyRound,
  ArrowLeft,
} from "lucide-react";
import { resetAdminPassword } from "@/lib/auth";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const email = searchParams.get("email") || "";
  const token = searchParams.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  if (!email || !token) {
    return (
      <div className="text-center space-y-4">
        <AlertCircle className="size-10 text-rose-500 mx-auto" />
        <h1 className="text-xl font-bold text-slate-900">Invalid Reset Link</h1>
        <p className="text-xs text-slate-500">
          This password reset link is invalid or missing required parameters.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A0060] hover:text-[#F4740D]"
        >
          <ArrowLeft className="size-3.5" />
          <span>Return to Admin Login</span>
        </Link>
      </div>
    );
  }

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    const res = await resetAdminPassword(email, token, newPassword, true);
    setLoading(false);

    if (!res.success) {
      setError(res.error || "Invalid or expired reset link.");
      return;
    }

    setSuccess(true);
    setTimeout(() => {
      router.push("/login");
    }, 2000);
  };

  if (success) {
    return (
      <div className="text-center space-y-4">
        <ShieldCheck className="size-14 text-emerald-500 mx-auto" />
        <h1 className="text-xl font-bold text-slate-900">Password Reset Complete</h1>
        <p className="text-xs text-slate-500">
          Your password has been updated. Redirecting to Admin Login...
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleReset} className="space-y-4">
      <div className="text-center space-y-1">
        <h1 className="font-display text-xl font-bold text-[#0A0060]">
          Reset Admin Password
        </h1>
        <p className="text-xs text-slate-500">
          Setting a new password for <strong>{email}</strong>
        </p>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 space-y-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Link
            href="/login"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A0060] hover:text-[#F4740D] underline"
          >
            <ArrowLeft className="size-3" />
            <span>Request a new reset link on Admin Login</span>
          </Link>
        </div>
      )}

      <div>
        <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
          New Password (min 8 chars)
        </label>
        <div className="relative">
          <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
          <input
            type={showNew ? "text" : "password"}
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-10 text-sm text-slate-900 focus:border-[#0A0060] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowNew(!showNew)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
          >
            {showNew ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
          Confirm New Password
        </label>
        <div className="relative">
          <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
          <input
            type={showNew ? "text" : "password"}
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-[#0A0060] focus:outline-none"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-xl bg-[#0A0060] hover:bg-[#120088] text-white py-3 text-sm font-bold shadow-sm transition-colors disabled:opacity-60"
      >
        {loading ? "Saving..." : "Save New Password"}
      </button>
    </form>
  );
}

export default function AdminResetPasswordPage() {
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-slate-200">
        <Suspense fallback={<p className="text-xs text-slate-500 text-center">Loading...</p>}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}
