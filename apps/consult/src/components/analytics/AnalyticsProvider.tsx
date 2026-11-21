"use client";

import React, { useEffect, useState } from "react";
import Script from "next/script";

const STORAGE_KEY = "dellics_consult_cookie_consent_v1";

export function AnalyticsProvider() {
  const [consentGranted, setConsentGranted] = useState(false);
  const gaId = process.env.NEXT_PUBLIC_GA_ID;

  useEffect(() => {
    // Check initial stored preference
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.analytics === true) {
          setConsentGranted(true);
        }
      }
    } catch {
      // Ignore
    }

    // Listen for consent changes in real-time
    const handleConsentChange = (event: Event) => {
      const customEvent = event as CustomEvent;
      if (customEvent.detail?.analytics === true) {
        setConsentGranted(true);
      } else {
        setConsentGranted(false);
      }
    };

    window.addEventListener("dellics_cookie_consent_updated", handleConsentChange);
    return () => {
      window.removeEventListener("dellics_cookie_consent_updated", handleConsentChange);
    };
  }, []);

  // Strict Compliance: Never load or inject analytics scripts unless consent is explicitly granted
  if (!consentGranted || !gaId) {
    return null;
  }

  return (
    <>
      <Script
        strategy="afterInteractive"
        src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
      />
      <Script
        id="google-analytics"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${gaId}', {
              page_path: window.location.pathname,
              anonymize_ip: true
            });
          `,
        }}
      />
    </>
  );
}
