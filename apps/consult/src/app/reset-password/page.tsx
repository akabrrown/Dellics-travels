"use client";

import React, { useState, useEffect, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, Info } from "lucide-react";
import { useAuth } from "@/components/auth/auth-context";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { resetPassword } = useAuth();

  const token = searchParams.get("token") || "";
  const emailParam = searchParams.get("email") || "";

  const [email, setEmail] = useState(emailParam);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (emailParam) {
      setEmail(emailParam);
    }
  }, [emailParam]);

  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!token) {
      setError("Recovery token is missing. Please open the exact link from your email.");
      return;
    }

    if (!email) {
      setError("Email address is missing.");
      return;
    }

    if (!hasMinLength || !hasUppercase || !hasLowercase || !hasNumber) {
      setError("Password must be at least 8 characters with uppercase, lowercase, and a number.");
      return;
    }

    if (!passwordsMatch) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    const res = await resetPassword(email, token, password);
    setLoading(false);

    if (res.success) {
      setSuccess(true);
    } else {
      setError(res.error || "Failed to reset password. The link may have expired.");
    }
  };

  return (
    <div className="w-full max-w-sm">
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/login"
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-navy transition-all py-2 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200/80 shadow-sm group"
        >
          <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1 text-slate-600 group-hover:text-navy" />
          <span>Back to Log In</span>
        </Link>
      </div>

      <h1 className="text-2xl font-display font-semibold text-slate-900 mb-2">
        Choose New Password
      </h1>
      <p className="text-sm text-slate-500 mb-6">
        Create a new password for your Dellics Ecosystem Account.
      </p>

      {/* Ecosystem Notice */}
      <div className="flex items-start gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200 mb-6">
        <Info className="w-5 h-5 text-brand-orange shrink-0 mt-0.5" />
        <p className="text-[13px] text-slate-700 leading-relaxed">
          <strong>Ecosystem Account</strong>
          <br />
          This new password will work across both Dellics Education Consult and Dellics Travels.
        </p>
      </div>

      {!success ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email-display" className="block text-sm font-medium text-slate-700 mb-1.5">
              Account Email
            </label>
            <input
              type="email"
              id="email-display"
              value={email}
              disabled
              className="w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-500 cursor-not-allowed"
            />
          </div>

          <div>
            <label htmlFor="new-password" className="block text-sm font-medium text-slate-700 mb-1.5">
              New Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type={showPassword ? "text" : "password"}
                id="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-12 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy transition-all"
                placeholder="At least 8 characters"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="confirm-new-password" className="block text-sm font-medium text-slate-700 mb-1.5">
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type={showPassword ? "text" : "password"}
                id="confirm-new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy transition-all"
                placeholder="Re-enter password"
                required
              />
            </div>
          </div>

          {/* Validation Checklist */}
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-1">
            <div className={hasMinLength ? "text-emerald-700 font-medium" : "text-slate-500"}>
              • At least 8 characters
            </div>
            <div className={hasUppercase ? "text-emerald-700 font-medium" : "text-slate-500"}>
              • At least one uppercase letter (A-Z)
            </div>
            <div className={hasLowercase ? "text-emerald-700 font-medium" : "text-slate-500"}>
              • At least one lowercase letter (a-z)
            </div>
            <div className={hasNumber ? "text-emerald-700 font-medium" : "text-slate-500"}>
              • At least one number (0-9)
            </div>
            {confirmPassword.length > 0 && (
              <div className={passwordsMatch ? "text-emerald-700 font-medium" : "text-red-600"}>
                • {passwordsMatch ? "Passwords match" : "Passwords do not match"}
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 mt-2 rounded-lg bg-navy text-white font-medium text-sm hover:bg-navy-light disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save New Password"}
          </button>
        </form>
      ) : (
        <div className="text-center space-y-4 py-4">
          <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">Password Reset Complete</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your new password is now active across both Dellics Education Consult and Dellics Travels. You can log in immediately.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => router.push("/login")}
              className="w-full py-2.5 rounded-lg bg-navy text-white text-xs font-semibold hover:bg-navy-light transition-colors"
            >
              Log In Now
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="min-h-[calc(100vh-64px)] flex flex-col md:flex-row">
      <div className="hidden md:flex flex-1 bg-navy p-12 flex-col justify-between relative">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-block group">
            <Image
              src="/logo.jpg"
              alt="Dellics Education Consult"
              width={100}
              height={100}
              className="rounded-xl object-contain bg-white p-1 transition-transform group-hover:scale-105"
              unoptimized
            />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 hover:text-white transition-colors py-2 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/10 group"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
            <span>Back to Log In</span>
          </Link>
        </div>

        <div className="max-w-md">
          <h2 className="text-3xl font-display font-semibold text-white mb-4">
            Security & Account Protection.
          </h2>
          <p className="text-slate-300">
            Create a strong, unique password to secure your university placements, documents, and travel profile.
          </p>
        </div>

        <p className="text-xs text-slate-500">
          &copy; {new Date().getFullYear()} Dellics Education Consult. All Rights Reserved.
        </p>
      </div>

      <div className="flex-1 flex items-center justify-center bg-white p-6 sm:p-12 relative">
        <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Loading recovery form...</div>}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </main>
  );
}
