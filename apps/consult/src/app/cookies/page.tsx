import type { Metadata } from "next";
import Link from "next/link";
import { Cookie, ShieldCheck, ChevronRight, Mail, Phone, MapPin, Building2, CheckCircle2, Lock } from "lucide-react";
import { COMPANY_DETAILS } from "@/lib/config";

export const metadata: Metadata = {
  title: "Cookie Policy | Dellics Education Consult",
  description:
    "Official Cookie Policy of Dellics Education Consult explaining how we use essential cookies and optional analytics.",
};

export default function CookiePolicyPage() {
  const lastUpdated = "November 25, 2026";

  return (
    <main className="min-h-screen bg-slate-50 font-sans py-16 sm:py-24">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500 mb-8">
          <Link href="/" className="hover:text-brand-orange transition-colors">Home</Link>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-400">Legal</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-navy font-semibold">Cookie Policy</span>
        </nav>

        {/* Header Hero */}
        <div className="bg-white rounded-3xl p-8 sm:p-12 shadow-sm border border-slate-200/80 mb-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-orange/10 text-brand-orange text-xs font-bold uppercase tracking-wider mb-4">
            <Cookie className="w-4 h-4" /> Transparency Notice
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-bold text-navy tracking-tight mb-4">
            COOKIE POLICY
          </h1>
          <p className="text-slate-600 text-base sm:text-lg leading-relaxed">
            This Cookie Policy explains how <strong>{COMPANY_DETAILS.businessName}</strong> (“we,” “us,” or “our”) uses cookies and local browser storage across our website and student portal.
          </p>
          <p className="text-slate-600 text-sm sm:text-base leading-relaxed mt-3">
            We are committed to transparent and minimal data collection. We only use essential cookies to maintain secure sessions and load optional analytics cookies if you explicitly give your consent.
          </p>
          <div className="mt-6 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <span>Last updated: <strong className="text-slate-700">{lastUpdated}</strong></span>
            <span>Governing Law: <strong className="text-slate-700">{COMPANY_DETAILS.jurisdiction}</strong></span>
          </div>
        </div>

        {/* Content Document */}
        <article className="bg-white rounded-3xl p-8 sm:p-12 shadow-sm border border-slate-200/80 prose prose-slate max-w-none space-y-10 text-slate-700 leading-relaxed">
          
          {/* Section 1 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">1</span>
              What Are Cookies and Local Storage?
            </h2>
            <p>
              Cookies are small text files placed on your computer or mobile device by a website when you visit. They are widely used to make websites work efficiently, provide secure authentication, and remember your preferences over time.
            </p>
            <p className="mt-2">
              In addition to standard HTTP cookies, we also use <strong>Local Storage</strong> (a secure browser-based storage feature) to remember your cookie consent preferences and application UI states across sessions.
            </p>
            <p className="mt-2 text-sm text-slate-600">
              This Policy should be read alongside our{" "}
              <Link href="/privacy" className="text-brand-orange font-semibold hover:underline">
                Privacy Policy
              </Link>{" "}
              and{" "}
              <Link href="/terms" className="text-brand-orange font-semibold hover:underline">
                Terms of Service
              </Link>.
            </p>
          </section>

          {/* Section 2 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">2</span>
              Cookies and Storage Technologies We Actually Use
            </h2>
            <p className="mb-4">
              We strictly limit our use of cookies to what is genuinely required to provide our educational consultancy platform:
            </p>

            <div className="space-y-6">
              
              {/* Category 1: Strictly Necessary */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center gap-2 text-navy font-bold text-sm">
                  <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>A. Strictly Necessary &amp; Essential Cookies (Always Active)</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  These cookies and local storage tokens are essential for the operation of the website and cannot be switched off in our systems. They enable fundamental security, session authentication, and portal access.
                </p>
                <div className="rounded-xl border border-slate-200 overflow-hidden text-xs">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                        <th className="py-2 px-3 text-left">Key / Cookie Name</th>
                        <th className="py-2 px-3 text-left">Purpose</th>
                        <th className="py-2 px-3 text-left">Duration</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-600">
                      <tr>
                        <td className="py-2.5 px-3 font-mono font-semibold text-navy">dellics_student_token</td>
                        <td className="py-2.5 px-3">Session authentication token to keep you signed in securely to your student portal</td>
                        <td className="py-2.5 px-3">Session / 30 days</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-mono font-semibold text-navy">dellics_consult_cookie_consent_v1</td>
                        <td className="py-2.5 px-3">Local storage record storing your cookie choices (necessary: true, analytics: accepted/rejected)</td>
                        <td className="py-2.5 px-3">1 year</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Category 2: Optional Analytics */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center gap-2 text-navy font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>B. Optional Analytics Cookies (Requires Your Explicit Consent)</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  We use Google Analytics to understand how visitors interact with our educational guides, university destination pages, and inquiry forms. This information is collected on an aggregated and anonymized basis.
                </p>
                <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl text-xs text-blue-950 leading-relaxed">
                  <strong>Consent Rule:</strong> Analytics cookies (such as <code className="bg-white px-1 py-0.5 rounded font-mono">_ga</code> and <code className="bg-white px-1 py-0.5 rounded font-mono">_ga_*</code>) are <strong>only loaded if you explicitly click “Accept All”</strong> on our cookie consent banner. If you click “Reject” or dismiss the banner, analytics scripts are never executed.
                </div>
                <div className="rounded-xl border border-slate-200 overflow-hidden text-xs">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                        <th className="py-2 px-3 text-left">Cookie Name</th>
                        <th className="py-2 px-3 text-left">Purpose</th>
                        <th className="py-2 px-3 text-left">Duration</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-600">
                      <tr>
                        <td className="py-2.5 px-3 font-mono font-semibold text-navy">_ga</td>
                        <td className="py-2.5 px-3">Distinguishes unique visitors for anonymous website traffic reporting</td>
                        <td className="py-2.5 px-3">2 years</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-mono font-semibold text-navy">_ga_*</td>
                        <td className="py-2.5 px-3">Maintains visitor session state for Google Analytics 4</td>
                        <td className="py-2.5 px-3">2 years</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Category 3: Advertising & Meta Pixel Cookies (Consent-Gated) */}
              <div className="p-5 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-2 text-xs text-amber-950">
                <div className="font-bold text-amber-900 text-sm flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Advertising &amp; Conversion Cookies (Meta Pixel — Consent Required)</span>
                </div>
                <p className="leading-relaxed">
                  With your explicit consent via our Cookie Consent Banner, {COMPANY_DETAILS.businessName} uses the <strong>Meta Pixel</strong> (cookies such as <code>_fbp</code>) to measure the effectiveness of our educational outreach campaigns and record consultation inquiries. If you click &ldquo;Reject&rdquo;, Meta Pixel is never loaded.
                </p>
              </div>

            </div>
          </section>

          {/* Section 3 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">3</span>
              How to Manage Your Cookie Preferences
            </h2>
            <p>
              You have complete control over how cookies are used during your visits to our website:
            </p>
            <ul className="list-disc pl-6 space-y-2 mt-3 text-sm text-slate-600">
              <li>
                <strong>On Our Website:</strong> You can choose to “Accept All” or “Reject” non-essential cookies via our Cookie Consent Banner upon your first visit. You can reset your preference at any time by clearing your browser's local storage for this domain.
              </li>
              <li>
                <strong>Through Your Web Browser:</strong> Most web browsers allow you to manage cookie settings, including blocking all cookies, deleting existing cookies, or alerting you when a cookie is placed.
              </li>
            </ul>

            <div className="mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 space-y-2">
              <span className="font-bold text-navy block">Browser Cookie Management Links:</span>
              <ul className="list-disc pl-5 space-y-1">
                <li><a href="https://support.google.com/chrome/answer/95647" target="_blank" rel="noopener noreferrer" className="text-brand-orange hover:underline">Google Chrome</a></li>
                <li><a href="https://support.apple.com/guide/safari/manage-cookies-sfri11471/mac" target="_blank" rel="noopener noreferrer" className="text-brand-orange hover:underline">Apple Safari</a></li>
                <li><a href="https://support.mozilla.org/en-US/kb/enhanced-tracking-protection-firefox-desktop" target="_blank" rel="noopener noreferrer" className="text-brand-orange hover:underline">Mozilla Firefox</a></li>
                <li><a href="https://support.microsoft.com/en-us/microsoft-edge/delete-cookies-in-microsoft-edge-63947406-40ac-c3b8-57b9-2a946a29ae09" target="_blank" rel="noopener noreferrer" className="text-brand-orange hover:underline">Microsoft Edge</a></li>
              </ul>
              <p className="text-[11px] text-slate-500 pt-1">
                Note: Disabling all cookies in your browser settings will prevent you from signing in to your student portal.
              </p>
            </div>
          </section>

          {/* Section 4 */}
          <section className="pt-2">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">4</span>
              Questions &amp; Contact Details
            </h2>
            <p className="mb-6">
              If you have any questions or concerns regarding our use of cookies or privacy practices, please contact our support team:
            </p>
            
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-6 space-y-4 text-sm text-slate-700">
              <div className="font-bold text-navy text-base">{COMPANY_DETAILS.businessName}</div>

              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-brand-orange shrink-0" />
                <div>
                  <span className="text-xs text-slate-500 block">Student Support &amp; Privacy Requests:</span>
                  <a href={`mailto:${COMPANY_DETAILS.emails.support}`} className="text-brand-orange font-semibold hover:underline">
                    {COMPANY_DETAILS.emails.support}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-brand-orange shrink-0" />
                <div>
                  <span className="text-xs text-slate-500 block">General Enquiries:</span>
                  <a href={`mailto:${COMPANY_DETAILS.emails.info}`} className="text-brand-orange font-semibold hover:underline">
                    {COMPANY_DETAILS.emails.info}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-brand-orange shrink-0" />
                <div>
                  <span className="text-xs text-slate-500 block">Telephone:</span>
                  <a href={`tel:${COMPANY_DETAILS.phoneRaw}`} className="text-slate-800 font-semibold hover:text-brand-orange">
                    {COMPANY_DETAILS.phone}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-brand-orange shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs text-slate-500 block">Office Address:</span>
                  <span className="block">{COMPANY_DETAILS.address}</span>
                  <span className="block text-xs text-slate-500 mt-0.5">Postal Address: {COMPANY_DETAILS.postalAddress}</span>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-500 pt-6">
              &copy; {new Date().getFullYear()} {COMPANY_DETAILS.businessName}. All Rights Reserved.
            </p>
          </section>

        </article>
      </div>
    </main>
  );
}
