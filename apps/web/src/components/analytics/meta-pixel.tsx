"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";

const STORAGE_KEY = "dellics_web_cookie_consent_v1";

interface QueuedMetaEvent {
  eventName: string;
  params: Record<string, unknown>;
  eventId?: string;
}

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
    __dellicsMetaQueue?: QueuedMetaEvent[];
  }
}

function hasMarketingConsent(): boolean {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return false;
    const parsed = JSON.parse(stored);
    return parsed?.marketing === true;
  } catch {
    return false;
  }
}

function dispatchMetaEvent(eventName: string, params: Record<string, unknown>, eventId?: string) {
  if (typeof window === "undefined" || !hasMarketingConsent()) return;
  const options = eventId ? { eventID: eventId } : undefined;
  if (window.fbq) {
    window.fbq("track", eventName, params, options);
  } else {
    window.__dellicsMetaQueue = window.__dellicsMetaQueue || [];
    window.__dellicsMetaQueue.push({ eventName, params, eventId });
  }
}

export function trackMetaLead(params?: Record<string, unknown>, eventId?: string) {
  if (typeof window === "undefined" || !hasMarketingConsent()) return;
  const id =
    eventId ||
    (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `lead_${crypto.randomUUID()}`
      : `lead_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  try {
    if (sessionStorage.getItem(`dellics_meta_${id}`)) return;
    sessionStorage.setItem(`dellics_meta_${id}`, "1");
  } catch {
    // Ignore storage errors
  }
  dispatchMetaEvent("Lead", params || {}, id);
}

export function trackMetaPurchase(value: number, currency: string, reference?: string) {
  if (typeof window === "undefined" || !hasMarketingConsent()) return;
  if (!Number.isFinite(value) || value <= 0) return;
  const eventId = reference ? `purchase_${reference}` : undefined;
  if (eventId) {
    try {
      if (localStorage.getItem(`dellics_meta_${eventId}`)) return;
      localStorage.setItem(`dellics_meta_${eventId}`, "1");
    } catch {
      // Ignore storage errors
    }
  }
  dispatchMetaEvent("Purchase", { value, currency: currency || "USD" }, eventId);
}

export function MetaPixel() {
  const pixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  const pathname = usePathname();
  const [consentGranted, setConsentGranted] = useState(false);
  const initializedRef = useRef(false);

  useEffect(() => {
    setConsentGranted(hasMarketingConsent());

    const handleConsentChange = (event: Event) => {
      const customEvent = event as CustomEvent;
      setConsentGranted(customEvent.detail?.marketing === true);
    };

    window.addEventListener("dellics_web_cookie_consent_updated", handleConsentChange);
    return () => {
      window.removeEventListener("dellics_web_cookie_consent_updated", handleConsentChange);
    };
  }, []);

  useEffect(() => {
    if (!consentGranted || !pixelId || !initializedRef.current) return;
    window.fbq?.("track", "PageView");
  }, [pathname, consentGranted, pixelId]);

  if (!consentGranted || !pixelId) {
    return null;
  }

  return (
    <Script
      id="meta-pixel-web"
      strategy="afterInteractive"
      onLoad={() => {
        initializedRef.current = true;
        const queued = window.__dellicsMetaQueue || [];
        window.__dellicsMetaQueue = [];
        for (const item of queued) {
          window.fbq?.(
            "track",
            item.eventName,
            item.params,
            item.eventId ? { eventID: item.eventId } : undefined
          );
        }
      }}
      dangerouslySetInnerHTML={{
        __html: `
          !function(f,b,e,v,n,t,s)
          {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
          n.callMethod.apply(n,arguments):n.queue.push(arguments)};
          if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
          n.queue=[];t=b.createElement(e);t.async=!0;
          t.src=v;s=b.getElementsByTagName(e)[0];
          s.parentNode.insertBefore(t,s)}(window, document,'script',
          'https://connect.facebook.net/en_US/fbevents.js');
          fbq('init', '${pixelId}');
          fbq('track', 'PageView');
        `,
      }}
    />
  );
}
