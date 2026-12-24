import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, ChevronRight, Mail, Phone, MapPin, Building2, Globe2, Users } from "lucide-react";
import { COMPANY_DETAILS } from "@/lib/config";

export const metadata: Metadata = {
  title: "Privacy Policy | Dellics Education Consult",
  description:
    "Official Privacy Policy of Dellics Education Consult explaining how we collect, use, and protect personal information under Ghana's Data Protection Act, 2012 (Act 843).",
};

export default function PrivacyPolicyPage() {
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
          <span className="text-navy font-semibold">Privacy Policy</span>
        </nav>

        {/* Header Hero */}
        <div className="bg-white rounded-3xl p-8 sm:p-12 shadow-sm border border-slate-200/80 mb-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-orange/10 text-brand-orange text-xs font-bold uppercase tracking-wider mb-4">
            <ShieldCheck className="w-4 h-4" /> Data Protection Commitment
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-bold text-navy tracking-tight mb-4">
            PRIVACY POLICY
          </h1>
          <p className="text-slate-600 text-base sm:text-lg leading-relaxed">
            {COMPANY_DETAILS.businessName} (“we,” “us,” or “our”) respects your privacy and is committed to handling personal information responsibly, lawfully, and transparently.
          </p>
          <p className="text-slate-600 text-sm sm:text-base leading-relaxed mt-3">
            This Privacy Policy explains how we collect, use, store, share, and protect your personal data when you visit our website, register an account, book a consultation, upload documents, or use our educational consultancy services.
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
              Company &amp; Legal Entity Information
            </h2>
            <p>
              This Privacy Policy applies to personal information processed by <strong>{COMPANY_DETAILS.businessName}</strong>, an educational consultancy registered in Ghana.
            </p>
            <p className="mt-2">
              Our services include guidance relating to international university admissions, scholarship applications, student visa assistance, study destination planning, online counselling, and test preparation.
            </p>
            <p className="mt-2">
              We process personal information in compliance with the <strong>Data Protection Act, 2012 (Act 843)</strong> of the Republic of Ghana, and relevant international data protection principles applicable to cross-border student admissions.
            </p>

            <div className="mt-6 rounded-2xl bg-slate-50 border border-slate-200/80 p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-navy">
                <Building2 className="w-4 h-4 text-brand-orange" />
                <span>Entity Identification</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-700">
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <span className="font-bold text-navy block mb-1">Business Name:</span>
                  <span className="text-slate-900">{COMPANY_DETAILS.businessName}</span>
                </div>
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <span className="font-bold text-navy block mb-1">Registration Number:</span>
                  <span className="font-mono text-slate-900">{COMPANY_DETAILS.registrationNumber}</span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">{COMPANY_DETAILS.registrationType}</span>
                </div>
                <div className="p-3 bg-white rounded-xl border border-slate-200 sm:col-span-2">
                  <span className="font-bold text-navy block mb-1">Registered Address:</span>
                  <span className="text-slate-900 block">{COMPANY_DETAILS.address}</span>
                  <span className="text-slate-600 block mt-1">Postal Address: {COMPANY_DETAILS.postalAddress}</span>
                </div>
              </div>
            </div>
          </section>

          {/* Section 2 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">2</span>
              Personal Information We Collect
            </h2>
            <p className="mb-4">
              We only collect personal information that is necessary to provide educational advisory, process university admissions, facilitate visa guidance, and administer your student account. The categories of information we collect include:
            </p>

            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <h3 className="font-bold text-navy text-sm mb-1.5">A. Account Details</h3>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
                  <li>Full name (first name and last name);</li>
                  <li>Email address (used for account access, notifications, and application communications);</li>
                  <li>Telephone and mobile number;</li>
                  <li>Cryptographically hashed password (we never store or have access to plain-text passwords);</li>
                  <li>Age confirmation status (whether you are 18 or older, or under 18).</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <h3 className="font-bold text-navy text-sm mb-1.5">B. Student Placement Profile</h3>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
                  <li>Date of birth, nationality, and country of residence;</li>
                  <li>Physical residential address;</li>
                  <li>Intended study destinations (e.g., United Kingdom, Canada, United States, Australia, Europe);</li>
                  <li>Preferred study level (Undergraduate, Postgraduate, Foundation, High School, or Doctorate);</li>
                  <li>Intended academic course, subject area, and target intake year/term;</li>
                  <li>Current and previous academic background, qualifications, institutions attended, and grades/GPA;</li>
                  <li>Standardised and English proficiency examination status (e.g., IELTS, TOEFL, SAT, GRE, GMAT);</li>
                  <li>Estimated tuition and living budget range and funding source (self-funded, family-funded, or scholarship seeking).</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <h3 className="font-bold text-navy text-sm mb-1.5">C. Parent or Legal Guardian Details (Applicants Under 18)</h3>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
                  <li>Parent or legal guardian full name;</li>
                  <li>Parent or legal guardian email address;</li>
                  <li>Explicit consent confirmation to register and process application assistance on behalf of the minor, as required by the Ghana Data Protection Act, 2012 (Act 843).</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <h3 className="font-bold text-navy text-sm mb-1.5">D. Consultation Bookings</h3>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
                  <li>Name, contact email, and phone number;</li>
                  <li>Selected study destination and requested service area;</li>
                  <li>Consultation mode (in-person at our Tema office, virtual via video call, or telephone call);</li>
                  <li>Appointment date, time preference, and any specific questions or notes provided.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <h3 className="font-bold text-navy text-sm mb-1.5">E. Uploaded Documents</h3>
                <p className="text-xs text-slate-600 mb-1.5">
                  When you upload documents to your student portal for application evaluation or submission, we collect and store:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
                  <li>Official academic transcripts and exam score sheets (e.g., WASSCE, A-Levels, degree transcripts);</li>
                  <li>Graduation certificates and diplomas;</li>
                  <li>International passport biographical data page;</li>
                  <li>Curriculum Vitae (CV) / resume;</li>
                  <li>Personal statement / Statement of Purpose (SOP);</li>
                  <li>Academic and professional recommendation letters;</li>
                  <li>English language test certificates and portfolios (where required by institutions).</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <h3 className="font-bold text-navy text-sm mb-1.5">F. Test Records</h3>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
                  <li>Test preparation course registrations (e.g., IELTS, TOEFL, SAT);</li>
                  <li>Diagnostic scores, practice exam records, and progress assessments.</li>
                </ul>
              </div>
            </div>
          </section>

          {/* Section 3 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">3</span>
              How We Use Your Personal Information
            </h2>
            <p>We process your personal information exclusively for legitimate educational advisory and operational purposes, including:</p>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li><strong>Admissions Processing:</strong> Evaluating your academic background, assessing admission requirements, advising on suitable institutions, and preparing and submitting applications to universities and colleges at your request.</li>
              <li><strong>Student Support &amp; Communication:</strong> Responding to enquiries, scheduling consultations, providing application status updates, and delivering student advisory support.</li>
              <li><strong>Scholarship Guidance:</strong> Identifying scholarship opportunities and reviewing requirements relevant to your chosen courses.</li>
              <li><strong>Visa Assistance:</strong> Providing guidance on student visa documentation, checklist reviews, and appointment procedures.</li>
              <li><strong>Portal Administration &amp; Security:</strong> Authenticating student logins, securing uploaded academic records, preventing unauthorized access, and maintaining audit trails.</li>
              <li><strong>Compliance with Legal Obligations:</strong> Complying with applicable laws, resolving disputes, and adhering to financial reporting requirements.</li>
              <li><strong>Advertising Measurement (Consent-Gated):</strong> Where you explicitly accept marketing cookies in our Cookie Consent Banner, we use the Meta Pixel to measure consultation campaign performance. You may decline or withdraw consent at any time.</li>
            </ul>
          </section>

          {/* Section 4 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">4</span>
              Legal Basis for Processing (Ghana Act 843)
            </h2>
            <p>Under the Ghana Data Protection Act, 2012 (Act 843), we process your personal data on the following lawful grounds:</p>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li><strong>Explicit Consent:</strong> Where you (or your parent/guardian if under 18) have given clear consent for specific purposes, such as submitting university applications or receiving guidance communications. You may withdraw consent at any time.</li>
              <li><strong>Performance of a Contract / Service Request:</strong> Where processing is necessary to deliver the educational advisory, document review, and application assistance you have requested.</li>
              <li><strong>Legal Obligation:</strong> Where processing or record retention is required by Ghanaian law, tax statutes, or court orders.</li>
              <li><strong>Legitimate Interests:</strong> To maintain website security, prevent fraud, and manage our business operations, provided your fundamental rights and freedoms are not compromised.</li>
            </ul>
          </section>

          {/* Section 5 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">5</span>
              Where Your Data Is Stored &amp; How It Is Protected
            </h2>
            <p>
              We implement comprehensive technical and organizational safeguards to protect your personal information against unauthorized access, loss, alteration, or disclosure:
            </p>
            <ul className="list-disc pl-6 space-y-2.5 mt-3">
              <li><strong>HTTPS Transmission:</strong> All communications between your browser, our website, and our API endpoints are encrypted in transit over secure HTTPS connections.</li>
              <li><strong>Private Access-Controlled Document Storage:</strong> Uploaded academic records, passport scans, and transcripts are stored in private, access-controlled cloud storage buckets. They are never published publicly, cannot be viewed by third parties without authorization, and are not indexed by search engines.</li>
              <li><strong>Expiring Signed URLs:</strong> Document previews and downloads for students and authorized advisors are generated on-demand using cryptographically signed links that expire automatically after 1 hour (3,600 seconds), preventing unauthorized reuse or sharing.</li>
              <li><strong>Hashed Passwords:</strong> Passwords are cryptographically salted and hashed using secure algorithms (scrypt/bcrypt). We never store, transmit, or have access to plain-text passwords.</li>
              <li><strong>Role-Based Staff Access (RBAC):</strong> Within {COMPANY_DETAILS.businessName}, access to student applications and documents is strictly restricted to authorized admissions consultants and support personnel who require access to perform their specific advisory tasks.</li>
            </ul>
            <p className="mt-3 text-xs text-slate-500">
              While we maintain rigorous security protocols to protect your personal information, no internet transmission or electronic storage method can guarantee absolute security. We continuously review our security practices to protect student data against emerging threats.
            </p>
          </section>

          {/* Section 6 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">6</span>
              Who We Share Data With
            </h2>
            <p className="font-semibold text-navy">
              We do not sell, rent, lease, or trade personal data to commercial marketing brokers or third parties.
            </p>
            <p className="mt-2">We only disclose relevant student information to the following parties when necessary to carry out requested services:</p>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li><strong>Universities and Educational Institutions:</strong> Where you request application assistance, we share your application forms, transcripts, test results, and statements with the admissions offices of the institutions you have chosen, strictly with your prior knowledge and authorization.</li>
              <li><strong>Visa Authorities and Application Centres:</strong> Where applicable, documents may be reviewed or submitted in connection with student visa applications to official visa application centres, high commissions, or embassies.</li>
              <li><strong>Technical Service Providers:</strong> We use trusted third-party cloud hosting, database storage, and email delivery providers to operate our platform, host our databases, store files securely, and send transactional communications. These providers are bound by contractual confidentiality obligations and process data solely on our instructions.</li>
              <li><strong>Legal &amp; Regulatory Authorities:</strong> When required by Ghanaian law, valid court orders, or statutory authorities.</li>
            </ul>
          </section>

          {/* Section 7 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">7</span>
              International Transfers of Personal Data
            </h2>
            <p>
              Because {COMPANY_DETAILS.businessName} specializes in international study placements, fulfilling your application and admissions requests necessarily involves transferring personal information to accredited universities, admissions bodies, and credential evaluators located outside Ghana.
            </p>
            <p className="mt-2">
              Destination jurisdictions include the <strong>United Kingdom, the United States of America, Canada, Australia, and European nations</strong>, depending on the specific institutions you instruct us to apply to.
            </p>
            <div className="mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs text-slate-700">
              <div className="font-bold text-navy text-sm flex items-center gap-2">
                <Globe2 className="w-4 h-4 text-brand-orange" />
                <span>International Transfer Principles</span>
              </div>
              <ul className="list-disc pl-5 space-y-1.5 leading-relaxed">
                <li>Transfers occur only with your explicit knowledge and instruction to apply to specific international institutions.</li>
                <li>Data sent abroad is limited strictly to the information required by the receiving university or visa authority to assess your eligibility and process your application.</li>
                <li>We transmit application data through secure, access-controlled channels.</li>
              </ul>
            </div>
          </section>

          {/* Section 8 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">8</span>
              Children’s &amp; Minors’ Safeguards (Students Under 18)
            </h2>
            <p>
              Many prospective international students begin their study abroad planning during secondary school and may be under eighteen (18) years of age at the time of initial inquiry or registration.
            </p>
            <p className="mt-2">
              In strict accordance with the Ghana Data Protection Act, 2012 (Act 843):
            </p>
            <div className="mt-4 p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3 text-xs text-slate-700">
              <div className="font-bold text-navy text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-brand-orange" />
                <span>Mandatory Under-18 Safeguards</span>
              </div>
              <ul className="list-disc pl-5 space-y-2 leading-relaxed">
                <li><strong>Mandatory Parental / Guardian Consent:</strong> Any applicant indicating they are under 18 during registration is required to provide their parent or legal guardian's full name, email address, and explicit consent before an account can be created or services can proceed.</li>
                <li><strong>Guardian Rights:</strong> A parent or legal guardian who has consented to their child's registration may at any time request to review, correct, or delete the minor's personal information by emailing <a href={`mailto:${COMPANY_DETAILS.emails.support}`} className="text-brand-orange font-semibold hover:underline">{COMPANY_DETAILS.emails.support}</a>.</li>
                <li><strong>Prohibition on Commercial Exploitation:</strong> We strictly prohibit commercial profiling, advertising tracking, or unauthorized third-party disclosure of minors' personal data.</li>
              </ul>
            </div>
          </section>

          {/* Section 9 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">9</span>
              Data Retention Periods
            </h2>
            <p>
              We retain personal data only for as long as is necessary to fulfill the educational advisory purposes for which it was collected and to meet legal, accounting, and regulatory obligations:
            </p>

            <div className="mt-4 rounded-2xl border border-slate-200 overflow-hidden text-xs">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <th className="py-2.5 px-3 text-left">Category of Personal Data</th>
                    <th className="py-2.5 px-3 text-left">Purpose</th>
                    <th className="py-2.5 px-3 text-left">Retention Period</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-600">
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-navy">General Enquiries &amp; Consultations</td>
                    <td className="py-2.5 px-3">Advisory follow-ups and appointment records</td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">2 years from date of inquiry</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-navy">Student Applications &amp; Uploaded Documents</td>
                    <td className="py-2.5 px-3">Admissions submissions, visa guidance, and credential verification</td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">5 years after application process ends</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-navy">Financial &amp; Transaction Records</td>
                    <td className="py-2.5 px-3">Statutory tax, accounting, and audit compliance in Ghana</td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">6 years from transaction date</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-navy">Parent / Guardian Consent Records</td>
                    <td className="py-2.5 px-3">Proof of authorized parental consent under Act 843</td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">Retained alongside minor application records (5 years)</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Students may request earlier deletion of their profile and uploaded documents by contacting <a href={`mailto:${COMPANY_DETAILS.emails.support}`} className="text-brand-orange hover:underline">{COMPANY_DETAILS.emails.support}</a>, provided retention is not required by applicable law, ongoing disputes, or regulatory obligations.
            </p>
          </section>

          {/* Section 10 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">10</span>
              Your Data Protection Rights
            </h2>
            <p>Under Ghana's Data Protection Act, 2012 (Act 843), you have the following rights regarding your personal information:</p>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li><strong>Right of Access:</strong> You may request a copy of the personal information we hold about you.</li>
              <li><strong>Right to Rectification:</strong> You may request that we correct or update inaccurate, incomplete, or misleading information.</li>
              <li><strong>Right to Erasure / Deletion:</strong> You may request the deletion of your personal data where retention is no longer necessary, subject to statutory retention requirements.</li>
              <li><strong>Right to Withdraw Consent:</strong> Where processing is based on your consent, you may withdraw that consent at any time without affecting the lawfulness of prior processing.</li>
              <li><strong>Right to Object or Restrict Processing:</strong> You may object to the processing of your data for specific purposes or request that we restrict processing in certain circumstances.</li>
            </ul>
            <p className="mt-3 text-sm text-slate-600">
              To exercise any of these rights, please email our team at <a href={`mailto:${COMPANY_DETAILS.emails.support}`} className="text-brand-orange font-semibold hover:underline">{COMPANY_DETAILS.emails.support}</a>. We will respond within thirty (30) days as required by law.
            </p>
          </section>

          {/* Section 11 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">11</span>
              Cookies and Tracking Technologies
            </h2>
            <p>
              Our website uses strictly necessary cookies to keep you signed in to your student portal and ensure secure form submissions. Optional analytics cookies are only loaded if you explicitly accept them through our cookie banner.
            </p>
            <p className="mt-2">
              For complete details regarding the cookies we use and how to manage your preferences, please review our{" "}
              <Link href="/cookies" className="text-brand-orange font-bold hover:underline">
                Cookie Policy
              </Link>.
            </p>
          </section>

          {/* Section 12 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">12</span>
              Third-Party Links
            </h2>
            <p>
              Our website may contain links to external sites, including universities, scholarship bodies, testing organizations, and government immigration departments. These external sites operate under their own independent privacy policies. We encourage you to review the privacy notices of any third-party websites you visit.
            </p>
          </section>

          {/* Section 13 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">13</span>
              Changes to This Privacy Policy
            </h2>
            <p>
              We may update this Privacy Policy periodically to reflect changes in our advisory services, technical infrastructure, or legal obligations. When changes are made, the revised policy will be posted on this page with an updated “Last updated” date.
            </p>
          </section>

          {/* Section 14 */}
          <section className="pt-2">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">14</span>
              Contact Us for Privacy &amp; Data Requests
            </h2>
            <p className="mb-6">
              If you have any questions about this Privacy Policy, wish to exercise your data subject rights under Ghana's Data Protection Act (Act 843), or need assistance regarding your personal information, please contact our team:
            </p>
            
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-6 space-y-4">
              <div className="font-bold text-navy text-base">{COMPANY_DETAILS.businessName}</div>

              <div className="flex items-center gap-3 text-sm text-slate-700">
                <Mail className="w-4 h-4 text-brand-orange shrink-0" />
                <div>
                  <span className="text-xs text-slate-500 block">Student Privacy &amp; Data Requests:</span>
                  <a href={`mailto:${COMPANY_DETAILS.emails.support}`} className="text-brand-orange font-semibold hover:underline">
                    {COMPANY_DETAILS.emails.support}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3 text-sm text-slate-700">
                <Mail className="w-4 h-4 text-brand-orange shrink-0" />
                <div>
                  <span className="text-xs text-slate-500 block">General Inquiries:</span>
                  <a href={`mailto:${COMPANY_DETAILS.emails.info}`} className="text-brand-orange font-semibold hover:underline">
                    {COMPANY_DETAILS.emails.info}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3 text-sm text-slate-700">
                <Mail className="w-4 h-4 text-brand-orange shrink-0" />
                <div>
                  <span className="text-xs text-slate-500 block">Admissions &amp; Applications:</span>
                  <a href={`mailto:${COMPANY_DETAILS.emails.admissions}`} className="text-brand-orange font-semibold hover:underline">
                    {COMPANY_DETAILS.emails.admissions}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3 text-sm text-slate-700">
                <Phone className="w-4 h-4 text-brand-orange shrink-0" />
                <div>
                  <span className="text-xs text-slate-500 block">Telephone:</span>
                  <a href={`tel:${COMPANY_DETAILS.phoneRaw}`} className="text-slate-800 font-semibold hover:text-brand-orange">
                    {COMPANY_DETAILS.phone}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3 text-sm text-slate-700">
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
