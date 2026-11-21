"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Mail, ArrowLeft, CheckCircle2, Info, Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth/auth-context";

export default function ForgotPasswordPage() {
  const { forgotPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !email.includes("@")) {
      setError("Please provide a valid registered email address.");
      return;
    }

    setError("");
    setLoading(true);

    const res = await forgotPassword(email);
    setLoading(false);

    if (res.success) {
      setSent(true);
    } else {
      setError(res.error || "Failed to dispatch reset link. Please try again.");
    }
  };

  return (
    <main className="min-h-[calc(100vh-64px)] flex flex-col md:flex-row">
      {/* Left side - Branding */}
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
            Recover your Dellics Account.
          </h2>
          <p className="text-slate-300">
            Submit your registered email address to receive a secure password recovery link.
          </p>
        </div>

        <p className="text-xs text-slate-500">
          &copy; {new Date().getFullYear()} Dellics Education Consult. All Rights Reserved.
        </p>
      </div>

      {/* Right side - Form */}
      <div className="flex-1 flex items-center justify-center bg-white p-6 sm:p-12 relative">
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
            Reset Password
          </h1>
          <p className="text-sm text-slate-500 mb-6">
            Enter the email associated with your Dellics Ecosystem Account.
          </p>

          {/* Ecosystem Notice */}
          <div className="flex items-start gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200 mb-6">
            <Info className="w-5 h-5 text-brand-orange shrink-0 mt-0.5" />
            <p className="text-[13px] text-slate-700 leading-relaxed">
              <strong>Ecosystem Account</strong>
              <br />
              Resetting your password will update your credentials across both Dellics Education Consult and Dellics Travels.
            </p>
          </div>

          {!sent ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="reset-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="email"
                    id="reset-email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy transition-all"
                    placeholder="Enter your registered email"
                    required
                  />
                </div>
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
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send Reset Link"}
              </button>
            </form>
          ) : (
            <div className="text-center space-y-4 py-4">
              <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Check Your Email</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                If an account exists for <strong className="text-slate-800">{email}</strong>, a secure password reset link has been dispatched. The link is valid for 60 minutes.
              </p>
              <div className="pt-2">
                <Link
                  href="/login"
                  className="inline-block w-full py-2.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
                >
                  Return to Log In
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
