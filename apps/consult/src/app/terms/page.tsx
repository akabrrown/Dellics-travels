import type { Metadata } from "next";
import Link from "next/link";
import { Scale, ChevronRight, Mail, Phone, MapPin, Building2, AlertTriangle, ShieldCheck } from "lucide-react";
import { COMPANY_DETAILS } from "@/lib/config";

export const metadata: Metadata = {
  title: "Terms of Service | Dellics Education Consult",
  description:
    "Official Terms of Service governing the educational consultancy services and website of Dellics Education Consult.",
};

export default function TermsOfServicePage() {
  const lastUpdated = "November 25, 2026";

  return (
    <main className="min-h-screen bg-slate-50 font-sans py-16 sm:py-24">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500 mb-8">
          <Link href="/" className="hover:text-brand-orange transition-colors">Home</Link>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-400">Legal</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-navy font-semibold">Terms of Service</span>
        </nav>

        {/* Header Hero */}
        <div className="bg-white rounded-3xl p-8 sm:p-12 shadow-sm border border-slate-200/80 mb-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-orange/10 text-brand-orange text-xs font-bold uppercase tracking-wider mb-4">
            <Scale className="w-4 h-4" /> Legal Agreement
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-bold text-navy tracking-tight mb-4">
            TERMS OF SERVICE
          </h1>
          <p className="text-slate-600 text-base sm:text-lg leading-relaxed">
            Welcome to {COMPANY_DETAILS.businessName}. These Terms of Service (“Terms”) govern your access to and use of the website, student portal, and educational consultancy services provided by <strong>{COMPANY_DETAILS.businessName}</strong> (“we,” “us,” or “our”).
          </p>
          <p className="text-slate-600 text-sm sm:text-base leading-relaxed mt-3">
            By creating an account, booking a consultation, submitting an enquiry, or engaging our services, you agree to be bound by these Terms. If you do not agree to these Terms, please do not use our services.
          </p>
          <div className="mt-6 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <span>Last updated: <strong className="text-slate-700">{lastUpdated}</strong></span>
            <span>Governing Law: <strong className="text-slate-700">{COMPANY_DETAILS.jurisdiction}</strong></span>
          </div>
        </div>

        {/* Content Document */}
        <article className="bg-white rounded-3xl p-8 sm:p-12 shadow-sm border border-slate-200/80 prose prose-slate max-w-none space-y-10 text-slate-700 leading-relaxed">
          
          {/* Section 1 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">1</span>
              Company Details
            </h2>
            <p>
              These Terms constitute a legally binding agreement between you (“Student,” “Client,” or “User”) and <strong>{COMPANY_DETAILS.businessName}</strong>, a business registered in Ghana under registration number <strong>{COMPANY_DETAILS.registrationNumber}</strong>, with offices located at {COMPANY_DETAILS.address}.
            </p>
            
            <div className="mt-4 rounded-2xl bg-slate-50 border border-slate-200/80 p-5 space-y-2 text-xs text-slate-700">
              <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-navy mb-1">
                <Building2 className="w-4 h-4 text-brand-orange" />
                <span>Entity Credentials</span>
              </div>
              <p><strong>Business Name:</strong> {COMPANY_DETAILS.businessName}</p>
              <p><strong>Registration Number:</strong> {COMPANY_DETAILS.registrationNumber} ({COMPANY_DETAILS.registrationType})</p>
              <p><strong>Office Location:</strong> {COMPANY_DETAILS.address}</p>
              <p><strong>Postal Address:</strong> {COMPANY_DETAILS.postalAddress}</p>
              <p><strong>Contact Telephone:</strong> {COMPANY_DETAILS.phone}</p>
              <p><strong>Official Email:</strong> {COMPANY_DETAILS.emails.info}</p>
            </div>
          </section>

          {/* Section 2 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">2</span>
              Scope of Advisory Services
            </h2>
            <p>
              {COMPANY_DETAILS.businessName} provides independent educational consultancy and placement support services to assist prospective students in pursuing higher education abroad, including:
            </p>
            <ul className="list-disc pl-6 space-y-2 mt-3">
              <li><strong>University Admissions Guidance:</strong> Advising on academic programs, institutional entry criteria, portfolio requirements, and application preparation for universities across the United Kingdom, United States, Canada, Australia, Europe, and other destinations.</li>
              <li><strong>Student Visa Assistance:</strong> Offering procedural guidance, checklist reviews, and documentation advice to assist students in preparing their student visa applications.</li>
              <li><strong>Scholarship Guidance:</strong> Providing information on institutional and external scholarship opportunities, eligibility criteria, and application timelines.</li>
              <li><strong>Online &amp; In-Person Counselling:</strong> Providing one-on-one personalized advisory sessions to assess student goals and evaluate academic pathways.</li>
              <li><strong>Test Preparation Support:</strong> Advising on standardized entrance examinations and language proficiency requirements (such as IELTS, TOEFL, SAT, GRE, GMAT).</li>
            </ul>
          </section>

          {/* Section 3 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">3</span>
              No Guarantees Regarding Admissions, Visas, or Scholarships
            </h2>
            <div className="p-5 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-3">
              <div className="flex items-center gap-2 font-bold text-amber-900 text-sm">
                <AlertTriangle className="w-5 h-5 text-brand-orange shrink-0" />
                <span>Important Disclaimer of Guarantees</span>
              </div>
              <p className="text-xs sm:text-sm text-amber-950 leading-relaxed font-medium">
                {COMPANY_DETAILS.businessName} is an independent educational consultancy firm. We do not represent any single university exclusively, nor do we act as an immigration authority, visa-issuing body, or scholarship foundation.
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-xs text-amber-900 leading-relaxed">
                <li><strong>University Admissions:</strong> Admission decisions rest solely and exclusively with the respective university or educational institution. Meeting minimum grade requirements or submitting an application through our guidance does not guarantee admission.</li>
                <li><strong>Visas and Immigration:</strong> Student visa decisions rest solely and exclusively with the respective embassy, high commission, consulate, or national immigration authority. {COMPANY_DETAILS.businessName} has no power to influence or expedite visa determinations, and does not guarantee that a visa will be granted.</li>
                <li><strong>Scholarships and Financial Aid:</strong> Scholarship decisions rest solely and exclusively with the awarding institutions, foundations, or governments. We provide application guidance but cannot guarantee financial award decisions.</li>
              </ul>
            </div>
          </section>

          {/* Section 4 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">4</span>
              Student Responsibilities &amp; Genuine Document Obligations
            </h2>
            <p>
              To enable us to provide effective advisory and ensure the integrity of the admissions process, students agree to:
            </p>
            <ul className="list-disc pl-6 space-y-2 mt-3">
              <li>Provide accurate, complete, and up-to-date biographical, academic, and financial information at all times;</li>
              <li>Review all application forms and submissions prepared on their behalf before submission;</li>
              <li>Meet all institutional and visa application deadlines;</li>
              <li>Keep their student portal login credentials secure and confidential.</li>
            </ul>

            <div className="mt-4 p-5 rounded-2xl bg-red-50/80 border border-red-200 space-y-2 text-xs text-red-950">
              <div className="font-bold text-red-900 text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>Zero Tolerance for False or Altered Documents</span>
              </div>
              <p className="leading-relaxed font-medium">
                All academic transcripts, examination certificates, financial statements, international passport copies, and reference letters provided to {COMPANY_DETAILS.businessName} must be authentic, valid, and genuine.
              </p>
              <p className="leading-relaxed">
                If an applicant provides forged, falsified, manipulated, or counterfeit documents or misleading information:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-red-900">
                <li>All advisory and placement services will be terminated immediately with zero recourse;</li>
                <li>Any active university submissions may be cancelled;</li>
                <li>We reserve the right to report fraudulent documents to relevant educational institutions, examination bodies, and law enforcement authorities.</li>
              </ul>
            </div>
          </section>

          {/* Section 5 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">5</span>
              Service Fees and Payment Terms
            </h2>
            <p>
              While initial enquiries and certain consultation services may be offered free of charge, specialized comprehensive placement services, visa file preparation, and customized advisory may attract professional service fees.
            </p>
            <div className="mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-800 leading-relaxed font-semibold">
              Fees and refund terms are confirmed in writing before any paid service begins.
            </div>
            <p className="mt-3 text-xs text-slate-600 leading-relaxed">
              Third-party costs, including university application fees, visa application fees, credential evaluation charges, and language test fees, are payable directly to the respective third-party bodies and are non-refundable by {COMPANY_DETAILS.businessName}.
            </p>
          </section>

          {/* Section 6 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">6</span>
              Ecosystem Account &amp; Portal Security
            </h2>
            <p>
              Your Dellics account is an Ecosystem Account providing unified access across {COMPANY_DETAILS.businessName} and Dellics Travels. You are responsible for safeguarding your password and maintaining the confidentiality of your login credentials.
            </p>
            <p className="mt-2 text-sm text-slate-600">
              You must immediately notify us at <a href={`mailto:${COMPANY_DETAILS.emails.support}`} className="text-brand-orange hover:underline">{COMPANY_DETAILS.emails.support}</a> if you suspect any unauthorized access to or compromise of your student account.
            </p>
          </section>

          {/* Section 7 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">7</span>
              Applicants Under 18 Years of Age
            </h2>
            <p>
              In compliance with the Ghana Data Protection Act, 2012 (Act 843), students under the age of 18 must register with the verified knowledge and explicit consent of a parent or legal guardian.
            </p>
            <p className="mt-2 text-sm text-slate-600">
              Parents or guardians retain joint oversight over application processing, and consent may be reviewed or modified at any time by contacting <a href={`mailto:${COMPANY_DETAILS.emails.support}`} className="text-brand-orange hover:underline">{COMPANY_DETAILS.emails.support}</a>.
            </p>
          </section>

          {/* Section 8 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">8</span>
              Intellectual Property Rights
            </h2>
            <p>
              All materials, text, graphics, logos, layouts, software code, and educational guidance published on our website are the exclusive intellectual property of {COMPANY_DETAILS.businessName} or its licensors and are protected under copyright, trademark, and other applicable laws.
            </p>
            <p className="mt-2 text-sm text-slate-600">
              You may access and download materials solely for personal, non-commercial use in connection with your higher education applications.
            </p>
          </section>

          {/* Section 9 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">9</span>
              Limitation of Liability
            </h2>
            <p>
              To the fullest extent permitted under applicable law, {COMPANY_DETAILS.businessName}, its officers, advisors, and affiliates shall not be liable for:
            </p>
            <ul className="list-disc pl-6 space-y-1.5 mt-2 text-sm text-slate-600">
              <li>Any refusal, rejection, or deferral of admission by an educational institution;</li>
              <li>Any refusal, delay, or denial of a student visa or entry clearance by an immigration authority;</li>
              <li>Changes in university tuition fees, admission policies, program offerings, or immigration regulations;</li>
              <li>Losses resulting from student delays, inaccurate student-provided information, or missed deadlines;</li>
              <li>Indirect, consequential, special, or punitive damages.</li>
            </ul>
          </section>

          {/* Section 10 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">10</span>
              Governing Law &amp; Dispute Resolution
            </h2>
            <p>
              These Terms, their interpretation, and any disputes arising out of or related to our website or consultancy services shall be governed exclusively by the laws of the <strong>Republic of Ghana</strong>.
            </p>
            <p className="mt-2 text-sm text-slate-600">
              The courts of Ghana shall have exclusive jurisdiction over any legal proceedings arising under these Terms. Parties agree to attempt informal, good-faith mediation prior to commencing formal litigation.
            </p>
          </section>

          {/* Section 11 */}
          <section className="pt-2">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">11</span>
              Contact Information
            </h2>
            <p className="mb-6">
              If you have questions regarding these Terms of Service or wish to discuss an advisory agreement, please reach out to our team:
            </p>
            
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-6 space-y-4 text-sm text-slate-700">
              <div className="font-bold text-navy text-base">{COMPANY_DETAILS.businessName}</div>

              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-brand-orange shrink-0" />
                <div>
                  <span className="text-xs text-slate-500 block">General Legal &amp; Service Inquiries:</span>
                  <a href={`mailto:${COMPANY_DETAILS.emails.info}`} className="text-brand-orange font-semibold hover:underline">
                    {COMPANY_DETAILS.emails.info}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-brand-orange shrink-0" />
                <div>
                  <span className="text-xs text-slate-500 block">Student Support &amp; Dispute Resolution:</span>
                  <a href={`mailto:${COMPANY_DETAILS.emails.support}`} className="text-brand-orange font-semibold hover:underline">
                    {COMPANY_DETAILS.emails.support}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-brand-orange shrink-0" />
                <div>
                  <span className="text-xs text-slate-500 block">Admissions Desk Telephone:</span>
                  <a href={`tel:${COMPANY_DETAILS.phoneRaw}`} className="text-slate-800 font-semibold hover:text-brand-orange">
                    {COMPANY_DETAILS.phone}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-brand-orange shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs text-slate-500 block">Office Address:</span>
                  <span className="block">{COMPANY_DETAILS.address}</span>
                  <span className="block text-xs text-slate-500 mt-0.5">Postal Address: {COMPANY_DETAILS.postalAddress}</span>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-500 pt-6">
              &copy; {new Date().getFullYear()} {COMPANY_DETAILS.businessName}. All Rights Reserved.
            </p>
          </section>

        </article>
      </div>
    </main>
  );
}
