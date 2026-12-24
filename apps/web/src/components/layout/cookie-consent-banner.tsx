"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Cookie, Check, X } from "lucide-react";

export interface WebCookieConsentPreferences {
  necessary: boolean;
  analytics: boolean;
  marketing: boolean;
  timestamp: string;
}

const STORAGE_KEY = "dellics_web_cookie_consent_v1";

export function CookieConsentBanner() {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        const timer = setTimeout(() => setVisible(true), 600);
        return () => clearTimeout(timer);
      }
    } catch {
      // Ignore private mode storage errors
    }
  }, []);

  const saveConsent = (accepted: boolean) => {
    const preferences: WebCookieConsentPreferences = {
      necessary: true,
      analytics: accepted,
      marketing: accepted,
      timestamp: new Date().toISOString(),
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
      window.dispatchEvent(
        new CustomEvent("dellics_web_cookie_consent_updated", { detail: preferences })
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
      className="fixed bottom-0 inset-x-0 z-50 p-4 sm:p-6 pointer-events-none"
    >
      <div className="max-w-4xl mx-auto bg-slate-900/95 backdrop-blur-md text-white rounded-3xl p-5 sm:p-6 border border-slate-700/80 shadow-2xl pointer-events-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
            <Cookie className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="font-bold text-white text-sm">
              Your Privacy &amp; Cookie Preferences
            </div>
            <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
              We use essential cookies to keep your booking session secure. Optional analytics and advertising cookies (including Meta Pixel) are loaded only if you accept.
            </p>
            <div className="pt-1">
              <Link
                href="/cookies"
                className="text-xs text-amber-400 hover:text-white underline transition-colors"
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
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-xs font-bold text-slate-950 shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Accept All
          </button>
        </div>
      </div>
    </div>
  );
}
