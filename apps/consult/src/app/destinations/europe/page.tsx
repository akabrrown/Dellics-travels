import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  GraduationCap,
  BookOpen,
  Globe2,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import { CtaBanner } from '@/components/home';

export const metadata: Metadata = {
  title: 'Study in Europe | Dellics Education Consult',
  description:
    'Explore studying in Europe across Germany, Ireland, the Netherlands, and France: English-taught programmes, typical admission and visa requirements, intakes, and consultation support.',
};

export default function StudyInEuropePage() {
  const popularCountries = [
    {
      country: 'Germany',
      code: 'DE',
      focus: 'Engineering, Computer Science, Applied Sciences & Business',
      summary:
        'Offers a wide selection of English-taught Master’s and selected Bachelor’s programmes across public and private universities. Most non-EU applicants will need proof of financial resources (such as a blocked account) and a national student visa; requirements vary by state and institution.',
      officialUrl: 'https://www.study-in-germany.de/en/',
      officialLabel: 'study-in-germany.de',
    },
    {
      country: 'Ireland',
      code: 'IE',
      focus: 'Technology, Pharmaceuticals, Finance, Data Analytics & Life Sciences',
      summary:
        'An English-speaking EU destination known for career-oriented Bachelor’s and Master’s degrees. Most non-EEA students require a long-stay study visa, proof of tuition and living funds, and immigration registration after arrival; requirements vary by nationality and course.',
      officialUrl: 'https://www.educationinireland.com/',
      officialLabel: 'educationinireland.com',
    },
    {
      country: 'The Netherlands',
      code: 'NL',
      focus: 'International Business, Engineering, Agriculture, Sustainability & Design',
      summary:
        'Home to research universities and universities of applied sciences with an extensive catalogue of English-taught degrees. Most non-EU/EEA students apply for an entry visa and residence permit (MVV/VVR) through their host institution; requirements vary by programme.',
      officialUrl: 'https://www.studyinnl.org/',
      officialLabel: 'studyinnl.org',
    },
    {
      country: 'France',
      code: 'FR',
      focus: 'Business & Management, Culinary & Hospitality, Engineering, Arts & International Relations',
      summary:
        'Offers numerous English-taught Master’s, Grande École, and Bachelor’s programmes alongside French-taught degrees. Many international applicants apply via the Campus France Études en France procedure prior to their long-stay student visa application; requirements vary by country of residence.',
      officialUrl: 'https://www.campusfrance.org/en',
      officialLabel: 'campusfrance.org',
    },
  ];

  const keyFacts = [
    { icon: Globe2, label: 'Popular Destinations', val: 'Germany, Ireland, NL & France' },
    { icon: BookOpen, label: 'Study Language', val: 'English-Taught Programmes' },
    { icon: GraduationCap, label: 'Degree Levels', val: 'Bachelor’s, Master’s & PhD' },
    { icon: Calendar, label: 'Typical Intakes', val: 'Autumn / Fall & Spring' },
  ];

  const requirements = [
    {
      phase: 'Academics',
      title: 'Qualification Recognition',
      desc: 'Most applicants will need certified transcripts and secondary or university diplomas recognized by the destination country (for example, uni-assist or Anabin checks in Germany, or institutional credential review in Ireland, the Netherlands, and France).',
    },
    {
      phase: 'Language',
      title: 'English or Local Language Proof',
      desc: 'Most English-taught programmes require recognized English proficiency evidence (such as IELTS, TOEFL, or equivalent), though exemptions vary by university and prior education.',
    },
    {
      phase: 'Intakes',
      title: 'Autumn & Spring Windows',
      desc: 'The main intake across most European universities begins in September or October (Autumn/Fall), with selected courses offering January, February, or Spring intakes. Application deadlines vary significantly by country and institution.',
    },
    {
      phase: 'Student Visa',
      title: 'National Visa & Financial Proof',
      desc: 'Most non-EU/EEA students will need an official admission letter, proof of financial means, valid health insurance, and a national long-stay student visa before travel. Exact visa criteria and post-study options vary by country.',
    },
  ];

  const englishProgrammeNotes = [
    'English-taught Bachelor’s and Master’s degrees are widely available across Ireland, the Netherlands, Germany, and France',
    'Application portals vary by country (e.g. direct university portals, Studielink in the Netherlands, uni-assist in Germany, or Campus France)',
    'Tuition fees and living-cost proof rules differ between EU/EEA and non-EU/EEA applicants and between public and private institutions',
    'Early preparation is recommended to allow time for credential verification, scholarship applications, and embassy appointments',
  ];

  return (
    <main className="min-h-screen font-sans pt-16 bg-slate-50">
      {/* Hero Section */}
      <section className="bg-navy text-white py-20 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(#26299c_1px,transparent_1px)] [background-size:16px_16px] opacity-20" />
        <div className="container mx-auto px-6 max-w-7xl relative z-10">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-orange/20 text-brand-orange text-xs font-bold uppercase tracking-wider mb-6">
              <span className="font-mono font-black text-xs px-1.5 py-0.5 rounded bg-brand-orange text-white">EU</span>
              European Study Destinations
            </div>
            <h1 className="text-4xl md:text-6xl font-display font-bold text-white mb-6 leading-tight">
              Study in <span className="text-brand-orange">Europe</span>
            </h1>
            <p className="text-slate-300 text-lg md:text-xl leading-relaxed mb-8">
              Discover English-taught undergraduate and postgraduate programmes across popular European study
              destinations including Germany, Ireland, the Netherlands, and France. Because admission portals, tuition
              policies, and visa rules differ by country, our advisors help you navigate each step accurately.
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
                href="/signup?destination=europe"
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

      {/* Popular European Countries */}
      <section className="py-20 bg-white">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <span className="text-brand-orange text-xs font-bold uppercase tracking-widest block mb-2">
              Popular Countries
            </span>
            <h2 className="text-3xl md:text-4xl font-display font-bold text-slate-900 mb-4">
              Explore European Study Hubs
            </h2>
            <p className="text-slate-600">
              Each European country sets its own university admission standards, tuition framework, and student
              immigration requirements. Review the highlights below and check each country’s official study portal.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {popularCountries.map((item, idx) => (
              <div
                key={idx}
                className="bg-slate-50 p-7 rounded-2xl border border-slate-200 hover:border-brand-orange/40 transition-all flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-mono font-bold text-white bg-navy px-2.5 py-0.5 rounded-md">
                      {item.code}
                    </span>
                    <a
                      href={item.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1"
                    >
                      <span>{item.officialLabel}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <h3 className="text-xl font-bold text-navy mb-2">{item.country}</h3>
                  <p className="text-xs font-semibold text-brand-orange mb-3">
                    Popular Fields: {item.focus}
                  </p>
                  <p className="text-slate-600 text-xs sm:text-sm leading-relaxed">{item.summary}</p>
                </div>
                <Link
                  href={`/consultation?destination=${encodeURIComponent(item.country)}`}
                  className="text-xs font-bold text-navy hover:text-brand-orange inline-flex items-center gap-1 transition-colors"
                >
                  Discuss {item.country} Study Options <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* English-Taught Programmes & Visa Advisory */}
      <section className="py-16 bg-navy text-white">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <span className="text-brand-orange text-xs font-bold uppercase tracking-widest block mb-3">
                English-Taught Programmes
              </span>
              <h2 className="text-3xl md:text-4xl font-display font-bold text-white mb-6">
                Studying in English Across Europe
              </h2>
              <p className="text-slate-300 text-sm leading-relaxed mb-6">
                You do not always need to speak the local national language to study in continental Europe, as many
                universities deliver full Bachelor’s and Master’s degrees in English. Entry requirements and language
                rules vary by programme.
              </p>
              <ul className="space-y-3">
                {englishProgrammeNotes.map((note, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm text-slate-200">
                    <CheckCircle2 className="w-5 h-5 text-brand-orange shrink-0 mt-0.5" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-2xl p-8 backdrop-blur-sm">
              <div className="flex items-center gap-3 mb-5">
                <ShieldCheck className="w-8 h-8 text-brand-orange shrink-0" />
                <div>
                  <h3 className="font-bold text-white text-lg">Country-Specific Immigration Rules</h3>
                  <p className="text-xs text-slate-400">Official national study &amp; visa authorities</p>
                </div>
              </div>
              <p className="text-slate-300 text-xs sm:text-sm leading-relaxed mb-6">
                Student visas, residence permits, part-time work allowances, and post-study job-seeker options are
                regulated individually by each European country. Requirements vary by nationality, study level, and
                institution. Always verify current guidance on the relevant official national website before applying.
              </p>
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                <a
                  href="https://www.make-it-in-germany.com/en/visa-residence/types/studying"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold border border-white/15 transition-colors"
                >
                  <span>Germany Visa Info</span>
                  <ExternalLink className="w-3.5 h-3.5 text-brand-orange shrink-0" />
                </a>
                <a
                  href="https://www.irishimmigration.ie/coming-to-study-in-ireland/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold border border-white/15 transition-colors"
                >
                  <span>Ireland Immigration</span>
                  <ExternalLink className="w-3.5 h-3.5 text-brand-orange shrink-0" />
                </a>
                <a
                  href="https://ind.nl/en/residence-permits/study/student-residence-permit-for-university-or-higher-professional-education"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold border border-white/15 transition-colors"
                >
                  <span>Netherlands IND</span>
                  <ExternalLink className="w-3.5 h-3.5 text-brand-orange shrink-0" />
                </a>
                <a
                  href="https://france-visas.gouv.fr/en/student"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold border border-white/15 transition-colors"
                >
                  <span>France-Visas</span>
                  <ExternalLink className="w-3.5 h-3.5 text-brand-orange shrink-0" />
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
          <div className="mt-12 p-6 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
            <div className="space-y-1">
              <span className="font-bold text-slate-800">Official European Study &amp; Immigration Resources</span>
              <p className="text-slate-600">
                Requirements vary by country, university, and applicant nationality. Always verify current admission
                and student visa policies on official national portals:
              </p>
            </div>
            <div className="flex flex-col lg:items-end gap-1.5 shrink-0">
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <a
                  href="https://www.study-in-germany.de/en/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-blue-600 hover:text-blue-800"
                >
                  <span>study-in-germany.de</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href="https://www.educationinireland.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-blue-600 hover:text-blue-800"
                >
                  <span>educationinireland.com</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href="https://www.studyinnl.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-blue-600 hover:text-blue-800"
                >
                  <span>studyinnl.org</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href="https://www.campusfrance.org/en"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-blue-600 hover:text-blue-800"
                >
                  <span>campusfrance.org</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <span className="text-[11px] text-slate-400">Last reviewed: December 2026</span>
            </div>
          </div>
        </div>
      </section>

      <CtaBanner
        title="Ready to Explore Study Options in Europe?"
        desc="Book a free consultation with our advisors to compare European countries, English-taught programmes, and upcoming intakes."
      />
    </main>
  );
}
