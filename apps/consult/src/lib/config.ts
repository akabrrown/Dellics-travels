import { DELLICS_SHARED } from "@dellics/config";

/**
 * Centralized Company Details and Configuration for Dellics Education Consult
 * Used across Privacy Policy, Terms of Service, Cookie Policy, Footer, Contact, and JSON-LD.
 */

export const CONSULT_EMAILS = {
  info: DELLICS_SHARED.emails.consultInfo,
  admissions: DELLICS_SHARED.emails.consultAdmissions,
  support: DELLICS_SHARED.emails.consultSupport,
  partnerships: DELLICS_SHARED.emails.consultPartnerships,
} as const;

export const COMPANY_DETAILS = {
  businessName: "Dellics Education Consult",
  legalName: "Dellics Education Consult",
  registrationNumber: "BN063030826",
  registrationType: "Registered Business Name (Ghana)",
  jurisdiction: "Republic of Ghana",
  address: DELLICS_SHARED.hq.address,
  postalAddress: DELLICS_SHARED.hq.postalAddress,
  addressParts: DELLICS_SHARED.hq.addressParts,
  coordinates: DELLICS_SHARED.hq.coordinates,
  maps: DELLICS_SHARED.hq.maps,
  phone: DELLICS_SHARED.phones.primary,
  phoneRaw: DELLICS_SHARED.phones.primaryRaw,
  visaCompliancePhone: DELLICS_SHARED.phones.visaCompliance,
  visaCompliancePhoneRaw: DELLICS_SHARED.phones.visaComplianceRaw,
  whatsappUrl: DELLICS_SHARED.phones.whatsappUrl,
  domain: process.env.NEXT_PUBLIC_CONSULT_DOMAIN || "dellicseducation.com",
  url: process.env.NEXT_PUBLIC_CONSULT_URL || "https://www.dellicseducation.com",
  emails: CONSULT_EMAILS,
  parentCompany: {
    name: "Dellics Travels",
    url: process.env.NEXT_PUBLIC_TRAVELS_URL || "https://dellicstravels.com",
  },
} as const;

export const CONSULT_CONFIG = {
  name: COMPANY_DETAILS.businessName,
  legalName: COMPANY_DETAILS.legalName,
  registrationNumber: COMPANY_DETAILS.registrationNumber,
  domain: COMPANY_DETAILS.domain,
  url: COMPANY_DETAILS.url,
  emails: CONSULT_EMAILS,
  phone: COMPANY_DETAILS.phoneRaw,
  phoneDisplay: COMPANY_DETAILS.phone,
  visaCompliancePhone: COMPANY_DETAILS.visaCompliancePhoneRaw,
  visaCompliancePhoneDisplay: COMPANY_DETAILS.visaCompliancePhone,
  whatsappUrl: COMPANY_DETAILS.whatsappUrl,
  coordinates: COMPANY_DETAILS.coordinates,
  maps: COMPANY_DETAILS.maps,
  address: {
    line1: COMPANY_DETAILS.addressParts.street,
    city: COMPANY_DETAILS.addressParts.city,
    region: COMPANY_DETAILS.addressParts.region,
    country: COMPANY_DETAILS.addressParts.country,
    postalAddress: COMPANY_DETAILS.postalAddress,
    full: COMPANY_DETAILS.address,
  },
  parentCompany: COMPANY_DETAILS.parentCompany,
} as const;
