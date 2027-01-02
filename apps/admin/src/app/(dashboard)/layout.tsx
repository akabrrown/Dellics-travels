"use client";

import React, { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  CalendarCheck,
  Users,
  Package,
  Tag,
  Smartphone,
  RotateCcw,
  Headphones,
  Star,
  CreditCard,
  Activity,
  BarChart3,
  ShieldCheck,
  FileText,
  Sliders,
  Search,
  Bell,
  LogOut,
  Target,
  Lock,
  GraduationCap,
  Calendar,
  BookOpen,
  Award,
  FolderOpen,
  Plane,
  Receipt,
  Handshake,
  Menu,
  X,
  Video,
  Briefcase,
} from "lucide-react";
import { adminApi } from "@/lib/api";
import { useRole } from "@/lib/roles";
import { isAuthenticated, getAdminSession, clearAdminSession, AdminUserSession } from "@/lib/auth";
import { BackendStatusBanner } from "@/components/backend-status-banner";
import { ADMIN_CONFIG } from "@/lib/config";
import { Sparkles } from "lucide-react";


interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: string;
  badge?: string;
  badgeColor?: string;
}

interface NavGroup {
  group: string;
  items: NavItem[];
}

function SidebarNavList({
  filteredNavGroups,
  pathname,
}: {
  filteredNavGroups: NavGroup[];
  pathname: string;
}) {
  const searchParams = useSearchParams();
  const currentTab = searchParams?.get("tab");

  const isItemActive = (href: string) => {
    if (href === "/") return pathname === "/";
    const [hrefPath, hrefQuery] = href.split("?");
    if (hrefQuery) {
      const targetTab = new URLSearchParams(hrefQuery).get("tab");
      return pathname === hrefPath && currentTab === targetTab;
    }
    if (hrefPath === "/consultant") {
      return pathname === "/consultant" && (!currentTab || currentTab === "crm");
    }
    return pathname.startsWith(hrefPath);
  };

  return (
    <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5 scrollbar-thin scrollbar-thumb-white/10">
      {filteredNavGroups.map((group) => (
        <div key={group.group}>
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            {group.group}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isItemActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all duration-150 ${
                      active
                        ? "bg-white/15 text-white shadow-sm border border-white/10"
                        : "text-slate-300 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`size-4 shrink-0 ${
                          active ? "text-[#F4740D]" : "text-slate-400"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                    {item.badge && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${item.badgeColor}`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

interface SidebarCounts {
  heldBookings: number;
  pendingRefunds: number;
  openInquiries: number;
  activeEsims: number;
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [authChecked, setAuthChecked] = useState(false);
  const [session, setSession] = useState<AdminUserSession | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [counts, setCounts] = useState<SidebarCounts>({
    heldBookings: 0,
    pendingRefunds: 0,
    openInquiries: 0,
    activeEsims: 0,
  });
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [myAttendance, setMyAttendance] = useState<any>(null);
  const [clockBusy, setClockBusy] = useState(false);
  const [showClockPrompt, setShowClockPrompt] = useState(false);

  const { activeRole, checkPermission, roleLoaded } = useRole();

  // 1. Enforce Authentication Gate (server-backed session only, no localStorage bypass)
  useEffect(() => {
    const checkAuth = () => {
      if (!isAuthenticated()) {
        router.push("/login");
        return;
      }
      setSession(getAdminSession());
      setAuthChecked(true);
    };

    checkAuth();
    setMobileNavOpen(false);
    window.addEventListener("dellics_auth_changed", checkAuth);
    return () => {
      window.removeEventListener("dellics_auth_changed", checkAuth);
    };
  }, [router, pathname]);

  // 2. Fetch Live Sidebar Operational Metrics
  useEffect(() => {
    if (!authChecked) return;

    const fetchSidebarMetrics = async () => {
      try {
        const [overviewRes, refundsRes, inquiriesRes, esimRes, notifRes, attRes] = await Promise.allSettled([
          adminApi.get<{ data: { counts: { held: number } } }>("/booking/admin/overview"),
          adminApi.get<{ data: any[] }>("/booking/admin/refunds"),
          adminApi.get<{ data: { total: number } }>("/inquiries/stats"),
          adminApi.get<{ data: any[] }>("/esim/admin/orders"),
          adminApi.get<{ data: any[]; unreadCount?: number }>("/crm/notifications"),
          adminApi.get<{ data: any }>("/hr/me/attendance"),
        ]);

        if (attRes.status === "fulfilled" && attRes.value?.data) {
          const att = attRes.value.data;
          setMyAttendance(att);
          if (att.employeeLinked && !att.todayRecord?.clock_in_at && att.isWorkingDay && !att.isHoliday && !att.isOnLeave) {
            const promptKey = `dellics_clock_prompt_${att.todayDate}`;
            if (typeof window !== "undefined" && !sessionStorage.getItem(promptKey)) {
              sessionStorage.setItem(promptKey, "1");
              setShowClockPrompt(true);
            }
          }
        }

        if (notifRes.status === "fulfilled" && notifRes.value) {
          setNotifications(Array.isArray(notifRes.value.data) ? notifRes.value.data : []);
          setUnreadNotifs(Number(notifRes.value.unreadCount || 0));
        }

        const held = overviewRes.status === "fulfilled" && overviewRes.value?.data?.counts?.held ? overviewRes.value.data.counts.held : 0;
        const refunds = refundsRes.status === "fulfilled" && Array.isArray(refundsRes.value?.data) ? refundsRes.value.data.length : 0;
        const inquiries = inquiriesRes.status === "fulfilled" && inquiriesRes.value?.data?.total ? inquiriesRes.value.data.total : 0;
        const esims = esimRes.status === "fulfilled" && Array.isArray(esimRes.value?.data) ? esimRes.value.data.length : 0;

        setCounts({
          heldBookings: held,
          pendingRefunds: refunds,
          openInquiries: inquiries,
          activeEsims: esims,
        });
      } catch {
        // Silently preserve clean fallback states
      }
    };

    fetchSidebarMetrics();

    const handleRefresh = () => {
      fetchSidebarMetrics();
    };
    window.addEventListener("dellics:refresh-data", handleRefresh);
    return () => {
      window.removeEventListener("dellics:refresh-data", handleRefresh);
    };
  }, [pathname, authChecked]);

  const navGroups: NavGroup[] = [
    {
      group: "Dellics Consult",
      items: [
        { label: "Consultant CRM", href: "/consultant", icon: FileText, permission: "consult.students.view" },
        { label: "Consultations", href: "/consultant?tab=consultations", icon: Headphones, permission: "consult.consultations.view" },
        { label: "Consultants Roster", href: "/consultant?tab=roster", icon: Users, permission: "consult.consultants.manage" },
        { label: "Tests Coordination", href: "/consultant?tab=tests", icon: Target, permission: "consult.applications.update" },
        { label: "Document Verification", href: "/consultant?tab=docs", icon: FolderOpen, permission: "consult.students.view" },
        { label: "Visa Pipeline", href: "/consultant?tab=visa", icon: Plane, permission: "consult.applications.update" },
        { label: "University Catalog", href: "/consultant?tab=catalog", icon: GraduationCap, permission: "consult.catalog.manage" },
        { label: "Events", href: "/consultant?tab=events", icon: Calendar, permission: "consult.events.manage" },
        { label: "Webinars", href: "/consultant?tab=webinars", icon: Video, permission: "consult.webinars.view" },
        { label: "Past Questions", href: "/consultant?tab=past_questions", icon: BookOpen, permission: "consult.past_questions.manage" },
        { label: "Claims & Official Partners", href: "/consultant?tab=claims_partners", icon: Award, permission: "consult.claims_partners.manage" },
      ],
    },
    {
      group: "Core",
      items: [
        { label: "Dashboard", href: "/", icon: LayoutDashboard, permission: "dashboard.view" },
        {
          label: "Bookings",
          href: "/bookings",
          icon: CalendarCheck,
          permission: "bookings.view",
          badge: counts.heldBookings > 0 ? `${counts.heldBookings} held` : undefined,
          badgeColor: "bg-amber-100 text-amber-800",
        },
        { label: "Customer CRM", href: "/travelers", icon: Users, permission: "travelers.view" },
        { label: "Enquiry Pipeline", href: "/enquiries", icon: Target, permission: "crm.enquiries.view" },
        { label: "Tour Packages", href: "/tour-packages", icon: Package, permission: "crm.packages.view" },
        { label: "Lead Pipeline", href: "/travelers/pipeline", icon: Target, permission: "travelers.view" },
        { label: "Visa Pipeline", href: "/travelers/visa-pipeline", icon: FileText, permission: "visa.view" },
      ],
    },
    {
      group: "Content & Commerce",
      items: [
        { label: "Destinations & Packages", href: "/content", icon: Package, permission: "content.view" },
        { label: "Promotions & Deals", href: "/promotions", icon: Tag, permission: "promotions.manage" },
        {
          label: "eSIM Orders",
          href: "/esims",
          icon: Smartphone,
          permission: "esims.view",
          badge: counts.activeEsims > 0 ? `${counts.activeEsims}` : undefined,
          badgeColor: "bg-blue-100 text-blue-800",
        },
        { label: "Travel Partners", href: "/partners", icon: Handshake, permission: "partners.view" },
      ],
    },
    {
      group: "Operations & Support",
      items: [
        {
          label: "Refund Queue",
          href: "/refunds",
          icon: RotateCcw,
          permission: "refunds.view",
          badge: counts.pendingRefunds > 0 ? `${counts.pendingRefunds} pending` : undefined,
          badgeColor: "bg-rose-100 text-rose-800",
        },
        {
          label: "Support Tickets",
          href: "/support",
          icon: Headphones,
          permission: "support.view",
          badge: counts.openInquiries > 0 ? `${counts.openInquiries} open` : undefined,
          badgeColor: "bg-blue-100 text-blue-800",
        },
        { label: "Reviews Moderation", href: "/reviews", icon: Star, permission: "reviews.manage" },
      ],
    },
    {
      group: "Finance & System",
      items: [
        { label: "Finance & Reconciliation", href: "/finance", icon: CreditCard, permission: "finance.view" },
        { label: "Sales & Profit", href: "/sales", icon: BarChart3, permission: "sales.view" },
        { label: "Invoices", href: "/invoices", icon: Receipt, permission: "invoices.view" },
        {
          label: "Supplier Health",
          href: "/health",
          icon: Activity,
          permission: "health.view",
          badge: "All Online",
          badgeColor: "bg-emerald-100 text-emerald-800",
        },
        { label: "Analytics & Reports", href: "/analytics", icon: BarChart3, permission: "analytics.view" },
      ],
    },
    {
      group: "Administration",
      items: [
        { label: "People & HR", href: "/hr", icon: Briefcase, permission: "" },
        { label: "Membership & Rewards", href: "/membership", icon: ShieldCheck, permission: "membership.manage" },
        { label: "Roles & Team", href: "/team", icon: Users, permission: "team.view" },
        { label: "Audit Log", href: "/audit", icon: FileText, permission: "audit.view" },
        { label: "Account Security", href: "/account", icon: Lock, permission: "", badge: undefined, badgeColor: undefined },
        { label: "Settings", href: "/settings", icon: Sliders, permission: "settings.manage" },
      ],
    },
  ];

  // Filter navigation groups based strictly on active role permissions
  const filteredNavGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || checkPermission(item.permission)),
    }))
    .filter((group) => group.items.length > 0);

  console.log("LAYOUT RENDER:", { authChecked, session: !!session, role: activeRole.id });

  if (!authChecked || !roleLoaded) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white space-y-4">
        <div className="size-12 rounded-full border-2 border-[#F4740D] border-t-transparent animate-spin" />
        <p className="text-xs font-semibold text-slate-400">Verifying authorized security session...</p>
      </div>
    );
  }

  const handleSignOut = () => {
    clearAdminSession();
    router.push("/login");
  };

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 overflow-hidden font-sans">
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/60 md:hidden"
        />
      )}
      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#0A0060] text-white flex flex-col shrink-0 select-none transform transition-transform md:static md:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-5 border-b border-white/10">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="relative h-10 w-12 flex items-center justify-center shrink-0">
              <Image
                src="/logo.png"
                alt="Dellics Travels"
                fill
                sizes="(max-width: 768px) 40px, 48px"
                className="object-contain"
              />
            </div>
            <div>
              <span className="font-display font-bold text-base tracking-tight text-white block leading-tight group-hover:text-brand-orange transition-colors">
                Dellics <span className="text-[#F4740D]">Travels</span>
              </span>
              <span className="text-[10px] font-semibold text-[#F4740D] block uppercase tracking-widest">
                Ops Control Center
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close menu"
            className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 md:hidden"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Navigation Items */}
        <Suspense fallback={<div className="flex-1 py-4 px-3" />}>
          <SidebarNavList filteredNavGroups={filteredNavGroups} pathname={pathname} />
        </Suspense>

        {/* Admin Role Identity Strip & Profile */}
        <div className="p-3.5 border-t border-white/10 bg-black/25 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-8 rounded-full bg-[#F4740D] flex items-center justify-center font-bold text-xs text-white shadow-xs shrink-0">
                {session?.name ? session.name.charAt(0) : activeRole.title.charAt(0)}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{session?.name || "Ops User"}</p>
                <p className="text-[10px] text-slate-300 truncate font-mono">
                  {activeRole.title}
                </p>
              </div>
            </div>
            <button
              onClick={handleSignOut}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-950/40 transition-colors"
              title="Sign Out"
            >
              <LogOut className="size-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Navbar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-2 shrink-0 shadow-xs">
          <button
            type="button"
            onClick={() => setMobileNavOpen((o) => !o)}
            aria-label="Toggle menu"
            className="p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 md:hidden"
          >
            {mobileNavOpen ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
          {/* Universal Search Bar */}
          <div className="relative hidden sm:block sm:w-64 lg:w-96">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search PNR, Booking ID, Traveler, Email, ICCID (Cmd+K)..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-full text-xs text-slate-900 focus:outline-none focus:border-[#0A0060] focus:ring-2 focus:ring-[#0A0060]/10 transition-all placeholder:text-slate-400"
            />
          </div>

          {/* Quick Actions, Role Badge & Gateway Status */}
          <div className="flex items-center gap-3 sm:gap-4">
            <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${activeRole.badgeColor}`}>
              <ShieldCheck className="size-3.5" />
              <span>{activeRole.title}</span>
            </div>

            <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Gateways Operational</span>
            </div>

            {myAttendance?.employeeLinked && (
              myAttendance?.todayRecord?.clock_in_at && !myAttendance?.todayRecord?.clock_out_at ? (
                <button
                  type="button"
                  disabled={clockBusy}
                  onClick={async () => {
                    setClockBusy(true);
                    try {
                      await adminApi.post("/hr/me/attendance/clock-out", {});
                      const r = await adminApi.get<{ data: any }>("/hr/me/attendance");
                      setMyAttendance(r.data);
                    } finally {
                      setClockBusy(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                  title="Clock out for today"
                >
                  <span>{clockBusy ? "Saving..." : "Clock Out"}</span>
                </button>
              ) : !myAttendance?.todayRecord?.clock_in_at ? (
                <button
                  type="button"
                  disabled={clockBusy}
                  onClick={async () => {
                    setClockBusy(true);
                    try {
                      await adminApi.post("/hr/me/attendance/clock-in", {});
                      const r = await adminApi.get<{ data: any }>("/hr/me/attendance");
                      setMyAttendance(r.data);
                      setShowClockPrompt(false);
                    } finally {
                      setClockBusy(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-full bg-[#0A0060] hover:bg-[#120088] text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                  title="Clock in for today"
                >
                  <span>{clockBusy ? "Saving..." : "Clock In"}</span>
                </button>
              ) : (
                <span className="hidden sm:inline-flex px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                  Clocked Out
                </span>
              )
            )}

            {true ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  className="p-2 rounded-full text-slate-500 hover:text-[#0A0060] hover:bg-slate-100 transition-colors relative cursor-pointer"
                  title="Notifications"
                >
                  <Bell className="size-4" />
                  {(unreadNotifs > 0 || counts.openInquiries > 0) && (
                    <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-[#F4740D]" />
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 z-50 space-y-2 text-xs">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="font-bold text-slate-900">Notifications ({unreadNotifs} unread)</span>
                      <div className="flex items-center gap-2">
                        {unreadNotifs > 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminApi.post("/crm/notifications/read", {}).catch(() => {});
                              setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
                              setUnreadNotifs(0);
                            }}
                            className="text-[11px] font-bold text-[#0A0060] hover:underline cursor-pointer"
                          >
                            Mark all read
                          </button>
                        )}
                        <button type="button" onClick={() => setNotifOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">×</button>
                      </div>
                    </div>
                    <div className="max-h-64 overflow-y-auto space-y-1.5">
                      {notifications.length === 0 ? (
                        <p className="text-slate-400 py-3 text-center">No notifications yet.</p>
                      ) : (
                        notifications.slice(0, 10).map((n: any) => (
                          <Link
                            key={n.id}
                            href={n.link || "/enquiries"}
                            onClick={async () => {
                              setNotifOpen(false);
                              if (!n.is_read) {
                                await adminApi.post("/crm/notifications/read", { id: n.id }).catch(() => {});
                                setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
                                setUnreadNotifs((c) => Math.max(0, c - 1));
                              }
                            }}
                            className={`block p-2 rounded-xl border transition-colors ${n.is_read ? "bg-white border-slate-100 text-slate-600" : "bg-indigo-50/70 border-indigo-200 text-slate-900"}`}
                          >
                            <div className="font-bold">{n.title}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{n.message}</div>
                          </Link>
                        ))
                      )}
                    </div>
                    {checkPermission("support.view") && (
                      <Link
                        href="/support"
                        onClick={() => setNotifOpen(false)}
                        className="block text-center py-1.5 rounded-lg bg-slate-100 font-bold text-slate-700 hover:bg-slate-200"
                      >
                        Open Support Inbox ({counts.openInquiries} open)
                      </Link>
                    )}
                  </div>
                )}
              </div>
            ) : null}

            <div className="h-6 w-px bg-slate-200" />

            <div className="flex items-center gap-3">
              <div className="text-right hidden md:block">
                <p className="text-xs font-bold text-slate-900">{session?.name || "Kwabena Osei"}</p>
                <p className="text-[10px] text-slate-400 font-mono">{session?.email || "ops@dellicstravels.com"}</p>
              </div>

              <button
                onClick={handleSignOut}
                className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                title="Sign Out"
              >
                <LogOut className="size-3" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        {/* Backend Connectivity Status Banner */}
        <BackendStatusBanner />

        {/* Dynamic Page View Body */}
        <main className="flex-1 overflow-y-auto p-8">{children}</main>

        {showClockPrompt && myAttendance?.employeeLinked && !myAttendance?.todayRecord?.clock_in_at && (
          <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <h3 className="text-base font-extrabold text-[#0A0060]">Clock in for today?</h3>
              <p className="text-xs text-slate-600">
                Record your attendance for <strong>{myAttendance.todayDate}</strong> (Ghana time).
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowClockPrompt(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Later
                </button>
                <button
                  type="button"
                  disabled={clockBusy}
                  onClick={async () => {
                    setClockBusy(true);
                    try {
                      await adminApi.post("/hr/me/attendance/clock-in", {});
                      const r = await adminApi.get<{ data: any }>("/hr/me/attendance");
                      setMyAttendance(r.data);
                      setShowClockPrompt(false);
                    } finally {
                      setClockBusy(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0A0060] text-white text-xs font-bold cursor-pointer"
                >
                  {clockBusy ? "Clocking in..." : "Clock In Now"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
