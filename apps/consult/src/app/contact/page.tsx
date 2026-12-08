import type { Metadata } from "next";
import Link from "next/link";
import {
  Phone,
  Mail,
  MapPin,
  ArrowRight,
  MessageSquare,
  ChevronRight,
  Clock,
  Sparkles,
  Navigation,
  Compass,
  ExternalLink,
} from "lucide-react";
import { FaqSection } from "../../components/home";
import { CONSULT_EMAILS, COMPANY_DETAILS } from "@/lib/config";

export const metadata: Metadata = {
  title: "Contact Us | Dellics Education Consult",
  description: `Get in touch with Dellics Education Consult at ${COMPANY_DETAILS.address} for admissions, scholarships, visa assistance, and study abroad consultation.`,
};

export default function ContactPage() {
  return (
    <main className="min-h-screen bg-slate-50 font-sans pt-20 pb-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">

        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500 mb-8">
          <Link href="/" className="hover:text-brand-orange transition-colors">Home</Link>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-navy font-semibold">Contact Us</span>
        </nav>

        {/* Hero Section */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <span className="inline-flex items-center gap-2 py-1.5 px-4 rounded-full bg-brand-orange/10 text-brand-orange text-xs font-bold uppercase tracking-wider mb-4 border border-brand-orange/20">
            <Sparkles className="w-3.5 h-3.5" /> Direct Support &amp; Advisory
          </span>
          <h1 className="text-3xl sm:text-5xl font-display font-bold text-navy tracking-tight mb-5">
            Get in Touch with Our Education Team
          </h1>
          <p className="text-slate-600 text-base sm:text-lg leading-relaxed">
            Have questions about university admissions, scholarships, study destinations, or visa assistance? Contact our team for guidance and support throughout your study-abroad journey.
          </p>
        </div>

        {/* Contact Grid: Core Advisory & Office Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">

          {/* Card 1: Online Inquiry Desk */}
          <div className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between group">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-brand-orange/10 text-brand-orange flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
                <MessageSquare className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-display font-bold text-navy mb-2">
                Online Inquiry Desk
              </h2>
              <p className="text-sm text-slate-600 mb-6">
                University Admissions, Scholarships &amp; Student Visa Advisory
              </p>
            </div>
            <div>
              <Link
                href="/consultation"
                className="inline-flex items-center gap-2 text-sm font-bold text-brand-orange hover:text-brand-orange-light transition-colors group-hover:translate-x-1 duration-200"
              >
                <span>Book Free Consultation</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Card 2: Direct Enquiries */}
          <div className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between group">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
                <Phone className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-display font-bold text-navy mb-2">
                Direct Enquiries
              </h2>
              <div className="space-y-3 mb-6">
                <div>
                  <a href={`tel:${COMPANY_DETAILS.phoneRaw}`} className="text-base font-bold font-mono text-slate-900 hover:text-brand-orange block">
                    {COMPANY_DETAILS.phone}
                  </a>
                  <span className="text-xs text-slate-500 font-medium">Admissions &amp; Advisory Desk</span>
                </div>
                <div>
                  <a href={`tel:${COMPANY_DETAILS.visaCompliancePhoneRaw}`} className="text-base font-bold font-mono text-slate-900 hover:text-brand-orange block">
                    {COMPANY_DETAILS.visaCompliancePhone}
                  </a>
                  <span className="text-xs text-slate-500 font-medium">Visa Compliance Desk</span>
                </div>
              </div>
            </div>
            <div>
              <a
                href={`tel:${COMPANY_DETAILS.phoneRaw}`}
                className="inline-flex items-center gap-2 text-sm font-bold text-blue-600 hover:text-blue-700 transition-colors group-hover:translate-x-1 duration-200"
              >
                <span>Call Admissions Desk</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Card 3: Official Email */}
          <div className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between group">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
                <Mail className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-display font-bold text-navy mb-2">
                Official Email
              </h2>
              <div className="space-y-3 mb-6">
                <div>
                  <a href={`mailto:${CONSULT_EMAILS.admissions}`} className="text-sm font-semibold text-slate-900 hover:text-brand-orange block">
                    {CONSULT_EMAILS.admissions}
                  </a>
                  <span className="text-xs text-slate-500">Admissions &amp; Applications</span>
                </div>
                <div>
                  <a href={`mailto:${CONSULT_EMAILS.info}`} className="text-sm font-semibold text-slate-900 hover:text-brand-orange block">
                    {CONSULT_EMAILS.info}
                  </a>
                  <span className="text-xs text-slate-500">General Enquiries</span>
                </div>
                <div>
                  <a href={`mailto:${CONSULT_EMAILS.support}`} className="text-sm font-semibold text-slate-900 hover:text-brand-orange block">
                    {CONSULT_EMAILS.support}
                  </a>
                  <span className="text-xs text-slate-500">Student Support &amp; Portal</span>
                </div>
                <div>
                  <a href={`mailto:${CONSULT_EMAILS.partnerships}`} className="text-sm font-semibold text-slate-900 hover:text-brand-orange block">
                    {CONSULT_EMAILS.partnerships}
                  </a>
                  <span className="text-xs text-slate-500">University &amp; Institution Partnerships</span>
                </div>
              </div>
            </div>
            <div>
              <a
                href={`mailto:${CONSULT_EMAILS.info}`}
                className="inline-flex items-center gap-2 text-sm font-bold text-emerald-600 hover:text-emerald-700 transition-colors group-hover:translate-x-1 duration-200"
              >
                <span>Email Our Team</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Card 4: Physical Campus / Office */}
          <div className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between group">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
                <MapPin className="w-6 h-6" />
              </div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono">
                  HQ
                </span>
                <h2 className="text-xl font-display font-bold text-navy">
                  Physical Campus / Office
                </h2>
              </div>
              <p className="text-sm sm:text-base text-slate-700 font-medium mb-2 leading-relaxed">
                {COMPANY_DETAILS.address}
              </p>
              <p className="text-xs text-slate-500 font-medium mb-6">
                Postal Address: {COMPANY_DETAILS.postalAddress}
              </p>
            </div>
            <div>
              <a
                href="#live-map"
                className="inline-flex items-center gap-2 text-sm font-bold text-brand-orange hover:text-brand-orange-light transition-colors group-hover:translate-x-1 duration-200"
              >
                <span>View Interactive Location Map</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Card 5: Consulting Hours */}
          <div className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between group md:col-span-2 lg:col-span-2">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
                <Clock className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-display font-bold text-navy mb-2">
                Consulting Hours
              </h2>
              <div className="space-y-3 mb-6 text-sm text-slate-700">
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-500">Monday - Friday:</span>
                  <span className="font-semibold text-slate-900">8:30 AM - 5:30 PM GMT</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-500">Saturday:</span>
                  <span className="font-semibold text-slate-900">10:00 AM - 2:00 PM (Appt)</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-slate-500">Sunday:</span>
                  <span className="font-semibold text-slate-400">Closed</span>
                </div>
              </div>
            </div>
            <div>
              <Link
                href="/consultation"
                className="inline-flex items-center gap-2 text-sm font-bold text-indigo-600 hover:text-indigo-700 transition-colors group-hover:translate-x-1 duration-200"
              >
                <span>Schedule an Appointment</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

        </div>

        {/* Interactive Location Map Section */}
        <section id="live-map" className="mb-16 scroll-mt-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-block text-xs font-bold uppercase tracking-widest text-brand-orange">
                Interactive Location Map
              </span>
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-navy">
                Visit Our Tema Headquarters
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Located at {COMPANY_DETAILS.address}. Stop by for in-person university admissions guidance, document verification, and student visa consultations.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href={COMPANY_DETAILS.maps.directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-brand-orange hover:bg-brand-orange-light text-white font-bold text-xs px-5 py-2.5 shadow-md transition-colors"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Get Driving Directions</span>
              </a>
              <a
                href={COMPANY_DETAILS.maps.appleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-white hover:bg-slate-50 border border-slate-300 text-navy text-xs font-semibold px-5 py-2.5 shadow-xs transition-colors"
              >
                <Compass className="w-3.5 h-3.5 text-navy" />
                <span>Apple Maps</span>
                <ExternalLink className="w-3 h-3 text-slate-400" />
              </a>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-3xl bg-white border border-slate-200/90 shadow-xl">
            <div className="bg-navy text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="flex w-8 h-8 items-center justify-center rounded-lg bg-brand-orange text-white shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-white">Dellics Education Consult</p>
                  <p className="text-white/75">{COMPANY_DETAILS.address}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 text-white/65 font-mono text-[11px]">
                <span>Coordinates: {COMPANY_DETAILS.coordinates.lat}, {COMPANY_DETAILS.coordinates.lng}</span>
              </div>
            </div>

            <div className="relative h-[400px] sm:h-[460px] w-full bg-slate-100">
              <iframe
                title="Dellics Education Consult Live Map"
                src={COMPANY_DETAILS.maps.embedUrl}
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="w-full h-full"
              />
            </div>
          </div>
        </section>

        {/* Quick Consultation Banner */}
        <div className="bg-navy rounded-3xl p-8 sm:p-12 text-white relative overflow-hidden shadow-xl mb-16">
          <div className="max-w-2xl relative z-10 space-y-4">
            <span className="inline-block py-1 px-3 rounded-full bg-brand-orange/20 text-brand-orange text-xs font-bold uppercase tracking-wider">
              1-on-1 Personalized Session
            </span>
            <h2 className="text-2xl sm:text-4xl font-display font-bold text-white">
              Ready to Plan Your Study Abroad Journey?
            </h2>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              Book a tailored consultation with our international education advisors to evaluate university choices, scholarship eligibility, and visa steps.
            </p>
            <div className="pt-4 flex flex-wrap items-center gap-4">
              <Link
                href="/consultation"
                className="px-6 py-3.5 rounded-xl bg-brand-orange hover:bg-brand-orange-light text-white font-bold text-sm shadow-lg shadow-brand-orange/30 transition-all flex items-center gap-2"
              >
                <span>Book Free Consultation</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href={`${COMPANY_DETAILS.whatsappUrl}?text=Hello%20Dellics%20Education%20Consult,%20I%20would%20like%20to%20inquire%20about%20university%20admissions`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm backdrop-blur-md border border-white/20 transition-all flex items-center gap-2"
              >
                <MessageSquare className="w-4 h-4 text-emerald-400" />
                <span>Chat on WhatsApp</span>
              </a>
            </div>
          </div>
        </div>

        {/* FAQs */}
        <FaqSection />

      </div>
    </main>
  );
}
