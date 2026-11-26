/**
 * Centralized Company Details and Configuration for Dellics Education Consult
 * Used across Privacy Policy, Terms of Service, Cookie Policy, Footer, and Contact pages.
 */

export const CONSULT_EMAILS = {
  info: "info@dellicseducation.com",
  admissions: "admissions@dellicseducation.com",
  support: "support@dellicseducation.com",
  partnerships: "partnerships@dellicseducation.com",
} as const;

export const COMPANY_DETAILS = {
  businessName: "Dellics Education Consult",
  legalName: "Dellics Education Consult",
  registrationNumber: "BN063030826",
  registrationType: "Registered Business Name (Ghana)",
  jurisdiction: "Republic of Ghana",
  address: "Tema Community 25, Devtraco Estate, Greater Accra, Ghana",
  addressParts: {
    street: "Tema Community 25, Devtraco Estate",
    city: "Tema",
    region: "Greater Accra",
    country: "Ghana",
  },
  phone: "+233 55 205 4174",
  phoneRaw: "+233552054174",
  whatsappUrl: "https://wa.me/233552054174",
  domain: process.env.NEXT_PUBLIC_CONSULT_DOMAIN || "dellicseducation.com",
  url: process.env.NEXT_PUBLIC_CONSULT_URL || "https://www.dellicseducation.com",
  emails: CONSULT_EMAILS,
  showUsPartnerOffice: false, // Hidden until verified by owner
  usPartnerOffice: {
    address: "30 N Gould ST, STER, SHERIDAN, WY 82801",
    country: "United States",
  },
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
  whatsappUrl: COMPANY_DETAILS.whatsappUrl,
  address: {
    line1: COMPANY_DETAILS.addressParts.street,
    city: COMPANY_DETAILS.addressParts.city,
    region: COMPANY_DETAILS.addressParts.region,
    country: COMPANY_DETAILS.addressParts.country,
    full: COMPANY_DETAILS.address,
  },
  parentCompany: COMPANY_DETAILS.parentCompany,
} as const;
