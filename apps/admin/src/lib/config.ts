import { DELLICS_SHARED } from "@dellics/config";

export function sanitizeApiUrl(url: string | undefined): string {
  if (!url) return "http://localhost:3000";
  return url
    .trim()
    .replace(/\\r|\\n|\\t/gi, "")
    .replace(/[\r\n\t\v\f]+/g, "")
    .replace(/[\/\\]+n(?=[\/\\]|$)/gi, "")
    .replace(/[\/\\]+$/, "");
}

export function sanitizeWebUrl(url: string | undefined): string {
  if (!url) return "http://localhost:3001";
  return url
    .trim()
    .replace(/\\r|\\n|\\t/gi, "")
    .replace(/[\r\n\t\v\f]+/g, "")
    .replace(/[\/\\]+$/, "");
}

export const ADMIN_CONFIG = {
  appName: "Dellics Travels Admin Portal",
  apiUrl: sanitizeApiUrl(process.env.NEXT_PUBLIC_API_URL),
  webUrl: sanitizeWebUrl(process.env.NEXT_PUBLIC_WEB_URL),
  supportEmail: DELLICS_SHARED.emails.travelsInfo,
  phone: DELLICS_SHARED.phones.primary,
  address: DELLICS_SHARED.hq.address,
  postalAddress: DELLICS_SHARED.hq.postalAddress,
  defaultRefundLimitGHS: 500,
};
