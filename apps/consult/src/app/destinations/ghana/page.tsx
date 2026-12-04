import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  GraduationCap,
  BookOpen,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
  Globe2,
} from 'lucide-react';
import { CtaBanner } from '@/components/home';

export const metadata: Metadata = {
  title: 'Study in Ghana | Dellics Education Consult',
  description:
    'Explore studying in Ghana: overview of accredited universities including University of Ghana, KNUST, Ashesi University, UPSA, and Central University, study levels, intakes, and admission guidance.',
};

export default function StudyInGhanaPage() {
  const popularUniversities = [
    {
      name: 'University of Ghana',
      location: 'Legon, Accra',
      focus: 'Business, Law, Medicine, Humanities, Computer Science & Social Sciences',
    },
    {
      name: 'Kwame Nkrumah University of Science and Technology (KNUST)',
      location: 'Kumasi, Ashanti Region',
      focus: 'Engineering, Architecture, Pharmacy, Health Sciences & Agriculture',
    },
    {
      name: 'Ashesi University',
      location: 'Berekuso, Eastern Region',
      focus: 'Computer Science, Management Information Systems, Business & Engineering',
    },
    {
      name: 'University of Professional Studies, Accra (UPSA)',
      location: 'East Legon, Accra',
      focus: 'Accounting, Finance, Marketing, Law & Information Technology Management',
    },
    {
      name: 'Central University',
      location: 'Miotso / Accra, Greater Accra',
      focus: 'Pharmacy, Physician Assistantship, Civil Engineering, Architecture & Business',
    },
  ];

  const keyFacts = [
    { icon: GraduationCap, label: 'Study Levels', val: 'Undergraduate, Master’s & PhD' },
    { icon: BookOpen, label: 'Medium of Instruction', val: 'English Language' },
    { icon: Calendar, label: 'Typical Intakes', val: 'August / September & January' },
    { icon: Globe2, label: 'Accreditation Body', val: 'GTEC Recognized Institutions' },
  ];

  const requirements = [
    {
      phase: 'Undergraduate',
      title: 'Secondary School Qualifications',
      desc: 'Most applicants will need WASSCE, SSSCE, A-Level, IB, or an equivalent recognized secondary school certificate with passes in core and relevant elective subjects. Specific cut-off aggregates vary by university and programme.',
    },
    {
      phase: 'Postgraduate',
      title: 'Bachelor’s Degree & Transcripts',
      desc: 'Most Master’s and doctoral applicants will need a recognized first degree, official academic transcripts, academic references, and a statement of purpose. Some programmes may also require interviews or entrance assessments.',
    },
    {
      phase: 'Intakes & Deadlines',
      title: 'Application Windows',
      desc: 'The primary academic year at most Ghanaian universities starts around August or September, with selected private and postgraduate programmes offering January or Spring intakes. Deadlines vary by institution.',
    },
    {
      phase: 'International Entry',
      title: 'Student Visa & Residence Permit',
      desc: 'Requirements vary by nationality and ECOWAS status. International students travelling to Ghana for study may need a student visa before arrival and a student residence permit through the Ghana Immigration Service.',
    },
  ];

  const studyLevels = [
    'Certificate, Diploma & HND pathways at accredited universities and technical institutions',
    'Undergraduate Bachelor’s degrees across Sciences, Engineering, Business, Law, and Health',
    'Postgraduate Master’s (MSc, MA, MBA, MPhil) and Doctoral (PhD) research programmes',
    'English-taught curriculum accessible to both domestic and international students',
  ];

  return (
    <main className="min-h-screen font-sans pt-16 bg-slate-50">
      {/* Hero Section */}
      <section className="bg-navy text-white py-20 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(#26299c_1px,transparent_1px)] [background-size:16px_16px] opacity-20" />
        <div className="container mx-auto px-6 max-w-7xl relative z-10">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-orange/20 text-brand-orange text-xs font-bold uppercase tracking-wider mb-6">
              <span className="font-mono font-black text-xs px-1.5 py-0.5 rounded bg-brand-orange text-white">GH</span>
              West Africa Study Hub
            </div>
            <h1 className="text-4xl md:text-6xl font-display font-bold text-white mb-6 leading-tight">
              Study in <span className="text-brand-orange">Ghana</span>
            </h1>
            <p className="text-slate-300 text-lg md:text-xl leading-relaxed mb-8">
              Explore English-taught undergraduate and postgraduate programmes at recognized public and private
              universities in Ghana. Our advisors assist both Ghanaian and international applicants with course
              selection, document preparation, and university application guidance.
            </p>
            <div className="flex flex-wrap gap-4">
              <Link
                href="/consultation"
                className="px-8 py-3.5 rounded-xl bg-brand-orange hover:bg-brand-orange-hover text-white font-bold text-sm transition-all shadow-lg hover:shadow-brand-orange/30 inline-flex items-center gap-2"
              >
                Book Free Consultation
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/signup?destination=ghana"
                className="px-8 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-all border border-white/20"
              >
                Start Your Application
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Key Facts Strip */}
      <section className="bg-white border-b border-slate-200 py-10">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {keyFacts.map((fact, idx) => (
              <div key={idx} className="flex items-center gap-4 p-4">
                <div className="w-12 h-12 rounded-2xl bg-navy/5 text-navy flex items-center justify-center shrink-0">
                  <fact.icon className="w-6 h-6 text-brand-orange" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">{fact.label}</p>
                  <p className="text-base sm:text-lg font-bold text-navy">{fact.val}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Popular Universities */}
      <section className="py-20 bg-white">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <span className="text-brand-orange text-xs font-bold uppercase tracking-widest block mb-2">
              Popular Universities
            </span>
            <h2 className="text-3xl md:text-4xl font-display font-bold text-slate-900 mb-4">
              Well-Known Universities in Ghana
            </h2>
            <p className="text-slate-600">
              Ghana hosts a range of established public and private institutions offering accredited degree programmes.
              Admission criteria and tuition schedules vary by institution and programme.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {popularUniversities.map((uni, idx) => (
              <div
                key={idx}
                className="bg-slate-50 p-6 rounded-2xl border border-slate-200 hover:border-brand-orange/40 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-brand-orange bg-brand-orange/10 px-2.5 py-0.5 rounded-full">
                      {uni.location}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-navy mb-2">{uni.name}</h3>
                  <p className="text-slate-600 text-xs mb-4 leading-relaxed">
                    Notable Areas of Study: {uni.focus}
                  </p>
                </div>
                <Link
                  href={`/consultation?destination=ghana&university=${encodeURIComponent(uni.name)}`}
                  className="text-xs font-bold text-navy hover:text-brand-orange inline-flex items-center gap-1 transition-colors"
                >
                  Request Admissions Guidance <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Study Levels & International Student Visa Note */}
      <section className="py-16 bg-navy text-white">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <span className="text-brand-orange text-xs font-bold uppercase tracking-widest block mb-3">
                Academic Pathways
              </span>
              <h2 className="text-3xl md:text-4xl font-display font-bold text-white mb-6">
                Study Levels &amp; Programme Options
              </h2>
              <p className="text-slate-300 text-sm leading-relaxed mb-6">
                Whether you are completing WASSCE, transferring credits, or pursuing a postgraduate degree, our
                advisors help you compare entry requirements, application timelines, and accredited study options in
                Ghana.
              </p>
              <ul className="space-y-3">
                {studyLevels.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm text-slate-200">
                    <CheckCircle2 className="w-5 h-5 text-brand-orange shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-2xl p-8 backdrop-blur-sm">
              <div className="flex items-center gap-3 mb-5">
                <ShieldCheck className="w-8 h-8 text-brand-orange shrink-0" />
                <div>
                  <h3 className="font-bold text-white text-lg">Note for International Students</h3>
                  <p className="text-xs text-slate-400">Entry Visas &amp; Student Residence Permits</p>
                </div>
              </div>
              <p className="text-slate-300 text-xs sm:text-sm leading-relaxed mb-6">
                International students planning to study in Ghana may need a student visa prior to travel and a
                student residence permit upon arrival, depending on nationality and bilateral agreements. Requirements
                vary, and foreign academic certificates may also require evaluation by the Ghana Tertiary Education
                Commission (GTEC). Always verify current immigration and permit rules directly with the Ghana
                Immigration Service before travelling.
              </p>
              <div className="flex flex-wrap gap-3">
                <a
                  href="https://gis.gov.gh/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15 transition-colors"
                >
                  <span>Ghana Immigration Service (gis.gov.gh)</span>
                  <ExternalLink className="w-3.5 h-3.5 text-brand-orange" />
                </a>
                <a
                  href="https://gtec.edu.gh/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15 transition-colors"
                >
                  <span>GTEC Accreditation (gtec.edu.gh)</span>
                  <ExternalLink className="w-3.5 h-3.5 text-brand-orange" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Typical Requirements & Intakes */}
      <section className="py-20 bg-slate-50">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <span className="text-brand-orange text-xs font-bold uppercase tracking-widest block mb-2">
              Admissions Overview
            </span>
            <h2 className="text-3xl md:text-4xl font-display font-bold text-slate-900 mb-4">
              Typical Requirements &amp; Intakes
            </h2>
          </div>

          <div className="grid md:grid-cols-4 gap-6">
            {requirements.map((item, idx) => (
              <div
                key={idx}
                className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between hover:border-brand-orange/30 transition-all"
              >
                <div>
                  <span className="inline-block text-xs font-mono font-bold text-brand-orange uppercase bg-brand-orange/10 px-2.5 py-1 rounded-md mb-3">
                    {item.phase}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 mb-2">{item.title}</h3>
                  <p className="text-slate-600 text-xs leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Official Source Links & Last Reviewed Date */}
          <div className="mt-12 p-6 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
            <div className="space-y-1">
              <span className="font-bold text-slate-800">Official Ghana Education &amp; Immigration Resources</span>
              <p className="text-slate-600">
                Requirements vary by institution, study level, and applicant nationality. Confirm institutional
                accreditation with GTEC and student permit rules with the Ghana Immigration Service:
              </p>
            </div>
            <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
              <a
                href="https://gis.gov.gh/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-bold text-blue-600 hover:text-blue-800"
              >
                <span>gis.gov.gh (Ghana Immigration Service)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href="https://gtec.edu.gh/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-bold text-blue-600 hover:text-blue-800"
              >
                <span>gtec.edu.gh (Ghana Tertiary Education Commission)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <span className="text-[11px] text-slate-400">Last reviewed: December 2026</span>
            </div>
          </div>
        </div>
      </section>

      <CtaBanner
        title="Planning to Study in Ghana?"
        desc="Book a free consultation with our advisors to explore accredited Ghanaian universities, entry requirements, and upcoming intakes."
      />
    </main>
  );
}
