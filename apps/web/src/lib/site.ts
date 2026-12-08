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

export const SITE = {
  name: "Dellics Travels",
  legalName: "Dellics Travels",
  registrationNumber: "BN076061024",
  whatsappNumber: DELLICS_SHARED.phones.whatsappNumber,
  phone: DELLICS_SHARED.phones.primaryRaw,
  phoneDisplay: DELLICS_SHARED.phones.primary,
  visaCompliancePhone: DELLICS_SHARED.phones.visaCompliance,
  visaCompliancePhoneRaw: DELLICS_SHARED.phones.visaComplianceRaw,
  email: DELLICS_SHARED.emails.travelsInfo,
  offices: {
    ghana: {
      entity: "Dellics Travels",
      address: DELLICS_SHARED.hq.address,
      postalAddress: DELLICS_SHARED.hq.postalAddress,
      region: DELLICS_SHARED.hq.addressParts.region,
      country: DELLICS_SHARED.hq.addressParts.country,
      phone: DELLICS_SHARED.phones.primaryRaw,
      phoneDisplay: DELLICS_SHARED.phones.primary,
      email: DELLICS_SHARED.emails.travelsInfo,
    },
  },
  address: DELLICS_SHARED.hq.address,
  postalAddress: DELLICS_SHARED.hq.postalAddress,
  addressParts: DELLICS_SHARED.hq.addressParts,
  coordinates: DELLICS_SHARED.hq.coordinates,
  maps: DELLICS_SHARED.hq.maps,
  travelUrl: "https://mytravel.io/dellicstravels",
};

export const API_URL = sanitizeApiUrl(process.env.NEXT_PUBLIC_API_URL);
