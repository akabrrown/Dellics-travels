import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, ChevronRight, Mail, Phone, MapPin, Building2, UserCheck, Clock, Globe2, AlertTriangle, Users } from "lucide-react";
import { CONSULT_EMAILS, CONSULT_CONFIG } from "@/lib/config";

export const metadata: Metadata = {
  title: "Privacy Policy | Dellics Education Consult",
  description:
    "Official Privacy Policy of Dellics Education Consult explaining how we collect, use, and protect personal information under Ghana Data Protection Act and international standards.",
};

export default function PrivacyPolicyPage() {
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
            Dellics Education Consult (“we,” “us,” or “our”) respects your privacy and is committed to handling personal information responsibly.
          </p>
          <p className="text-slate-600 text-sm sm:text-base leading-relaxed mt-3">
            This Privacy Policy explains how we collect, use, disclose, store, and protect personal information when you visit our website, contact our team, request a consultation, or use our education consultancy services.
          </p>
        </div>

        {/* Content Document */}
        <article className="bg-white rounded-3xl p-8 sm:p-12 shadow-sm border border-slate-200/80 prose prose-slate max-w-none space-y-10 text-slate-700 leading-relaxed">
          
          {/* Section 1 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">1</span>
              Introduction &amp; Legal Entity Information
            </h2>
            <p>
              Dellics Education Consult (“we,” “us,” or “our”) respects your privacy and is committed to handling personal information responsibly.
            </p>
            <p className="mt-2">
              This Privacy Policy explains how we collect, use, disclose, store, and protect personal information when you visit our website, contact our team, request a consultation, or use our education consultancy services.
            </p>
            <p className="mt-2">
              Our services include guidance relating to university admissions, scholarships, visa assistance, study destinations, online counselling, test preparation, and related educational opportunities.
            </p>
            <p className="mt-2">
              We handle personal information in accordance with applicable data protection laws, including the Data Protection Act, 2012 (Act 843) of the Republic of Ghana, and international standards governing the cross-border processing of student data. Where consent is the legal basis for processing, we seek explicit consent prior to processing.
            </p>

            {/* Regulatory & Company Registration Details */}
            <div className="mt-6 rounded-2xl bg-amber-50/60 border border-amber-200/70 p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900">
                <Building2 className="w-4 h-4 text-amber-700" />
                <span>Statutory &amp; Regulatory Registration Details</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-700">
                <div className="p-3 bg-white/80 rounded-xl border border-amber-200/50">
                  <span className="font-bold text-navy block mb-1">Registered Company Name:</span>
                  <span className="font-mono text-slate-800">[To be provided]</span>
                </div>
                <div className="p-3 bg-white/80 rounded-xl border border-amber-200/50">
                  <span className="font-bold text-navy block mb-1">Company Registration Number (RGD):</span>
                  <span className="font-mono text-slate-800">[To be provided]</span>
                </div>
                <div className="p-3 bg-white/80 rounded-xl border border-amber-200/50 sm:col-span-2">
                  <span className="font-bold text-navy block mb-1">Ghana Data Protection Commission (DPC) Registration:</span>
                  <span className="font-mono text-slate-800">[To be provided]</span>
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
              The information we collect depends on how you interact with us and which services you request.
            </p>

            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <h3 className="font-bold text-navy text-sm mb-1.5">A. Contact Information</h3>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
                  <li>Full name;</li>
                  <li>Email address;</li>
                  <li>Telephone number;</li>
                  <li>Country of residence;</li>
                  <li>Preferred contact method;</li>
                  <li>Other contact details you voluntarily provide.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <h3 className="font-bold text-navy text-sm mb-1.5">B. Educational Information</h3>
                <p className="text-xs text-slate-600 mb-1.5">When you request education guidance or assistance, we may collect relevant information such as:</p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
                  <li>Current or previous educational qualifications;</li>
                  <li>Academic history and results;</li>
                  <li>Intended study destination;</li>
                  <li>Preferred university or programme;</li>
                  <li>Intended intake or commencement date;</li>
                  <li>English language proficiency or examination results;</li>
                  <li>Educational goals and areas of interest.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <h3 className="font-bold text-navy text-sm mb-1.5">C. Application and Supporting Documents</h3>
                <p className="text-xs text-slate-600 mb-1.5">Where required for a requested service, you may provide documents or information such as:</p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
                  <li>Academic transcripts and certificates;</li>
                  <li>Curriculum vitae or résumé;</li>
                  <li>Personal statements or application essays;</li>
                  <li>Letters of recommendation;</li>
                  <li>Passport or other identity information;</li>
                  <li>English language test results;</li>
                  <li>Other supporting documents required by a university or relevant authority.</li>
                </ul>
                <p className="text-xs text-slate-500 mt-2 italic">
                  Please provide only the information and documents reasonably necessary for the service you request. Avoid sending sensitive documents through unsecured channels unless an appropriate process has been provided.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <h3 className="font-bold text-navy text-sm mb-1.5">D. Enquiries and Communications</h3>
                <p className="text-xs text-slate-600">
                  We may retain information contained in communications you send to us, including emails, contact forms, consultation requests, and other enquiries. This information helps us respond to your questions, understand your requirements, and maintain relevant service records.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                <h3 className="font-bold text-navy text-sm mb-1.5">E. Technical and Website Information</h3>
                <p className="text-xs text-slate-600 mb-1.5">When you visit our website, certain technical information may be collected automatically, depending on the technologies implemented:</p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
                  <li>IP address;</li>
                  <li>Browser type and version;</li>
                  <li>Device and operating system information;</li>
                  <li>Pages visited and interactions with the website;</li>
                  <li>Referral sources;</li>
                  <li>Date and time of visits;</li>
                  <li>Technical error and performance information.</li>
                </ul>
                <p className="text-xs text-slate-500 mt-2">
                  We may use cookies and similar technologies for these purposes. Further information is available in our{" "}
                  <Link href="/cookies" className="text-brand-orange font-bold hover:underline">
                    Cookie Policy
                  </Link>.
                </p>
              </div>
            </div>
          </section>

          {/* Section 3 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">3</span>
              How We Collect Personal Information
            </h2>
            <p>We may collect personal information:</p>
            <ul className="list-disc pl-6 space-y-1.5 mt-2">
              <li>Directly from you when you submit an enquiry or contact us;</li>
              <li>When you request or participate in a consultation;</li>
              <li>When you voluntarily provide educational information or supporting documents;</li>
              <li>Through our website forms and digital services;</li>
              <li>From a parent, guardian, or authorised representative acting on your behalf, where appropriate;</li>
              <li>From universities, scholarship providers, or other organisations where you have authorised the disclosure or another lawful basis applies;</li>
              <li>Through website analytics and similar technologies, where implemented and permitted.</li>
            </ul>
            <p className="mt-3 text-sm text-slate-600">
              We do not intentionally collect more personal information than is reasonably necessary for the relevant purpose.
            </p>
          </section>

          {/* Section 4 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">4</span>
              How We Use Your Personal Information
            </h2>
            <p className="mb-3">We may use personal information for the following purposes:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li><strong>Providing Education Consultancy Services:</strong> To understand your educational goals, discuss study options, assist with applications, and provide relevant guidance.</li>
              <li><strong>Responding to Enquiries:</strong> To answer questions, arrange consultations, provide requested information, and communicate with you about our services.</li>
              <li><strong>Supporting University Applications:</strong> Where requested and authorised, to help organise application information, prepare submissions, communicate with relevant institutions, and track application-related activities.</li>
              <li><strong>Scholarship Guidance:</strong> To identify potentially relevant funding opportunities and help you understand eligibility criteria and application requirements.</li>
              <li><strong>Visa Assistance:</strong> To provide guidance on relevant procedures and documentation and, where authorised and appropriate, help organise information needed for a visa application.</li>
              <li><strong>Service Administration:</strong> To maintain records, manage appointments, provide customer support, and administer our business operations.</li>
              <li><strong>Payments and Financial Records:</strong> Where applicable, to process or verify payments, maintain transaction records, and meet accounting or legal obligations.</li>
              <li><strong>Website Improvement and Security:</strong> To understand website performance, identify technical problems, prevent misuse, and protect our website and services.</li>
              <li><strong>Marketing and Updates:</strong> Where permitted by law, we may send information about our services, educational opportunities, events, or updates that may interest you. You can opt out at any time.</li>
              <li><strong>Legal and Regulatory Compliance:</strong> To comply with applicable laws, respond to lawful requests, protect our rights, and address suspected fraud or misuse.</li>
            </ul>
          </section>

          {/* Section 5 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">5</span>
              Legal Basis for Processing
            </h2>
            <p>We process personal information only where an appropriate legal basis applies. Depending on the circumstances, this may include:</p>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li><strong>Consent:</strong> Where you have freely given consent for a specified purpose and consent is the appropriate legal basis.</li>
              <li><strong>Requested services or contractual arrangements:</strong> Where processing is necessary to provide a service you have requested or take steps at your request.</li>
              <li><strong>Legal obligations:</strong> Where we need to comply with applicable laws or lawful requirements.</li>
              <li><strong>Legitimate interests:</strong> Where permitted by law, for purposes such as service administration, website security, and operational improvement, provided the relevant interests do not override your rights.</li>
              <li><strong>Other lawful grounds:</strong> Where recognised by applicable data protection law.</li>
            </ul>
            <p className="mt-3 text-sm text-slate-600">
              Where we rely on consent, you may withdraw it subject to applicable law. Withdrawal does not affect the lawfulness of processing carried out before withdrawal.
            </p>
          </section>

          {/* Section 6 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">6</span>
              How We Share Personal Information
            </h2>
            <p className="font-semibold text-navy">We do not sell personal information as a commercial product.</p>
            <p className="mt-2">We may disclose relevant information to the following categories of recipients where necessary and lawful:</p>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li><strong>Universities and Educational Institutions:</strong> Where you request application assistance and authorise the relevant process, we may share necessary information with universities, colleges, admissions teams, and educational institutions.</li>
              <li><strong>Scholarship Providers:</strong> Where required for an application or when you have authorised disclosure.</li>
              <li><strong>Visa and Government Authorities:</strong> Where appropriate and authorised in connection with a visa or formal process.</li>
              <li><strong>Service Providers:</strong> Third-party providers supporting website hosting, email communications, appointment management, document handling, analytics, and technical support under suitable safeguards.</li>
              <li><strong>Professional Advisers:</strong> Legal, accounting, or audit professionals where lawful.</li>
              <li><strong>Legal and Regulatory Authorities:</strong> When required by law or to protect rights and safety.</li>
            </ul>
          </section>

          {/* Section 7 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">7</span>
              International Transfers of Personal Data (Universities Abroad)
            </h2>
            <p>
              Because Dellics Education Consult specializes in international study placements, fulfilling your application and admissions requests necessarily involves transferring personal information to accredited educational institutions, admissions services, and credential evaluation bodies located outside Ghana.
            </p>
            <p className="mt-2">
              Destination countries include the <strong>United Kingdom, Canada, the United States of America, Australia, the Schengen Area / European Union, and other destination countries</strong> that you explicitly select during your application process.
            </p>

            <div className="mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3 text-xs text-slate-700">
              <div className="font-bold text-navy text-sm flex items-center gap-2">
                <Globe2 className="w-4 h-4 text-brand-orange" />
                Cross-Border Transfer Safeguards &amp; Legal Grounds
              </div>
              <ul className="list-disc pl-5 space-y-1.5 leading-relaxed">
                <li><strong>Explicit Student / Guardian Consent:</strong> Transmissions occur only upon the student’s or parent/guardian’s explicit instruction and authorization to apply to specified universities.</li>
                <li><strong>Institutional Data Processing Standards:</strong> Partner universities and admissions clearinghouses (e.g. UCAS, Common App, OUAC) adhere to recognized privacy frameworks (such as UK GDPR, PIPEDA, and FERPA).</li>
                <li><strong>Secure Transmission Channels:</strong> All academic transcripts, identification copies, and statement uploads are encrypted in transit using TLS 1.3 encryption and stored in access-restricted private storage buckets.</li>
              </ul>
              <div className="p-3 bg-amber-50/80 rounded-xl border border-amber-200 text-amber-900 mt-2">
                <span className="font-bold block mb-0.5">DPC Cross-Border Data Transfer Filing:</span>
                <span className="font-mono">[To be provided]</span>
              </div>
            </div>
          </section>

          {/* Section 8 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">8</span>
              How We Protect Your Information
            </h2>
            <p>
              We take reasonable technical and organisational measures to protect personal information against unauthorised access, loss, alteration, disclosure, or misuse.
            </p>
            <p className="mt-2">
              However, no method of electronic transmission or storage is completely secure. We cannot guarantee absolute security, but we work to reduce risks and respond appropriately to suspected security incidents. If a personal data breach occurs, we will take the steps required by applicable law.
            </p>
          </section>

          {/* Section 9 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">9</span>
              Data Retention Periods
            </h2>
            <p>
              We retain personal data only for as long as is necessary to deliver our educational advisory services, fulfill your university admission and visa objectives, and comply with legal, regulatory, tax, and auditing requirements in Ghana and overseas jurisdictions.
            </p>

            <div className="mt-4 rounded-2xl border border-slate-200 overflow-hidden text-xs">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <th className="py-2.5 px-3 text-left">Category of Personal Data</th>
                    <th className="py-2.5 px-3 text-left">Statutory / Operational Purpose</th>
                    <th className="py-2.5 px-3 text-left">Retention Period</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-600">
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-navy">Active Student Profiles &amp; Applications</td>
                    <td className="py-2.5 px-3">University admissions, visa guidance, and credential verification</td>
                    <td className="py-2.5 px-3 font-mono text-slate-800">[To be provided]</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-navy">Consultation Inquiries &amp; Form Submissions</td>
                    <td className="py-2.5 px-3">Prospective student advisory follow-ups</td>
                    <td className="py-2.5 px-3 font-mono text-slate-800">[To be provided]</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-navy">Financial Records &amp; Payment Invoices</td>
                    <td className="py-2.5 px-3">Statutory tax, accounting, and GRA reporting compliance</td>
                    <td className="py-2.5 px-3 font-mono text-slate-800">[To be provided]</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-navy">Minor Student Consent &amp; Guardian Records</td>
                    <td className="py-2.5 px-3">Proof of authorized parental consent under Act 843</td>
                    <td className="py-2.5 px-3 font-mono text-slate-800">[To be provided]</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 10 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">10</span>
              Your Privacy Rights
            </h2>
            <p>Subject to applicable law, you may have the right to:</p>
            <ul className="list-disc pl-6 space-y-1.5 mt-2">
              <li>Request access to personal information we hold about you;</li>
              <li>Request correction of inaccurate or incomplete information;</li>
              <li>Request deletion of personal information where legally permitted;</li>
              <li>Object to or request restriction of certain processing activities;</li>
              <li>Withdraw consent where processing is based on consent;</li>
              <li>Request information about how your personal information is used or disclosed;</li>
              <li>Raise a concern or complaint about our handling of your information.</li>
            </ul>
          </section>

          {/* Section 11 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">11</span>
              Children’s &amp; Minors’ Data Protection (Students Under 18)
            </h2>
            <p>
              Many prospective international students commence their higher education planning while in secondary school (e.g. WASSCE, A-Levels, IB, or IGCSE) and may be under eighteen (18) years of age at the time of initial inquiry or registration.
            </p>
            <p className="mt-2">
              We take the privacy and safeguarding of minors with the utmost seriousness. In accordance with the Ghana Data Protection Act, 2012 (Act 843) and international child privacy safeguards:
            </p>

            <div className="mt-4 p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3 text-xs text-slate-700">
              <div className="font-bold text-navy text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-brand-orange" />
                Mandatory Safeguards for Students Under 18
              </div>
              <ul className="list-disc pl-5 space-y-2 leading-relaxed">
                <li><strong>Mandatory Parental / Guardian Verification:</strong> During account creation on the Dellics Education Consult student portal, any applicant indicating they are under 18 is required to supply their parent or legal guardian’s full name, email address, and explicit consent before account creation can proceed.</li>
                <li><strong>Joint Application Oversight:</strong> Parents or guardians are designated as authorized contacts on all university admissions submissions, conditional offer negotiations, and visa sponsorship communications.</li>
                <li><strong>Prohibition on Behavioral Profiling:</strong> We strictly prohibit commercial profiling, behavioral ad tracking, or the automated transfer of children’s data to unauthorized commercial third parties.</li>
                <li><strong>Parental Rights of Access &amp; Erasure:</strong> A verified parent or legal guardian has the right at any time to inspect the personal information collected regarding their child, request corrections, or request the closure and secure erasure of their child’s profile.</li>
              </ul>

              <div className="p-3 bg-amber-50/80 rounded-xl border border-amber-200 text-amber-900 mt-2">
                <span className="font-bold block mb-0.5">Designated Child Safeguarding &amp; Minor Privacy Contact:</span>
                <span className="font-mono">[To be provided]</span>
              </div>
            </div>
          </section>

          {/* Section 12 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">12</span>
              Cookies and Similar Technologies
            </h2>
            <p>
              We may use cookies and similar technologies to support website functionality, remember preferences, understand website usage, and improve our digital services. For more information, please review our{" "}
              <Link href="/cookies" className="text-brand-orange font-bold hover:underline">
                Cookie Policy
              </Link>.
            </p>
          </section>

          {/* Section 13 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">13</span>
              Third-Party Websites and Services
            </h2>
            <p>
              Our website may contain links to universities, scholarship providers, government websites, partner services, or other external platforms. These websites operate independently and have their own privacy policies. We encourage you to review their policies.
            </p>
          </section>

          {/* Section 14 */}
          <section className="border-b border-slate-100 pb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">14</span>
              Changes to This Privacy Policy
            </h2>
            <p>
              We may update this Privacy Policy to reflect changes in our services, information-handling practices, technology, or legal requirements. The revised version will be published on our website.
            </p>
          </section>

          {/* Section 15 */}
          <section className="pt-2">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-navy mb-4 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-navy/5 text-navy text-sm flex items-center justify-center font-mono">15</span>
              Data Protection Officer &amp; Privacy Contact
            </h2>
            <p className="mb-6">
              If you have questions about this Privacy Policy, wish to exercise your data subject rights, request a copy of your records, or have concerns regarding our compliance with the Ghana Data Protection Act (Act 843), please contact our Data Protection Office:
            </p>
            
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-6 space-y-4">
              <div className="font-bold text-navy text-base">Dellics Education Consult</div>

              {/* DPO Placeholder */}
              <div className="p-3.5 bg-amber-50/80 rounded-xl border border-amber-200 text-xs text-amber-900">
                <div className="font-bold flex items-center gap-1.5 mb-1 text-navy">
                  <UserCheck className="w-4 h-4 text-brand-orange" />
                  Appointed Data Protection Officer (DPO)
                </div>
                <div className="font-mono space-y-1">
                  <div>Officer Name / Designation: [To be provided]</div>
                  <div>DPC Accreditation License: [To be provided]</div>
                  <div>Direct DPO Email: [To be provided]</div>
                </div>
              </div>

              <div className="flex items-center gap-3 text-sm text-slate-700">
                <Mail className="w-4 h-4 text-brand-orange shrink-0" />
                <div>
                  <span className="text-xs text-slate-500 block">General Inquiries:</span>
                  <a href={`mailto:${CONSULT_EMAILS.info}`} className="text-brand-orange font-semibold hover:underline">
                    {CONSULT_EMAILS.info}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3 text-sm text-slate-700">
                <Mail className="w-4 h-4 text-brand-orange shrink-0" />
                <div>
                  <span className="text-xs text-slate-500 block">Student Privacy &amp; Data Subject Inquiries:</span>
                  <a href={`mailto:${CONSULT_EMAILS.support}`} className="text-brand-orange font-semibold hover:underline">
                    {CONSULT_EMAILS.support}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3 text-sm text-slate-700">
                <Phone className="w-4 h-4 text-brand-orange shrink-0" />
                <div>
                  <span className="text-xs text-slate-500 block">Telephone &amp; Compliance Hotline:</span>
                  <a href="tel:+233552054174" className="text-slate-800 font-semibold hover:text-brand-orange">
                    +233 55 205 4174
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3 text-sm text-slate-700">
                <MapPin className="w-4 h-4 text-brand-orange shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs text-slate-500 block">Physical &amp; Postal Address:</span>
                  <span>
                    Tema Community 25, Devtraco Estate, Greater Accra, Ghana<br />
                    <span className="font-mono text-xs text-slate-500">[To be provided]</span>
                  </span>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-500 pt-6">
              &copy; {new Date().getFullYear()} Dellics Education Consult. All Rights Reserved.
            </p>
          </section>

        </article>
      </div>
    </main>
  );
}
