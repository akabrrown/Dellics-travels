import type { Metadata } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "../components/layout/site-header";
import { SiteFooter } from "../components/layout/site-footer";
import { CookieConsentBanner } from "../components/layout/CookieConsentBanner";
import { AnalyticsProvider } from "../components/analytics/AnalyticsProvider";
import { AuthProvider } from "../components/auth/auth-context";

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
  return (
    <html lang="en" className={`${inter.variable} ${poppins.variable}`}>
      <body className="antialiased min-h-screen flex flex-col font-sans">
        <AuthProvider>
          <AnalyticsProvider />
          <SiteHeader />
          {children}
          <SiteFooter />
          <CookieConsentBanner />
        </AuthProvider>
      </body>
    </html>
  );
}
