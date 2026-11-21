"use client";
import Link from "next/link";
import { useState } from "react";
import Image from "next/image";
import { Eye, EyeOff, Mail, Lock, User, Phone, ArrowRight, ArrowLeft, Home, Loader2, CheckCircle, Users, Info } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-context";

export default function SignupPage() {
  const router = useRouter();
  const { signup } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    terms: false,
    isUnder18: false,
    parentName: "",
    parentEmail: "",
    parentConsent: false,
  });

  const [signupError, setSignupError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignupError("");

    if (!formData.firstName.trim() || !formData.lastName.trim()) {
      setSignupError("Please provide your first and last name.");
      return;
    }
    if (!formData.email || !formData.email.includes("@")) {
      setSignupError("Please enter a valid email address.");
      return;
    }
    if (!formData.password || formData.password.length < 8) {
      setSignupError("Password must be at least 8 characters long.");
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setSignupError("Passwords do not match.");
      return;
    }
    if (!formData.terms) {
      setSignupError("Please agree to the Terms of Service & Privacy Policy.");
      return;
    }
    if (formData.isUnder18) {
      if (!formData.parentName.trim()) {
        setSignupError("Please provide your parent or legal guardian's full name.");
        return;
      }
      if (!formData.parentEmail.trim() || !formData.parentEmail.includes("@")) {
        setSignupError("Please provide a valid parent or legal guardian's email address.");
        return;
      }
      if (!formData.parentConsent) {
        setSignupError("Parental/guardian consent checkbox is required for applicants under 18.");
        return;
      }
    }

    setIsLoading(true);

    const res = await signup({
      firstName: formData.firstName,
      lastName: formData.lastName,
      email: formData.email,
      phone: formData.phone,
      password: formData.password,
      isUnder18: formData.isUnder18,
      parentName: formData.parentName,
      parentEmail: formData.parentEmail,
      parentConsent: formData.parentConsent,
    });
    setIsLoading(false);

    if (res.success) {
      setIsSuccess(true);
    } else {
      setSignupError(res.error || "Signup failed. Please try again.");
    }
  };

  const update = (field: string, value: any) => setFormData((prev) => ({ ...prev, [field]: value }));

  const isExistingAccount = signupError.toLowerCase().includes("already have a dellics account");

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
            Start your study-abroad journey.
          </h2>
          <p className="text-slate-300">
            Create an account to track university applications, upload documents, and connect with advisors.
          </p>
        </div>
        <p className="text-xs text-slate-500">
          &copy; {new Date().getFullYear()} Dellics Education Consult. All Rights Reserved.
        </p>
      </div>

      {/* Right side - Auth Form */}
      <div className="flex-1 flex items-center justify-center bg-white p-6 sm:p-12 relative">
        <div className="w-full max-w-md">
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
            {isSuccess ? "Welcome to Dellics" : "Create an account"}
          </h1>
          <p className="text-sm text-slate-500 mb-6">
            {isSuccess
              ? "Your ecosystem account is active."
              : "Sign up to begin your application process."}
          </p>

          {!isSuccess ? (
            <>
              {/* Ecosystem Account Banner */}
              <div className="flex items-start gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200 mb-6">
                <Info className="w-5 h-5 text-brand-orange shrink-0 mt-0.5" />
                <p className="text-[13px] text-slate-700 leading-relaxed">
                  <strong>Ecosystem Account</strong>
                  <br />
                  Your account works across Dellics Education Consult and Dellics Travels.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="first-name" className="block text-sm font-medium text-slate-700 mb-1.5">First Name</label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input type="text" id="first-name" value={formData.firstName} onChange={(e) => update("firstName", e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy transition-all" placeholder="First name" required />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="last-name" className="block text-sm font-medium text-slate-700 mb-1.5">Last Name</label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input type="text" id="last-name" value={formData.lastName} onChange={(e) => update("lastName", e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy transition-all" placeholder="Last name" required />
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1.5">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input type="email" id="email" value={formData.email} onChange={(e) => update("email", e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy transition-all" placeholder="your@email.com" required />
                  </div>
                </div>

                <div>
                  <label htmlFor="phone" className="block text-sm font-medium text-slate-700 mb-1.5">Phone Number</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input type="tel" id="phone" value={formData.phone} onChange={(e) => update("phone", e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy transition-all" placeholder="+233 ..." required />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input type={showPassword ? "text" : "password"} id="password" value={formData.password} onChange={(e) => update("password", e.target.value)} className="w-full pl-10 pr-12 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy transition-all" placeholder="Min. 8 chars" required minLength={8} />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors">
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="confirm-password" className="block text-sm font-medium text-slate-700 mb-1.5">Confirm</label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input type={showPassword ? "text" : "password"} id="confirm-password" value={formData.confirmPassword} onChange={(e) => update("confirmPassword", e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy transition-all" placeholder="Re-enter" required minLength={8} />
                    </div>
                  </div>
                </div>

                {/* Age Verification & Minor Safeguarding */}
                <div className="pt-1 pb-1">
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                    Applicant Age Verification
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => update("isUnder18", false)}
                      className={`py-2 px-3 text-xs font-semibold rounded-xl border text-center transition-all cursor-pointer ${!formData.isUnder18
                          ? "bg-navy text-white border-navy shadow-sm"
                          : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                        }`}
                    >
                      I am 18 or older
                    </button>
                    <button
                      type="button"
                      onClick={() => update("isUnder18", true)}
                      className={`py-2 px-3 text-xs font-semibold rounded-xl border text-center transition-all cursor-pointer ${formData.isUnder18
                          ? "bg-navy text-white border-navy shadow-sm"
                          : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                        }`}
                    >
                      I am under 18
                    </button>
                  </div>
                </div>

                {/* Conditional Parent/Guardian Fields for Under-18 Students */}
                {formData.isUnder18 && (
                  <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200/80 space-y-3.5 animate-in fade-in duration-300">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-900 uppercase tracking-wider">
                      <Users className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Parent / Guardian Consent Required</span>
                    </div>
                    <p className="text-xs text-amber-800 leading-relaxed">
                      Under the Ghana Data Protection Act (Act 843), students under 18 must provide parent or legal guardian details and consent before starting application assistance.
                    </p>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Parent / Guardian Full Name *
                      </label>
                      <input
                        type="text"
                        value={formData.parentName}
                        onChange={(e) => update("parentName", e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:border-navy"
                        placeholder="e.g. Kwame Mensah"
                        required={formData.isUnder18}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Parent / Guardian Email Address *
                      </label>
                      <input
                        type="email"
                        value={formData.parentEmail}
                        onChange={(e) => update("parentEmail", e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:border-navy"
                        placeholder="parent@example.com"
                        required={formData.isUnder18}
                      />
                    </div>

                    <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={formData.parentConsent}
                        onChange={(e) => update("parentConsent", e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 text-navy focus:ring-navy/20 cursor-pointer"
                        required={formData.isUnder18}
                      />
                      <span className="text-xs text-amber-950 font-medium leading-relaxed">
                        I confirm that my parent or legal guardian has reviewed and consented to my registration, study abroad application assistance, and personal data processing. *
                      </span>
                    </label>
                  </div>
                )}

                <label className="flex items-start gap-3 cursor-pointer py-2">
                  <input type="checkbox" checked={formData.terms} onChange={(e) => update("terms", e.target.checked)} className="mt-1 w-4 h-4 rounded border-slate-300 text-navy focus:ring-navy/20" required />
                  <span className="text-xs text-slate-600 leading-relaxed">
                    I agree to the <Link href="/terms" target="_blank" className="font-medium text-navy hover:text-brand-orange underline transition-colors">Terms of Service</Link> and <Link href="/privacy" target="_blank" className="font-medium text-navy hover:text-brand-orange underline transition-colors">Privacy Policy</Link>
                  </span>
                </label>

                {signupError && (
                  <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs font-medium space-y-2">
                    <p>{signupError}</p>
                    {isExistingAccount && (
                      <div className="pt-1">
                        <Link
                          href="/login"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy text-white text-xs font-semibold hover:bg-navy-light transition-colors"
                        >
                          <span>Log in with existing password</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    )}
                  </div>
                )}

                <button type="submit" disabled={isLoading} className="w-full py-2.5 mt-2 rounded-lg bg-navy text-white font-medium text-sm hover:bg-navy-light disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm">
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Create Account <ArrowRight className="w-4 h-4" /></>}
                </button>

                <p className="text-center text-sm text-slate-500 pt-4">
                  Already have an account?{" "}
                  <Link href="/login" className="font-medium text-navy hover:text-brand-orange transition-colors">Log in</Link>
                </p>
              </form>
            </>
          ) : (
            <div className="text-center space-y-6 py-4">
              <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto">
                <CheckCircle className="w-8 h-8 text-emerald-600" />
              </div>
              <div className="inline-block px-4 py-2 rounded-md bg-slate-50 border border-slate-200 text-sm font-medium text-slate-700">
                {formData.email || "student@example.com"}
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Your Dellics Ecosystem Account has been created with 500 bonus points. Proceed to your student portal to complete your university placement profile.
              </p>
              <button
                type="button"
                onClick={() => router.push("/portal/onboarding")}
                className="w-full py-3 rounded-lg bg-navy text-white font-medium text-sm hover:bg-navy-light transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-md"
              >
                Proceed to Complete Profile <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
