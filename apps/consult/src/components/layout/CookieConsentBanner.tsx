"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Cookie, ShieldCheck, Check, X } from "lucide-react";

export interface CookieConsentPreferences {
  necessary: boolean;
  analytics: boolean;
  marketing: boolean;
  timestamp: string;
}

const STORAGE_KEY = "dellics_consult_cookie_consent_v2";

export function CookieConsentBanner() {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        // Small delay so page loads before banner slides up
        const timer = setTimeout(() => setVisible(true), 600);
        return () => clearTimeout(timer);
      }
    } catch {
      // LocalStorage not available (e.g. private mode)
    }
  }, []);

  const saveConsent = (accepted: boolean) => {
    const preferences: CookieConsentPreferences = {
      necessary: true,
      analytics: accepted,
      marketing: accepted,
      timestamp: new Date().toISOString(),
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
      window.dispatchEvent(
        new CustomEvent("dellics_cookie_consent_updated", { detail: preferences })
      );
    } catch {
      // Ignore
    }

    setVisible(false);
  };

  if (!mounted || !visible) return null;

  return (
    <div
      role="region"
      aria-label="Cookie consent banner"
      className="fixed bottom-0 inset-x-0 z-50 p-4 sm:p-6 animate-in slide-in-from-bottom duration-500 pointer-events-none"
    >
      <div className="max-w-4xl mx-auto bg-slate-900/95 backdrop-blur-md text-white rounded-3xl p-5 sm:p-6 border border-slate-700/80 shadow-2xl pointer-events-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-2xl bg-brand-orange/20 text-brand-orange flex items-center justify-center shrink-0 mt-0.5">
            <Cookie className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="font-bold text-white text-sm flex items-center gap-2">
              <span>Your Privacy &amp; Cookie Preferences</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
              We use strictly necessary cookies to keep you signed in to your student portal and securely process applications. We only load optional analytics and advertising cookies (such as Meta Pixel) with your explicit consent to improve our guidance and outreach.
            </p>
            <div className="pt-1">
              <Link
                href="/cookies"
                className="text-xs text-brand-orange hover:text-white underline transition-colors"
              >
                Read our Cookie Policy &rarr;
              </Link>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto shrink-0 justify-end">
          <button
            type="button"
            onClick={() => saveConsent(false)}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-600 hover:border-slate-400 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Reject
          </button>
          <button
            type="button"
            onClick={() => saveConsent(true)}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-brand-orange hover:bg-brand-orange-light text-xs font-bold text-white shadow-md shadow-brand-orange/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Accept All
          </button>
        </div>
      </div>
    </div>
  );
}
