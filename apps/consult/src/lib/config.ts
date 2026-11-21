/**
 * Centralized Configuration for Dellics Education Consult
 * All official contact emails, URLs, and institutional information are managed here.
 */

export const CONSULT_EMAILS = {
  info: "info@dellicseducation.com",
  admissions: "admissions@dellicseducation.com",
  support: "support@dellicseducation.com",
  partnerships: "partnerships@dellicseducation.com",
} as const;

export const CONSULT_CONFIG = {
  name: "Dellics Education Consult",
  legalName: "Dellics Education Consult",
  domain: process.env.NEXT_PUBLIC_CONSULT_DOMAIN || "dellicseducation.com",
  url: process.env.NEXT_PUBLIC_CONSULT_URL || "https://www.dellicseducation.com",
  emails: CONSULT_EMAILS,
  phone: "+233552054174",
  phoneDisplay: "+233 55 205 4174",
  whatsappUrl: "https://wa.me/233552054174",
  address: {
    line1: "Tema Community 25, Devtraco Estate",
    city: "Tema",
    region: "Greater Accra",
    country: "Ghana",
    full: "Tema Community 25, Devtraco Estate, Greater Accra, Ghana",
  },
  parentCompany: {
    name: "Dellics Travels",
    url: process.env.NEXT_PUBLIC_TRAVELS_URL || "https://dellicstravels.com",
  },
} as const;
