"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import {
  Search,
  GraduationCap,
  Building2,
  Award,
  Calendar,
  Compass,
  ArrowRight,
  MapPin,
  CheckCircle2,
  X,
  Clock,
  Sparkles,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  CatalogSchool,
  DEFAULT_CATALOG_SCHOOLS,
} from "@/lib/consult-catalog";
import {
  CATALOG_BADGES,
  normalizeCatalogBadges,
  getActiveCatalogBadges,
  type CatalogBadgeKey,
} from "@dellics/config";
import {
  CatalogBadgeIcon,
  CatalogBadgePill,
  BADGE_DARK_COLOR_MAP,
} from "@/components/catalog/CatalogBadgePill";
import {
  ConsultEventItem,
  fetchPublicEvents,
  formatEventDate,
  formatEventTime12h,
} from "@/lib/consult-events";
import { EventRegistrationModal } from "@/components/events/EventRegistrationModal";

interface UniversityItem {
  name: string;
  country: string;
  location: string;
  ranking: string;
  popularCourses: string[];
  intake: string;
  fees: string;
  successChance?: string;
  badges?: CatalogSchool["badges"];
}

interface ScholarshipItem {
  title: string;
  university: string;
  country: string;
  coverage: string;
  deadline: string;
  level: string;
  badges?: CatalogSchool["badges"];
}

const TABS = [
  { id: "courses", label: "Courses", icon: GraduationCap },
  { id: "scholarships", label: "Scholarships", icon: Award },
  { id: "universities", label: "Universities", icon: Building2 },
  { id: "events", label: "Events", icon: Calendar },
  { id: "guide", label: "Guide Me", icon: Compass },
];

const SAMPLE_COURSES = [
  { title: "MSc Advanced Computer Science & AI", uni: "University of Manchester", country: "United Kingdom", duration: "1 Year", fees: "£28,000 / yr", intake: "Sep 2026" },
  { title: "BSc Computer Science (Co-op)", uni: "University of Toronto", country: "Canada", duration: "4 Years", fees: "CAD $42,000 / yr", intake: "Sep 2026" },
  { title: "Master of Public Health (MPH)", uni: "Imperial College London", country: "United Kingdom", duration: "1 Year", fees: "£31,500 / yr", intake: "Sep 2026" },
  { title: "Master of Business Administration (MBA)", uni: "Harvard University", country: "United States", duration: "2 Years", fees: "USD $55,000 / yr", intake: "Sep 2026" },
  { title: "Master of Information Technology", uni: "University of Melbourne", country: "Australia", duration: "2 Years", fees: "AUD $44,000 / yr", intake: "Jul 2026" },
  { title: "BSc Business Administration", uni: "Ashesi University", country: "Ghana", duration: "4 Years", fees: "$8,500 / yr", intake: "Aug 2026" },
];

const SAMPLE_SCHOLARSHIPS: ScholarshipItem[] = [
  { title: "Vice-Chancellor's Excellence Award", university: "University of Manchester", country: "United Kingdom", coverage: "50% Tuition Waiver", deadline: "30 May 2026", level: "Postgraduate" },
  { title: "Lester B. Pearson International Scholarship", university: "University of Toronto", country: "Canada", coverage: "Full Tuition + Living Costs", deadline: "15 Jan 2027", level: "Undergraduate" },
  { title: "Global Leaders Scholarship", university: "Imperial College London", country: "United Kingdom", coverage: "£10,000 Grant", deadline: "15 Jun 2026", level: "Postgraduate" },
  { title: "Melbourne International Undergraduate Scholarship", university: "University of Melbourne", country: "Australia", coverage: "100% or 50% Tuition Fee Remission", deadline: "31 Oct 2026", level: "Undergraduate" },
];

const SAMPLE_UNIVERSITIES: UniversityItem[] = [
  { name: "University of Oxford", country: "United Kingdom", location: "Oxford, England", ranking: "Top 3 Worldwide", popularCourses: ["Law", "Medicine", "Philosophy"], intake: "Oct 2026", fees: "£29,000 - £44,000" },
  { name: "University of Toronto", country: "Canada", location: "Toronto, Ontario", ranking: "No. 1 in Canada", popularCourses: ["Computer Science", "Business"], intake: "Sep 2026 / Jan 2027", fees: "CAD $38,000 - $55,000" },
  { name: "University of Melbourne", country: "Australia", location: "Melbourne, Victoria", ranking: "No. 1 in Australia", popularCourses: ["Data Science", "Biomedicine"], intake: "Feb / Jul 2027", fees: "AUD $36,000 - $48,000" },
  { name: "Harvard University", country: "United States", location: "Cambridge, Massachusetts", ranking: "Ivy League", popularCourses: ["Economics", "Computer Science"], intake: "Aug 2026", fees: "USD $54,000 - $62,000" },
];

export function HeroSection() {
  const [activeTab, setActiveTab] = useState("courses");

  // Video playback ref (silent background autoplay)
  const videoRef = useRef<HTMLVideoElement>(null);

  // Search autocomplete & dropdown state
  const [isCourseFocused, setIsCourseFocused] = useState(false);
  const [isUniFocused, setIsUniFocused] = useState(false);
  const courseSearchRef = useRef<HTMLDivElement>(null);
  const uniSearchRef = useRef<HTMLDivElement>(null);

  // Search inputs
  const [searchQuery, setSearchQuery] = useState("");
  const [destination, setDestination] = useState("");
  const [studyLevel, setStudyLevel] = useState("");
  const [intakeFilter, setIntakeFilter] = useState("");
  const [fundingType, setFundingType] = useState("");
  const [selectedHighlights, setSelectedHighlights] = useState<CatalogBadgeKey[]>([]);
  const [showAllHighlights, setShowAllHighlights] = useState(false);

  const toggleHighlight = (key: CatalogBadgeKey) => {
    setSelectedHighlights((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  // Guide wizard state
  const [guideStep, setGuideStep] = useState(1);
  const [guideData, setGuideData] = useState({
    currentLevel: "",
    targetCountry: "",
    desiredField: "",
    budget: "",
    fullName: "",
    phone: "",
    email: ""
  });
  const [guideSubmitted, setGuideSubmitted] = useState(false);

  // Dynamic School Feed from API (No localStorage)
  const [catalogSchools, setCatalogSchools] = useState<CatalogSchool[]>([]);
  const [events, setEvents] = useState<ConsultEventItem[]>([]);
  const [eventsLoaded, setEventsLoaded] = useState(false);
  const [selectedEventForReg, setSelectedEventForReg] = useState<ConsultEventItem | null>(null);

  useEffect(() => {
    let isMounted = true;
    const loadFeedData = async () => {
      try {
        const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
        const [schoolsRes, liveEvents] = await Promise.all([
          fetch(`${apiBase}/catalog/schools`, { cache: "no-store" }),
          fetchPublicEvents().catch(() => [] as ConsultEventItem[]),
        ]);

        if (isMounted) {
          setEvents(liveEvents);
          setEventsLoaded(true);
        }

        if (schoolsRes.ok) {
          const json = await schoolsRes.json();
          if (json && Array.isArray(json.data) && json.data.length > 0 && isMounted) {
            setCatalogSchools(json.data);
            return;
          }
        }
      } catch {
        if (isMounted) {
          setEvents([]);
          setEventsLoaded(true);
        }
      }
      if (isMounted) {
        setCatalogSchools((prev) => (prev.length > 0 ? prev : DEFAULT_CATALOG_SCHOOLS));
      }
    };
    loadFeedData();
    window.addEventListener("focus", loadFeedData);
    const interval = setInterval(loadFeedData, 15000);

    return () => {
      isMounted = false;
      window.removeEventListener("focus", loadFeedData);
      clearInterval(interval);
    };
  }, []);

  const activeSchools = useMemo(() => {
    return catalogSchools.length > 0 ? catalogSchools : DEFAULT_CATALOG_SCHOOLS;
  }, [catalogSchools]);

  const availableIntakeOptions = useMemo(() => {
    const set = new Set<string>();
    activeSchools.forEach((school) => {
      if (!school.intake) return;
      school.intake
        .split(/[,/]/)
        .map((t) => t.trim())
        .filter(Boolean)
        .forEach((t) => set.add(t));
    });
    return Array.from(set);
  }, [activeSchools]);

  // Video Autoplay & Looping Playback
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = true;
    video.play().catch(() => { });

    const onEnded = () => {
      video.currentTime = 0;
      video.play().catch(() => { });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        video.play().catch(() => { });
      }
    };

    const onUserInteraction = () => {
      video.play().catch(() => { });
    };

    video.addEventListener("ended", onEnded);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("touchstart", onUserInteraction, { once: true, passive: true });
    window.addEventListener("click", onUserInteraction, { once: true });

    return () => {
      video.removeEventListener("ended", onEnded);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("touchstart", onUserInteraction);
      window.removeEventListener("click", onUserInteraction);
    };
  }, []);

  // Click outside to dismiss autocomplete dropdowns & Escape key listener
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (courseSearchRef.current && !courseSearchRef.current.contains(e.target as Node)) {
        setIsCourseFocused(false);
      }
      if (uniSearchRef.current && !uniSearchRef.current.contains(e.target as Node)) {
        setIsUniFocused(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsCourseFocused(false);
        setIsUniFocused(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside, { passive: true });
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Destination matcher helper
  const matchesDestination = (country: string, code: string) => {
    if (!code || code === "all") return true;
    const c = country.toLowerCase();
    if (code === "UK") return c.includes("united kingdom") || c.includes("uk") || c.includes("england") || c.includes("scotland");
    if (code === "CA") return c.includes("canada") || c.includes("ontario") || c.includes("toronto");
    if (code === "US") return c.includes("united states") || c.includes("usa") || c.includes("us") || c.includes("america");
    if (code === "AU") return c.includes("australia") || c.includes("melbourne") || c.includes("sydney");
    if (code === "GH") return c.includes("ghana") || c.includes("accra") || c.includes("berekuso");
    if (code === "EU") return c.includes("europe") || c.includes("germany") || c.includes("france") || c.includes("netherlands") || c.includes("ireland");
    return c.includes(code.toLowerCase());
  };

  // Level matcher helper
  const matchesStudyLevel = (schoolLevel: string, levelCode: string) => {
    if (!levelCode || levelCode === "all") return true;
    const s = schoolLevel.toLowerCase();
    const l = levelCode.toLowerCase();
    if (l === "undergraduate") return s.includes("undergraduate");
    if (l === "postgraduate") return s.includes("postgraduate");
    if (l === "phd") return s.includes("postgraduate") || s.includes("phd") || s.includes("doctorate");
    if (l === "foundation") return s.includes("foundation") || s.includes("undergraduate");
    return true;
  };

  // Highlights badge matcher helper
  const matchesHighlights = (schoolBadges: CatalogSchool["badges"] | undefined) => {
    if (selectedHighlights.length === 0) return true;
    const normalized = normalizeCatalogBadges(schoolBadges);
    return selectedHighlights.every((key) => Boolean(normalized[key]));
  };

  // Intake matcher helper
  const matchesIntake = (schoolIntake: string | undefined, selected: string) => {
    if (!selected) return true;
    if (!schoolIntake) return false;
    return schoolIntake.toLowerCase().includes(selected.toLowerCase());
  };

  // Matched dynamic courses
  const matchedCourses = useMemo(() => {
    const list: any[] = [];
    activeSchools.forEach(school => {
      if (!matchesDestination(school.location, destination)) return;
      if (!matchesStudyLevel(school.level, studyLevel)) return;
      if (!matchesHighlights(school.badges)) return;
      if (!matchesIntake(school.intake, intakeFilter)) return;

      school.programmes.forEach(prog => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchProg = prog.toLowerCase().includes(q);
          const matchUni = school.name.toLowerCase().includes(q);
          const matchCity = school.city.toLowerCase().includes(q);
          const matchIntake = Boolean(school.intake && school.intake.toLowerCase().includes(q));
          if (!matchProg && !matchUni && !matchCity && !matchIntake) return;
        }

        list.push({
          title: prog,
          uni: school.name,
          country: school.location,
          city: school.city,
          duration: school.level.toLowerCase().includes("undergraduate") && !school.level.toLowerCase().includes("postgraduate") ? "3 - 4 Years" : "1 - 2 Years",
          fees: school.tuition,
          intake: school.intake || "Fall 2026",
          badges: normalizeCatalogBadges(school.badges)
        });
      });
    });
    // If a search query, highlight, or intake filter is active, return exact matches (even if empty, to trigger feedback)
    if (searchQuery.trim() || selectedHighlights.length > 0 || intakeFilter) {
      return list;
    }
    return list.length > 0 ? list : SAMPLE_COURSES;
  }, [activeSchools, destination, studyLevel, searchQuery, selectedHighlights, intakeFilter]);

  // Matched dynamic scholarships
  const matchedScholarships = useMemo(() => {
    const list: any[] = [];
    activeSchools.forEach(school => {
      if (!matchesDestination(school.location, destination)) return;
      if (!matchesStudyLevel(school.level, studyLevel)) return;

      if (school.scholarshipCoverage) {
        list.push({
          title: `${school.name} Merit & International Award`,
          university: school.name,
          country: school.location,
          coverage: school.scholarshipCoverage,
          deadline: "Rolling / 30 Jun 2026",
          level: school.level,
          badges: normalizeCatalogBadges(school.badges)
        });
      }
    });
    return list.length > 0 ? list : SAMPLE_SCHOLARSHIPS;
  }, [activeSchools, destination, studyLevel]);

  // Matched dynamic universities
  const matchedUniversities = useMemo(() => {
    const res = activeSchools
      .filter(school => {
        if (!matchesDestination(school.location, destination)) return false;
        if (!matchesStudyLevel(school.level, studyLevel)) return false;
        if (!matchesHighlights(school.badges)) return false;
        if (!matchesIntake(school.intake, intakeFilter)) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchName = school.name.toLowerCase().includes(q);
          const matchCity = school.city.toLowerCase().includes(q);
          const matchProg = school.programmes.some(p => p.toLowerCase().includes(q));
          const matchIntake = Boolean(school.intake && school.intake.toLowerCase().includes(q));
          if (!matchName && !matchCity && !matchProg && !matchIntake) return false;
        }
        return true;
      })
      .map(s => {
        const normalizedBadges = normalizeCatalogBadges(s.badges);
        return {
          id: s.id,
          name: s.name,
          country: s.location,
          location: `${s.city}, ${s.location}`,
          ranking: s.ranking || (normalizedBadges.topRanked ? "Top Ranked" : "Partner University"),
          popularCourses: s.programmes.slice(0, 3),
          intake: s.intake || "Fall 2026",
          fees: s.tuition,
          successChance: s.successChance || "",
          badges: normalizedBadges
        };
      });
    // If a search query, highlight, or intake filter is active, return exact matches
    if (searchQuery.trim() || selectedHighlights.length > 0 || intakeFilter) {
      return res;
    }
    return res.length > 0 ? res : SAMPLE_UNIVERSITIES;
  }, [activeSchools, destination, studyLevel, searchQuery, selectedHighlights, intakeFilter]);

  const renderHighlightsFilterBar = () => {
    const visibleBadges = showAllHighlights ? CATALOG_BADGES : CATALOG_BADGES.slice(0, 6);
    const hiddenCount = CATALOG_BADGES.length - visibleBadges.length;

    return (
      <div className="pt-1 border-t border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white/90 uppercase tracking-wider">
            <SlidersHorizontal className="w-3.5 h-3.5 text-brand-orange" />
            Filter by highlights
            {selectedHighlights.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-brand-orange text-white text-[10px] font-bold normal-case">
                {selectedHighlights.length} active
              </span>
            )}
          </span>
          <div className="flex items-center gap-2">
            {selectedHighlights.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedHighlights([])}
                className="text-[11px] font-semibold text-rose-300 hover:text-white transition-colors cursor-pointer inline-flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                Clear highlights
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAllHighlights((prev) => !prev)}
              className="text-[11px] font-semibold text-brand-orange hover:text-white transition-colors cursor-pointer inline-flex items-center gap-1"
            >
              {showAllHighlights ? (
                <>
                  <span>Show fewer</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  <span>More highlights (+{hiddenCount})</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {visibleBadges.map((badge) => {
            const isSelected = selectedHighlights.includes(badge.key);
            const styles = BADGE_DARK_COLOR_MAP[badge.color] || BADGE_DARK_COLOR_MAP.slate;
            return (
              <button
                key={badge.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggleHighlight(badge.key)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                  isSelected
                    ? styles.chipActive
                    : "bg-slate-900/75 text-white/80 border-white/15 hover:bg-slate-800 hover:text-white hover:border-white/30"
                }`}
              >
                <CatalogBadgeIcon
                  name={badge.icon}
                  className={`w-3 h-3 shrink-0 ${isSelected ? styles.icon : "text-white/60"}`}
                />
                <span>{badge.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  // Results Modal State
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [modalTitle, setModalTitle] = useState("");

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === "courses") setModalTitle("Matched University Courses");
    else if (activeTab === "scholarships") setModalTitle("Matched Scholarships & Grants");
    else if (activeTab === "universities") setModalTitle("Matched Partner Universities");
    else if (activeTab === "events") setModalTitle("Upcoming Education Fairs & Webinars");
    setShowResultsModal(true);
  };

  const handleGuideSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGuideSubmitted(true);
    try {
      if (guideData.email) localStorage.setItem("dellics_user_email", guideData.email);
      if (guideData.fullName) localStorage.setItem("dellics_user_name", guideData.fullName);
    } catch (err) { }
  };

  return (
    <section
      aria-label="Dellics Education Consult Hero"
      className="relative z-30 overflow-visible pt-6 sm:pt-10 lg:pt-12 pb-6 sm:pb-8 border-b border-slate-800 bg-slate-950 flex flex-col justify-between"
    >
      {/* 1. BACKGROUND VIDEO - hero-loop.mp4 */}
      <div className="absolute inset-0 z-0 overflow-hidden select-none pointer-events-none">
        <video
          ref={videoRef}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          poster="/hero-video-poster.jpg"
          className="absolute inset-0 w-full h-full object-cover"
        >
          <source src="/hero-loop.mp4" type="video/mp4" />
        </video>

        {/* Clear, bright overlay so the background video is crisp, colorful and clearly seen */}
        <div className="absolute inset-0 z-10 bg-black/25" />
        <div className="absolute inset-0 z-10 bg-gradient-to-t from-slate-950 via-slate-950/40 to-black/30" />
        <div className="absolute inset-0 z-10 bg-gradient-to-r from-black/60 via-black/20 to-transparent" />
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 relative z-20 w-full flex-1 flex flex-col justify-between">

        {/* Top Typography & Call To Actions */}
        <div className="max-w-4xl text-left space-y-2.5 sm:space-y-3.5 pt-1 pb-3 sm:pb-4">
          <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-display font-extrabold text-white leading-[1.15] tracking-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)] break-words">
            Dellics <span className="text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)] underline decoration-brand-orange decoration-4 underline-offset-8">Education Consult</span>
          </h1>

          <p className="text-white/95 text-xs sm:text-sm lg:text-base font-medium max-w-2xl drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)] leading-relaxed">
            Your Trusted International Education &amp; Student Mobility Partner. We turn study abroad aspirations into reality with end-to-end support.
          </p>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 sm:gap-2.5 pt-1">
            <Link
              href="/consultation"
              className="w-full sm:w-auto px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-brand-orange hover:bg-brand-orange-light text-white font-bold text-xs sm:text-sm shadow-xl shadow-brand-orange/30 transition-all flex items-center justify-center gap-2 group cursor-pointer"
            >
              <span>Book Free Consultation</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>

            <Link
              href="/destinations"
              className="w-full sm:w-auto px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm backdrop-blur-md border border-white/20 transition-all text-center flex items-center justify-center"
            >
              <span>Explore Destinations</span>
            </Link>

            <Link
              href="/contact"
              className="w-full sm:w-auto px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-slate-900/70 hover:bg-slate-900/90 text-white font-semibold text-xs sm:text-sm backdrop-blur-md border border-white/20 transition-all text-center flex items-center justify-center"
            >
              <span>Contact Us</span>
            </Link>
          </div>
        </div>

        {/* Central Search & Filter Container (FLOATS ELEVATED INSIDE HERO WITH BREATHING ROOM) */}
        <div className="w-full max-w-5xl shrink-0 mx-auto mt-2 sm:mt-3 px-0 relative z-30">
          <div className="bg-slate-950/95 backdrop-blur-md rounded-2xl sm:rounded-3xl shadow-2xl overflow-visible border border-white/20 text-left">

            {/* Category Tabs (Courses, Scholarships, Universities, Events, Guide Me) */}
            <div className="overflow-x-auto scrollbar-none flex sm:grid sm:grid-cols-5 bg-white/5 border-b border-white/15 rounded-t-2xl sm:rounded-t-3xl">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setGuideSubmitted(false);
                      setIsCourseFocused(false);
                      setIsUniFocused(false);
                    }}
                    className={`flex-1 min-w-[64px] sm:min-w-0 flex flex-col items-center justify-center gap-1 sm:gap-1.5 py-2.5 sm:py-4 px-1.5 sm:px-2 text-[10px] sm:text-xs md:text-sm font-semibold transition-all relative ${isActive
                      ? "text-white bg-white/15 shadow-sm font-bold backdrop-blur-md"
                      : "text-white/70 hover:text-white hover:bg-white/10"
                      }`}
                  >
                    <Icon className={`w-3.5 h-3.5 sm:w-5 sm:h-5 ${isActive ? "text-brand-orange" : "text-white/80"}`} />
                    <span className="truncate">{tab.label}</span>
                    {isActive && (
                      <span className="absolute bottom-0 left-0 right-0 h-1 bg-brand-orange rounded-t-full shadow-lg shadow-brand-orange/50"></span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Form Content Area */}
            <div className="p-4 sm:p-6 md:p-8 relative overflow-visible">

              {/* 1. COURSES TAB */}
              {activeTab === "courses" && (
                <form onSubmit={handleSearchSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-5 relative z-40" ref={courseSearchRef}>
                      <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                        Course, Subject, or Intake
                      </label>
                      <div className="relative">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/70 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="e.g. Data Science, Nursing, September 2027..."
                          className="w-full pl-10 pr-10 py-3 bg-slate-900 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white placeholder:text-white/60 caret-white selection:bg-brand-orange font-medium"
                          value={searchQuery}
                          onFocus={() => {
                            setIsCourseFocused(true);
                            if (courseSearchRef.current) {
                              courseSearchRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
                            }
                          }}
                          onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setIsCourseFocused(true);
                          }}
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery("");
                              setIsCourseFocused(false);
                            }}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/60 hover:text-white transition-colors cursor-pointer"
                            aria-label="Clear course search"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Real-time Autocomplete / Related Course Suggestions Dropdown */}
                      {isCourseFocused && searchQuery.trim().length > 0 && (
                        <div className="absolute left-0 right-0 top-full mt-2.5 z-[100] bg-slate-900 border-2 border-brand-orange/60 rounded-2xl shadow-[0_25px_60px_-10px_rgba(0,0,0,0.95)] overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                          {matchedCourses.length > 0 ? (
                            <>
                              <div className="px-4 py-2.5 bg-slate-800 border-b border-slate-700/80 flex items-center justify-between text-xs text-slate-200">
                                <span>Verified Programs matching <strong className="text-white font-semibold">&ldquo;{searchQuery}&rdquo;</strong></span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-orange/20 text-brand-orange border border-brand-orange/30">
                                  {matchedCourses.length} Found
                                </span>
                              </div>
                              <div className="max-h-[55vh] sm:max-h-72 overflow-y-auto divide-y divide-slate-800 overscroll-contain touch-pan-y bg-slate-900">
                                {matchedCourses.slice(0, 6).map((course, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => {
                                      setSearchQuery(course.title);
                                      setIsCourseFocused(false);
                                      setModalTitle("Course: " + course.title);
                                      setShowResultsModal(true);
                                    }}
                                    className="w-full text-left p-3.5 hover:bg-slate-800 transition-colors flex items-start gap-3 group/item cursor-pointer"
                                  >
                                    <div className="w-8 h-8 rounded-lg bg-brand-orange/20 text-brand-orange flex items-center justify-center shrink-0 mt-0.5 group-hover/item:scale-110 transition-transform">
                                      <GraduationCap className="w-4 h-4" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <div className="text-xs sm:text-sm font-bold text-white group-hover/item:text-brand-orange transition-colors truncate">
                                        {course.title}
                                      </div>
                                      <div className="text-[11px] text-slate-300 truncate mt-0.5">
                                        {course.uni} · <span className="text-slate-400">{course.country}</span>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-slate-400">
                                        <span className="text-white font-medium">{course.fees}</span>
                                        <span>·</span>
                                        <span className="text-emerald-400">{course.intake}</span>
                                        {getActiveCatalogBadges(course.badges)
                                          .slice(0, 3)
                                          .map((badge) => (
                                            <CatalogBadgePill key={badge.key} badge={badge} size="xs" />
                                          ))}
                                      </div>
                                    </div>
                                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover/item:text-brand-orange group-hover/item:translate-x-1 transition-all shrink-0 mt-2" />
                                  </button>
                                ))}
                              </div>
                              <div className="p-2.5 bg-slate-800/95 border-t border-slate-700/80 flex items-center justify-between text-[11px] text-slate-300 px-4">
                                <span>Click any program to review eligibility & intake</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsCourseFocused(false);
                                    setModalTitle("Matched University Courses");
                                    setShowResultsModal(true);
                                  }}
                                  className="text-brand-orange hover:text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  View all ({matchedCourses.length}) &rarr;
                                </button>
                              </div>
                            </>
                          ) : (
                            <div className="p-5 text-center space-y-3 bg-slate-900">
                              <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center mx-auto text-brand-orange border border-white/15">
                                <Compass className="w-5 h-5" />
                              </div>
                              <div>
                                <div className="text-sm font-bold text-white">
                                  No Verified Programs Matching &ldquo;{searchQuery}&rdquo;
                                </div>
                                <p className="text-xs text-slate-300 max-w-sm mx-auto mt-1 leading-relaxed">
                                  We couldn&rsquo;t find an exact program match under your current criteria{destination ? ` in ${destination}` : ''}{studyLevel ? ` (${studyLevel})` : ''}.
                                  Our certified advisors work directly with universities and can identify customized entry pathways or alternative programs for you.
                                </p>
                              </div>
                              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                                <Link
                                  href="/consultation"
                                  className="px-4 py-2 rounded-xl bg-brand-orange hover:bg-brand-orange-light text-white text-xs font-bold transition-all shadow-md inline-flex items-center gap-1.5"
                                  onClick={() => setIsCourseFocused(false)}
                                >
                                  <span>Speak with an Admissions Advisor</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchQuery("");
                                    setDestination("");
                                    setStudyLevel("");
                                    setIntakeFilter("");
                                    setIsCourseFocused(false);
                                  }}
                                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-semibold transition-all cursor-pointer"
                                >
                                  Clear Filters
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                        Study Level
                      </label>
                      <select
                        value={studyLevel}
                        onChange={(e) => setStudyLevel(e.target.value)}
                        className="w-full px-3 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white backdrop-blur-md font-medium"
                      >
                        <option value="" className="bg-slate-900 text-white">All Levels</option>
                        <option value="undergraduate" className="bg-slate-900 text-white">Undergraduate (Bachelor's)</option>
                        <option value="postgraduate" className="bg-slate-900 text-white">Postgraduate (Master's)</option>
                        <option value="phd" className="bg-slate-900 text-white">PhD / Doctorate</option>
                        <option value="foundation" className="bg-slate-900 text-white">Pre-Master's / Foundation</option>
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                        Destination
                      </label>
                      <div className="relative">
                        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/70 pointer-events-none" />
                        <select
                          value={destination}
                          onChange={(e) => setDestination(e.target.value)}
                          className="w-full pl-9 pr-3 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white backdrop-blur-md font-medium"
                        >
                          <option value="" className="bg-slate-900 text-white">Any Country</option>
                          <option value="UK" className="bg-slate-900 text-white">United Kingdom</option>
                          <option value="CA" className="bg-slate-900 text-white">Canada</option>
                          <option value="US" className="bg-slate-900 text-white">United States</option>
                          <option value="AU" className="bg-slate-900 text-white">Australia</option>
                          <option value="EU" className="bg-slate-900 text-white">Europe</option>
                          <option value="GH" className="bg-slate-900 text-white">Ghana</option>
                        </select>
                      </div>
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                        Intake
                      </label>
                      <select
                        value={intakeFilter}
                        onChange={(e) => setIntakeFilter(e.target.value)}
                        aria-label="Filter courses by intake"
                        className="w-full px-3 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white backdrop-blur-md font-medium"
                      >
                        <option value="" className="bg-slate-900 text-white">All Intakes</option>
                        {availableIntakeOptions.map((item) => (
                          <option key={item} value={item} className="bg-slate-900 text-white">
                            {item}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {renderHighlightsFilterBar()}

                  <div className="flex flex-col sm:flex-row items-center justify-between pt-2 gap-4">
                    <div className="text-xs text-white/90 flex items-center gap-1.5 font-medium">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      Accredited programs with Post-Study Work rights included
                    </div>
                    <button
                      type="submit"
                      className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-brand-orange text-white font-bold text-sm hover:bg-brand-orange-light transition-colors flex items-center justify-center gap-2 shadow-lg shadow-brand-orange/30 cursor-pointer"
                    >
                      Search Courses
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* 2. SCHOLARSHIPS TAB */}
              {activeTab === "scholarships" && (
                <form onSubmit={handleSearchSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                        Target Country
                      </label>
                      <select
                        value={destination}
                        onChange={(e) => setDestination(e.target.value)}
                        className="w-full px-3 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white backdrop-blur-md font-medium"
                      >
                        <option value="" className="bg-slate-900 text-white">All Destinations</option>
                        <option value="UK" className="bg-slate-900 text-white">United Kingdom (Chevening, Commonwealth)</option>
                        <option value="CA" className="bg-slate-900 text-white">Canada (Vanier, Institutional)</option>
                        <option value="US" className="bg-slate-900 text-white">United States (Fulbright, Merit)</option>
                        <option value="AU" className="bg-slate-900 text-white">Australia (Australia Awards, Research)</option>
                        <option value="EU" className="bg-slate-900 text-white">Europe (DAAD, Erasmus+)</option>
                        <option value="GH" className="bg-slate-900 text-white">Ghana (Institutional & Merit)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                        Degree Level
                      </label>
                      <select
                        value={studyLevel}
                        onChange={(e) => setStudyLevel(e.target.value)}
                        className="w-full px-3 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white backdrop-blur-md font-medium"
                      >
                        <option value="" className="bg-slate-900 text-white">Undergraduate & Postgraduate</option>
                        <option value="undergraduate" className="bg-slate-900 text-white">Undergraduate</option>
                        <option value="postgraduate" className="bg-slate-900 text-white">Master's / Postgraduate</option>
                        <option value="phd" className="bg-slate-900 text-white">PhD / Doctoral Fellowship</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                        Funding Coverage
                      </label>
                      <select
                        value={fundingType}
                        onChange={(e) => setFundingType(e.target.value)}
                        className="w-full px-3 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white backdrop-blur-md font-medium"
                      >
                        <option value="" className="bg-slate-900 text-white">Any Coverage</option>
                        <option value="full" className="bg-slate-900 text-white">100% Full Tuition + Living Stipend</option>
                        <option value="partial" className="bg-slate-900 text-white">50% - 75% Tuition Discount</option>
                        <option value="grant" className="bg-slate-900 text-white">Fixed Grants (£5,000 - £10,000)</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between pt-2 gap-4">
                    <div className="text-xs text-white/90 font-medium">
                      Guidance on scholarships for Ghanaian students
                    </div>
                    <button
                      type="submit"
                      className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-brand-orange text-white font-bold text-sm hover:bg-brand-orange-light transition-colors flex items-center justify-center gap-2 shadow-lg shadow-brand-orange/30 cursor-pointer"
                    >
                      Find Scholarships
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* 3. UNIVERSITIES TAB */}
              {activeTab === "universities" && (
                <form onSubmit={handleSearchSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="md:col-span-2 relative z-40" ref={uniSearchRef}>
                      <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                        Search by University, City, or Intake
                      </label>
                      <div className="relative">
                        <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/70 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="e.g. Oxford, Toronto, September 2027..."
                          className="w-full pl-10 pr-10 py-3 bg-slate-900 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white placeholder:text-white/60 caret-white selection:bg-brand-orange font-medium"
                          value={searchQuery}
                          onFocus={() => {
                            setIsUniFocused(true);
                            if (uniSearchRef.current) {
                              uniSearchRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
                            }
                          }}
                          onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setIsUniFocused(true);
                          }}
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery("");
                              setIsUniFocused(false);
                            }}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/60 hover:text-white transition-colors cursor-pointer"
                            aria-label="Clear university search"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Real-time Autocomplete / Related Suggestions Dropdown for Universities */}
                      {isUniFocused && searchQuery.trim().length > 0 && (
                        <div className="absolute left-0 right-0 top-full mt-2.5 z-[100] bg-slate-900 border-2 border-brand-orange/60 rounded-2xl shadow-[0_25px_60px_-10px_rgba(0,0,0,0.95)] overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                          {matchedUniversities.length > 0 ? (
                            <>
                              <div className="px-4 py-2.5 bg-slate-800 border-b border-slate-700/80 flex items-center justify-between text-xs text-slate-200">
                                <span>Institutions matching <strong className="text-white font-semibold">&ldquo;{searchQuery}&rdquo;</strong></span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-orange/20 text-brand-orange border border-brand-orange/30">
                                  {matchedUniversities.length} Found
                                </span>
                              </div>
                              <div className="max-h-[55vh] sm:max-h-72 overflow-y-auto divide-y divide-slate-800 overscroll-contain touch-pan-y bg-slate-900">
                                {matchedUniversities.slice(0, 6).map((uni, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => {
                                      setSearchQuery(uni.name);
                                      setIsUniFocused(false);
                                      setModalTitle("University Profile: " + uni.name);
                                      setShowResultsModal(true);
                                    }}
                                    className="w-full text-left p-3.5 hover:bg-slate-800 transition-colors flex items-start gap-3 group/item cursor-pointer"
                                  >
                                    <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0 mt-0.5 group-hover/item:scale-110 transition-transform">
                                      <Building2 className="w-4 h-4" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="text-xs sm:text-sm font-bold text-white group-hover/item:text-brand-orange transition-colors truncate">
                                          {uni.name}
                                        </span>
                                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 border border-amber-400/30 shrink-0">
                                          {uni.ranking}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-slate-300 truncate mt-0.5">
                                        {uni.location}
                                      </div>
                                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] text-slate-400">
                                        <span className="text-slate-300">Popular: {uni.popularCourses.slice(0, 2).join(", ")}</span>
                                        <span>·</span>
                                        <span className="text-white font-medium">{uni.fees}</span>
                                        {uni.intake && (
                                          <>
                                            <span>·</span>
                                            <span className="text-emerald-400 font-medium">{uni.intake}</span>
                                          </>
                                        )}
                                        {uni.successChance && (
                                          <>
                                            <span>·</span>
                                            <span className="text-amber-300 font-semibold">
                                              Chance: {uni.successChance}
                                            </span>
                                          </>
                                        )}
                                      </div>
                                      {getActiveCatalogBadges(uni.badges).length > 0 && (
                                        <div className="flex flex-wrap items-center gap-1 mt-1.5">
                                          {getActiveCatalogBadges(uni.badges)
                                            .slice(0, 3)
                                            .map((badge) => (
                                              <CatalogBadgePill key={badge.key} badge={badge} size="xs" />
                                            ))}
                                        </div>
                                      )}
                                    </div>
                                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover/item:text-brand-orange group-hover/item:translate-x-1 transition-all shrink-0 mt-2" />
                                  </button>
                                ))}
                              </div>
                              <div className="p-2.5 bg-slate-800/95 border-t border-slate-700/80 flex items-center justify-between text-[11px] text-slate-300 px-4">
                                <span>Click to view admissions criteria & tuition details</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsUniFocused(false);
                                    setModalTitle("Matched Partner Universities");
                                    setShowResultsModal(true);
                                  }}
                                  className="text-brand-orange hover:text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  View all ({matchedUniversities.length}) &rarr;
                                </button>
                              </div>
                            </>
                          ) : (
                            <div className="p-5 text-center space-y-3 bg-slate-900">
                              <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center mx-auto text-brand-orange border border-white/15">
                                <Building2 className="w-5 h-5" />
                              </div>
                              <div>
                                <div className="text-sm font-bold text-white">
                                  No Partner Universities Matching &ldquo;{searchQuery}&rdquo;
                                </div>
                                <p className="text-xs text-slate-300 max-w-sm mx-auto mt-1 leading-relaxed">
                                  We couldn&rsquo;t find an institution matching this name or city{destination ? ` in ${destination}` : ''}.
                                  Our admissions advisors guide students toward universities. Contact our team for personalized advisory support.
                                </p>
                              </div>
                              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                                <Link
                                  href="/consultation"
                                  className="px-4 py-2 rounded-xl bg-brand-orange hover:bg-brand-orange-light text-white text-xs font-bold transition-all shadow-md inline-flex items-center gap-1.5"
                                  onClick={() => setIsUniFocused(false)}
                                >
                                  <span>Request University Evaluation</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchQuery("");
                                    setDestination("");
                                    setIntakeFilter("");
                                    setIsUniFocused(false);
                                  }}
                                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-semibold transition-all cursor-pointer"
                                >
                                  Clear Filters
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                        Country
                      </label>
                      <select
                        value={destination}
                        onChange={(e) => setDestination(e.target.value)}
                        className="w-full px-3 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white backdrop-blur-md font-medium"
                      >
                        <option value="" className="bg-slate-900 text-white">Worldwide</option>
                        <option value="UK" className="bg-slate-900 text-white">United Kingdom</option>
                        <option value="CA" className="bg-slate-900 text-white">Canada</option>
                        <option value="US" className="bg-slate-900 text-white">United States</option>
                        <option value="AU" className="bg-slate-900 text-white">Australia</option>
                        <option value="EU" className="bg-slate-900 text-white">Europe</option>
                        <option value="GH" className="bg-slate-900 text-white">Ghana</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                        Available Intake
                      </label>
                      <select
                        value={intakeFilter}
                        onChange={(e) => setIntakeFilter(e.target.value)}
                        aria-label="Filter universities by intake"
                        className="w-full px-3 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white backdrop-blur-md font-medium"
                      >
                        <option value="" className="bg-slate-900 text-white">All Intakes</option>
                        {availableIntakeOptions.map((item) => (
                          <option key={item} value={item} className="bg-slate-900 text-white">
                            {item}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {renderHighlightsFilterBar()}

                  <div className="flex flex-col sm:flex-row items-center justify-between pt-2 gap-4">
                    <div className="text-xs text-white/90 font-medium">
                      Support applying to leading universities in the UK and Canada
                    </div>
                    <button
                      type="submit"
                      className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-brand-orange text-white font-bold text-sm hover:bg-brand-orange-light transition-colors flex items-center justify-center gap-2 shadow-lg shadow-brand-orange/30 cursor-pointer"
                    >
                      Explore Universities
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* 4. EVENTS TAB */}
              {activeTab === "events" && (
                <div className="space-y-4">
                  {!eventsLoaded ? (
                    <div className="p-8 text-center rounded-2xl bg-white/10 border border-white/15 text-xs text-white/80">
                      Loading upcoming events...
                    </div>
                  ) : events.length === 0 ? (
                    <div className="p-8 text-center rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md space-y-3">
                      <Calendar className="w-8 h-8 text-brand-orange mx-auto" />
                      <p className="text-sm font-bold text-white">
                        No upcoming events right now — check back soon
                      </p>
                      <div>
                        <Link
                          href="/consultation"
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-orange hover:bg-brand-orange-light text-white text-xs font-bold transition-colors shadow-md"
                        >
                          <span>Book Free Consultation</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {events.slice(0, 3).map((evt) => {
                        const isFull = evt.seatsLeft <= 0;
                        return (
                          <div
                            key={evt.id}
                            className="bg-white/10 p-4 rounded-2xl border border-white/15 flex flex-col justify-between backdrop-blur-md"
                          >
                            <div>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider bg-brand-orange/20 text-white border border-brand-orange/30">
                                {evt.format} · {evt.location}
                              </span>
                              <h4 className="font-bold text-white text-sm mt-2 mb-1 line-clamp-2">
                                {evt.title}
                              </h4>
                              <p className="text-xs text-white/90 flex items-center gap-1 mb-2 font-medium">
                                <Clock className="w-3.5 h-3.5 text-brand-orange shrink-0" />{" "}
                                {formatEventDate(evt.eventDate)} ·{" "}
                                {formatEventTime12h(evt.startTime)} –{" "}
                                {formatEventTime12h(evt.endTime)}
                              </p>
                              <p className="text-xs text-white/80 line-clamp-2">
                                {evt.description}
                              </p>
                            </div>
                            <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between">
                              <span
                                className={`text-[11px] font-semibold ${
                                  isFull ? "text-rose-300" : "text-emerald-400"
                                }`}
                              >
                                {isFull ? "Full" : `${evt.seatsLeft} seats left`}
                              </span>
                              <button
                                type="button"
                                disabled={isFull}
                                onClick={() => setSelectedEventForReg(evt)}
                                className="text-xs font-bold text-white hover:text-brand-orange transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {isFull ? "Full" : evt.buttonText || "Register Free"} &rarr;
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="text-center pt-2">
                    <Link
                      href="/events"
                      className="text-xs font-bold text-white hover:text-brand-orange underline cursor-pointer inline-flex items-center gap-1"
                    >
                      View Full Event Calendar &rarr;
                    </Link>
                  </div>
                </div>
              )}

              {/* 5. GUIDE ME WIZARD TAB */}
              {activeTab === "guide" && (
                <div>
                  {!guideSubmitted ? (
                    <form onSubmit={handleGuideSubmit} className="space-y-4">
                      {guideStep === 1 && (
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-white">Step 1 of 2: Your Academic Profile</h3>
                            <span className="text-xs text-white/80 font-medium">Quick 2-minute matching</span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                                Current Education Level
                              </label>
                              <select
                                value={guideData.currentLevel}
                                onChange={(e) => setGuideData({ ...guideData, currentLevel: e.target.value })}
                                className="w-full px-3 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white backdrop-blur-md font-medium"
                              >
                                <option value="" className="bg-slate-900 text-white">Select Current Education</option>
                                <option value="WASSCE / High School" className="bg-slate-900 text-white">WASSCE / High School Graduate</option>
                                <option value="Bachelor's Degree" className="bg-slate-900 text-white">Bachelor's Degree Holder</option>
                                <option value="HND / Diploma" className="bg-slate-900 text-white">HND / Diploma Holder</option>
                                <option value="Master's Degree" className="bg-slate-900 text-white">Master's Degree Holder</option>
                                <option value="Working Professional" className="bg-slate-900 text-white">Working Professional</option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                                Desired Field of Study
                              </label>
                              <select
                                value={guideData.desiredField}
                                onChange={(e) => setGuideData({ ...guideData, desiredField: e.target.value })}
                                className="w-full px-3 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white backdrop-blur-md font-medium"
                              >
                                <option value="" className="bg-slate-900 text-white">Select Desired Field</option>
                                <option value="Computer Science & IT" className="bg-slate-900 text-white">Computer Science & IT / AI</option>
                                <option value="Nursing & Public Health" className="bg-slate-900 text-white">Nursing & Public Health</option>
                                <option value="Business Administration & MBA" className="bg-slate-900 text-white">Business Administration & MBA</option>
                                <option value="Engineering & Architecture" className="bg-slate-900 text-white">Engineering & Architecture</option>
                                <option value="Law & International Relations" className="bg-slate-900 text-white">Law & International Relations</option>
                                <option value="Data Analytics & Finance" className="bg-slate-900 text-white">Data Analytics & Finance</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                                Preferred Country
                              </label>
                              <select
                                value={guideData.targetCountry}
                                onChange={(e) => setGuideData({ ...guideData, targetCountry: e.target.value })}
                                className="w-full px-3 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white backdrop-blur-md font-medium"
                              >
                                <option value="" className="bg-slate-900 text-white">Select Preferred Country</option>
                                <option value="United Kingdom" className="bg-slate-900 text-white">United Kingdom</option>
                                <option value="Canada" className="bg-slate-900 text-white">Canada</option>
                                <option value="United States" className="bg-slate-900 text-white">United States</option>
                                <option value="Australia" className="bg-slate-900 text-white">Australia</option>
                                <option value="Europe" className="bg-slate-900 text-white">Europe (Germany / Ireland / Netherlands / France)</option>
                                <option value="Ghana" className="bg-slate-900 text-white">Ghana</option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                                Estimated Annual Budget
                              </label>
                              <select
                                value={guideData.budget}
                                onChange={(e) => setGuideData({ ...guideData, budget: e.target.value })}
                                className="w-full px-3 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white backdrop-blur-md font-medium"
                              >
                                <option value="" className="bg-slate-900 text-white">Select Budget</option>
                                <option value="Under $15,000 / year" className="bg-slate-900 text-white">Under $15,000 / year (Seeking Affordable/Grants)</option>
                                <option value="$15,000 - $25,000 / year" className="bg-slate-900 text-white">$15,000 - $25,000 / year</option>
                                <option value="$25,000 - $40,000 / year" className="bg-slate-900 text-white">$25,000 - $40,000 / year</option>
                                <option value="$40,000+ / year" className="bg-slate-900 text-white">$40,000+ / year (Tier 1 Global)</option>
                              </select>
                            </div>
                          </div>

                          <div className="flex justify-end pt-2">
                            <button
                              type="button"
                              onClick={() => setGuideStep(2)}
                              className="px-6 py-3 rounded-xl bg-brand-orange text-white font-bold text-sm hover:bg-brand-orange-light transition-colors flex items-center gap-2 cursor-pointer shadow-lg shadow-brand-orange/30"
                            >
                              Next: Contact for Shortlist &rarr;
                            </button>
                          </div>
                        </div>
                      )}

                      {guideStep === 2 && (
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-white">Step 2 of 2: Where Should We Send Your Matched List?</h3>
                            <button
                              type="button"
                              onClick={() => setGuideStep(1)}
                              className="text-xs text-brand-orange hover:text-white underline font-semibold cursor-pointer"
                            >
                              &larr; Back to Step 1
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                              <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                                Full Name
                              </label>
                              <input
                                type="text"
                                required
                                placeholder="Kwame Mensah"
                                value={guideData.fullName}
                                onChange={(e) => setGuideData({ ...guideData, fullName: e.target.value })}
                                className="w-full px-3.5 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white placeholder:text-white/60 caret-white selection:bg-brand-orange backdrop-blur-md font-medium"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                                Email Address
                              </label>
                              <input
                                type="email"
                                required
                                placeholder="kwame@example.com"
                                value={guideData.email}
                                onChange={(e) => setGuideData({ ...guideData, email: e.target.value })}
                                className="w-full px-3.5 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white placeholder:text-white/60 caret-white selection:bg-brand-orange backdrop-blur-md font-medium"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5 drop-shadow-sm">
                                WhatsApp / Phone
                              </label>
                              <input
                                type="tel"
                                required
                                placeholder="+233 55 205 4174"
                                value={guideData.phone}
                                onChange={(e) => setGuideData({ ...guideData, phone: e.target.value })}
                                className="w-full px-3.5 py-3 bg-slate-900/90 border border-white/20 rounded-xl text-sm focus:outline-none focus:border-brand-orange !text-white placeholder:text-white/60 caret-white selection:bg-brand-orange backdrop-blur-md font-medium"
                              />
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row items-center justify-between pt-2 gap-4">
                            <div className="text-xs text-white/90 font-medium">
                              Matched with {guideData.targetCountry || "global"} options in {guideData.desiredField || "your chosen field"}
                            </div>
                            <button
                              type="submit"
                              className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-brand-orange text-white font-bold text-sm hover:bg-brand-orange-light transition-colors flex items-center justify-center gap-2 shadow-lg shadow-brand-orange/30 cursor-pointer"
                            >
                              View My Matched Programs
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </form>
                  ) : (
                    <div className="text-center py-6 space-y-4">
                      <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
                        <CheckCircle2 className="w-8 h-8" />
                      </div>
                      <h3 className="text-xl font-bold text-white">Your Tailored University Shortlist is Ready!</h3>
                      <p className="text-sm text-white/90 max-w-md mx-auto">
                        Based on your background ({guideData.currentLevel || "High School/Degree"}), interest in <strong>{guideData.desiredField || "Higher Education"}</strong> in <strong>{guideData.targetCountry || "Abroad"}</strong>, our counsellors have generated recommended programs.
                      </p>
                      <div className="pt-2 flex flex-col sm:flex-row justify-center gap-3">
                        <Link
                          href="/portal"
                          className="px-6 py-3 rounded-xl bg-brand-orange text-white font-bold text-sm hover:bg-brand-orange-light transition-colors shadow-lg shadow-brand-orange/30"
                        >
                          Open Student Portal &rarr;
                        </Link>
                        <Link
                          href="/consultation"
                          className="px-6 py-3 rounded-xl bg-white/10 border border-white/20 text-white font-bold text-sm hover:bg-white/20 transition-colors backdrop-blur-md"
                        >
                          Book Advisor Session
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              )}

            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* LIVE SEARCH & FILTER RESULTS MODAL */}
      {/* ========================================================================= */}
      {showResultsModal && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-slate-900 text-white rounded-2xl sm:rounded-3xl max-w-3xl w-full max-h-[90dvh] overflow-y-auto p-4 sm:p-6 md:p-8 shadow-2xl border border-white/15">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10 mb-6">
              <div className="space-y-2">
                <h3 className="text-xl font-bold text-white mt-0.5">{modalTitle}</h3>
                {selectedHighlights.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-400 font-medium">Filtered by:</span>
                    {selectedHighlights.map((key) => {
                      const badge = CATALOG_BADGES.find((b) => b.key === key);
                      if (!badge) return null;
                      return (
                        <button
                          key={badge.key}
                          type="button"
                          onClick={() => toggleHighlight(badge.key)}
                          className="inline-flex items-center gap-1 group cursor-pointer"
                          title={`Remove ${badge.label} filter`}
                        >
                          <CatalogBadgePill badge={badge} size="xs" />
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setSelectedHighlights([])}
                      className="text-[11px] font-semibold text-rose-300 hover:text-white ml-1 cursor-pointer"
                    >
                      Clear all
                    </button>
                  </div>
                )}
              </div>
              <button
                onClick={() => setShowResultsModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* List based on active tab */}
            {activeTab === "courses" && (
              <div className="space-y-4">
                {matchedCourses.length === 0 ? (
                  <div className="p-8 text-center bg-white/5 rounded-2xl border border-white/10 text-slate-300 text-xs">
                    No courses matched your specific filters. Try searching by subject or choosing "All Destinations".
                  </div>
                ) : (
                  matchedCourses.map((course, idx) => (
                    <div key={idx} className="p-4 rounded-2xl bg-white/5 border border-white/10 hover:border-brand-orange/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-brand-orange uppercase">
                          <span>{course.country}</span>
                          <span>·</span>
                          <span>{course.duration}</span>
                          <span>·</span>
                          <span className="text-emerald-400">{course.intake}</span>
                        </div>
                        <h4 className="text-base font-bold text-white mt-1">{course.title}</h4>
                        <div className="text-xs text-slate-300 mt-0.5">{course.uni} · <span className="font-semibold text-white">{course.fees}</span></div>
                        {getActiveCatalogBadges(course.badges).length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-2">
                            {getActiveCatalogBadges(course.badges).map((badge) => (
                              <CatalogBadgePill key={badge.key} badge={badge} size="xs" />
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Link
                          href="/signup"
                          className="px-4 py-2 rounded-xl bg-brand-orange text-white text-xs font-bold hover:bg-brand-orange-light transition-colors whitespace-nowrap shadow-sm"
                        >
                          Apply Now
                        </Link>
                        <Link
                          href="/consultation"
                          className="px-4 py-2 rounded-xl border border-white/20 text-white text-xs font-semibold hover:bg-white/10 transition-colors whitespace-nowrap"
                        >
                          Enquire
                        </Link>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === "scholarships" && (
              <div className="space-y-4">
                {matchedScholarships.length === 0 ? (
                  <div className="p-8 text-center bg-white/5 rounded-2xl border border-white/10 text-slate-300 text-xs">
                    No verified scholarship schemes found for this destination. Contact our counsellors for tailored funding opportunities.
                  </div>
                ) : (
                  matchedScholarships.map((sch, idx) => (
                    <div key={idx} className="p-4 rounded-2xl bg-white/5 border border-white/10 hover:border-brand-orange/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-brand-orange uppercase">
                          <Award className="w-3.5 h-3.5" />
                          <span>{sch.coverage}</span>
                          <span>·</span>
                          <span>{sch.country}</span>
                        </div>
                        <h4 className="text-base font-bold text-white mt-1">{sch.title}</h4>
                        <div className="text-xs text-slate-300 mt-0.5">
                          {sch.university} · Deadline: <span className="font-semibold text-rose-400">{sch.deadline}</span>
                        </div>
                        {getActiveCatalogBadges(sch.badges).length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-2">
                            {getActiveCatalogBadges(sch.badges)
                              .slice(0, 4)
                              .map((badge) => (
                                <CatalogBadgePill key={badge.key} badge={badge} size="xs" />
                              ))}
                          </div>
                        )}
                      </div>
                      <Link
                        href="/consultation"
                        className="px-4 py-2.5 rounded-xl bg-brand-orange text-white text-xs font-bold hover:bg-brand-orange-light transition-colors whitespace-nowrap text-center"
                      >
                        Check Eligibility
                      </Link>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === "universities" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {matchedUniversities.length === 0 ? (
                  <div className="col-span-2 p-8 text-center bg-white/5 rounded-2xl border border-white/10 text-slate-300 text-xs">
                    No partner universities matched your query. Contact us to enquire about additional global partnerships.
                  </div>
                ) : (
                  matchedUniversities.map((uni, idx) => (
                    <div key={idx} className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-brand-orange uppercase">{uni.country}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/30">{uni.ranking}</span>
                        </div>
                        <h4 className="text-base font-bold text-white mt-2">{uni.name}</h4>
                        <p className="text-xs text-slate-300">{uni.location}</p>
                        <div className="mt-2 text-xs text-slate-400">
                          <strong className="text-slate-200">Key faculties:</strong> {uni.popularCourses.join(", ")}
                        </div>
                        {uni.intake && (
                          <div className="mt-1.5 text-xs text-slate-300">
                            <strong className="text-slate-200">Available Intakes:</strong>{" "}
                            <span className="text-emerald-400 font-semibold">{uni.intake}</span>
                          </div>
                        )}
                        {uni.successChance && (
                          <div className="mt-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2">
                            <p className="text-xs font-semibold text-amber-300">
                              Estimated success chance: {uni.successChance}
                            </p>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              Based on Dellics&apos; assessment of typical applicants. Not a guarantee.
                            </p>
                          </div>
                        )}

                        {/* Unified Badges from @dellics/config */}
                        {getActiveCatalogBadges(uni.badges).length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-2.5">
                            {getActiveCatalogBadges(uni.badges).map((badge) => (
                              <CatalogBadgePill key={badge.key} badge={badge} size="xs" />
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between">
                        <span className="text-xs font-bold text-brand-orange">{uni.fees}</span>
                        <Link
                          href="/consultation"
                          className="text-xs font-bold text-white hover:text-brand-orange transition-colors"
                        >
                          Book Placement &rarr;
                        </Link>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === "events" && (
              <div className="space-y-4">
                {events.length === 0 ? (
                  <div className="p-8 text-center bg-white/5 rounded-2xl border border-white/10 space-y-3">
                    <p className="text-sm font-semibold text-white">
                      No upcoming events right now — check back soon
                    </p>
                    <Link
                      href="/consultation"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-orange text-white text-xs font-bold hover:bg-brand-orange-light transition-colors"
                    >
                      Book Free Consultation
                    </Link>
                  </div>
                ) : (
                  events.map((evt) => {
                    const isFull = evt.seatsLeft <= 0;
                    return (
                      <div
                        key={evt.id}
                        className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div>
                          <span className="text-[11px] font-bold text-brand-orange uppercase">
                            {evt.format} · {evt.location} · {formatEventDate(evt.eventDate)}
                          </span>
                          <h4 className="text-base font-bold text-white mt-1">{evt.title}</h4>
                          <p className="text-xs text-slate-300 mt-1">{evt.description}</p>
                        </div>
                        <button
                          type="button"
                          disabled={isFull}
                          onClick={() => {
                            setShowResultsModal(false);
                            setSelectedEventForReg(evt);
                          }}
                          className="px-5 py-2.5 rounded-xl bg-brand-orange text-white text-xs font-bold hover:bg-brand-orange-light transition-colors whitespace-nowrap text-center shadow-sm cursor-pointer disabled:opacity-50"
                        >
                          {isFull ? "Event Full" : evt.buttonText || "Register Free"}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            <div className="mt-8 pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
              <span className="text-xs text-slate-400">Need personal guidance from an assigned counsellor?</span>
              <div className="flex gap-2">
                <Link
                  href="/consultation"
                  className="px-5 py-2.5 rounded-xl bg-brand-orange text-white text-xs font-bold hover:bg-brand-orange-light transition-colors"
                >
                  Book 1-on-1 Consultation
                </Link>
                <button
                  onClick={() => setShowResultsModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-white/20 text-xs font-semibold text-slate-300 hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      <EventRegistrationModal
        event={selectedEventForReg}
        onClose={() => setSelectedEventForReg(null)}
        onRegistered={(eventId, seatsLeft) => {
          setEvents((prev) =>
            prev.map((evt) =>
              evt.id === eventId
                ? { ...evt, seatsLeft, seatsTaken: Math.max(0, evt.totalSeats - seatsLeft) }
                : evt
            )
          );
        }}
      />
    </section>
  );
}
