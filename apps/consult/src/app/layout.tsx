import type { Metadata } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "../components/layout/site-header";
import { SiteFooter } from "../components/layout/site-footer";
import { CookieConsentBanner } from "../components/layout/CookieConsentBanner";
import { AnalyticsProvider } from "../components/analytics/AnalyticsProvider";
import { MetaPixel } from "../components/analytics/MetaPixel";
import { AuthProvider } from "../components/auth/auth-context";
import { COMPANY_DETAILS } from "@/lib/config";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-poppins",
});

export const metadata: Metadata = {
  title: "Dellics Education Consult – Your International Education & Student Mobility Partner",
  description: "Dellics Education Consult – Your International Education & Student Mobility Partner. We turn study abroad aspirations into reality with end-to-end support.",
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/logo.jpg" },
      { url: "/favicon.png" },
      { url: "/icon.png" }
    ],
    shortcut: "/favicon.ico",
    apple: "/logo.jpg",
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: COMPANY_DETAILS.businessName,
    url: COMPANY_DETAILS.url,
    email: COMPANY_DETAILS.emails.info,
    telephone: COMPANY_DETAILS.phoneRaw,
    contactPoint: [
      {
        "@type": "ContactPoint",
        telephone: COMPANY_DETAILS.phoneRaw,
        contactType: "admissions",
        email: COMPANY_DETAILS.emails.admissions,
      },
      {
        "@type": "ContactPoint",
        telephone: COMPANY_DETAILS.visaCompliancePhoneRaw,
        contactType: "visa compliance",
        email: COMPANY_DETAILS.emails.support,
      },
    ],
    address: {
      "@type": "PostalAddress",
      streetAddress: COMPANY_DETAILS.addressParts.street,
      addressLocality: COMPANY_DETAILS.addressParts.city,
      addressRegion: COMPANY_DETAILS.addressParts.region,
      addressCountry: COMPANY_DETAILS.addressParts.countryCode,
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: Number(COMPANY_DETAILS.coordinates.lat),
      longitude: Number(COMPANY_DETAILS.coordinates.lng),
    },
  };

  return (
    <html lang="en" className={`${inter.variable} ${poppins.variable}`}>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
      </head>
      <body className="antialiased min-h-screen flex flex-col font-sans">
        <AuthProvider>
          <AnalyticsProvider />
          <MetaPixel />
          <SiteHeader />
          {children}
          <SiteFooter />
          <CookieConsentBanner />
        </AuthProvider>
      </body>
    </html>
  );
}
