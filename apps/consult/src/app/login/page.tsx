"use client";
import Link from "next/link";
import { useState } from "react";
import Image from "next/image";
import { Eye, EyeOff, Mail, Lock, ArrowRight, ArrowLeft, Home, Loader2, Info } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-context";

export default function LoginPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const router = useRouter();
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setLoginError("");

    const res = await login(email, password);
    setIsLoading(false);

    if (res.success) {
      router.push("/portal");
    } else {
      setLoginError(res.error || "Login failed. Please check your credentials or register.");
    }
  };

  return (
    <main className="min-h-[calc(100vh-64px)] flex flex-col md:flex-row">
      {/* Left side - Branding */}
      <div className="hidden md:flex flex-1 bg-navy p-12 flex-col justify-between relative">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-block group">
            <Image src="/logo.jpg" alt="Dellics Education Consult" width={100} height={100} className="rounded-xl object-contain bg-white p-1 transition-transform group-hover:scale-105" unoptimized />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 hover:text-white transition-colors py-2 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/10 group"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
            <span>Back to Home</span>
          </Link>
        </div>
        <div className="max-w-md">
          <h2 className="text-3xl font-display font-semibold text-white mb-4">
            Manage your study abroad journey.
          </h2>
          <p className="text-slate-300">
            Access your application milestones, document locker, and university tracking in one secure place.
          </p>
        </div>
        <p className="text-xs text-slate-500">
          &copy; {new Date().getFullYear()} Dellics Education Consult. All Rights Reserved.
        </p>
      </div>

      {/* Right side - Auth Form */}
      <div className="flex-1 flex items-center justify-center bg-white p-6 sm:p-12 relative">
        <div className="w-full max-w-sm">
          {/* Top Back to Home Button for Students */}
          <div className="mb-6 flex items-center justify-between">
            <Link
              href="/"
              onClick={(e) => {
                e.preventDefault();
                router.push('/');
              }}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-navy transition-all py-2 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200/80 shadow-sm group"
              id="back-to-home-btn"
            >
              <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1 text-slate-600 group-hover:text-navy" />
              <span>Back to Home</span>
            </Link>

            <Link
              href="/"
              onClick={(e) => {
                e.preventDefault();
                router.push('/');
              }}
              className="text-xs font-semibold text-brand-orange hover:text-brand-orange-light transition-colors inline-flex items-center gap-1"
              title="Return to Home Page"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Home</span>
            </Link>
          </div>

          <div className="md:hidden text-center mb-6">
            <Link href="/" className="inline-block">
              <Image src="/logo.jpg" alt="Dellics Education Consult" width={80} height={80} className="rounded-xl object-contain bg-slate-50 p-1 mx-auto" unoptimized />
            </Link>
          </div>

          <h1 className="text-2xl font-display font-semibold text-slate-900 mb-2">
            {showForgot ? "Reset your password" : "Welcome back"}
          </h1>
          <p className="text-sm text-slate-500 mb-8">
            {showForgot
              ? "Enter the email address associated with your Dellics account."
              : "Sign in to continue to your dashboard."}
          </p>

          {!showForgot ? (
            <>
              {/* Ecosystem Notice */}
              <div className="flex items-start gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200 mb-6">
                <Info className="w-5 h-5 text-brand-orange shrink-0 mt-0.5" />
                <p className="text-[13px] text-slate-700 leading-relaxed">
                  <strong>Ecosystem Account</strong><br />
                  Your account works across Dellics Education Consult and Dellics Travels.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="email"
                      id="login-email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy transition-all"
                      placeholder="Enter your email"
                      required
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
                      Password
                    </label>
                    <Link href="/forgot-password" className="text-xs font-medium text-slate-500 hover:text-navy transition-colors">
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type={showPassword ? "text" : "password"}
                      id="login-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-10 pr-12 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy transition-all"
                      placeholder="Enter your password"
                      required
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {loginError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs font-medium">
                    {loginError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2.5 mt-2 rounded-lg bg-navy text-white font-medium text-sm hover:bg-navy-light disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Log In <ArrowRight className="w-4 h-4" /></>}
                </button>
              </form>

              <p className="text-center text-sm text-slate-500 mt-6">
                Don't have an account?{" "}
                <Link href="/signup" className="font-medium text-navy hover:text-brand-orange transition-colors">
                  Apply Now
                </Link>
              </p>
            </>
          ) : (
            <>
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
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy transition-all"
                      placeholder="Enter your registered email"
                      required
                    />
                  </div>
                </div>
                <button type="submit" disabled={isLoading} className="w-full py-2.5 mt-2 rounded-lg bg-navy text-white font-medium text-sm hover:bg-navy-light disabled:opacity-50 transition-colors flex items-center justify-center gap-2">
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send Reset Link"}
                </button>
              </form>
              <p className="text-center text-sm text-slate-500 mt-6">
                Remember your password?{" "}
                <button type="button" onClick={() => setShowForgot(false)} className="font-medium text-navy hover:text-brand-orange transition-colors">
                  Back to Log In
                </button>
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

