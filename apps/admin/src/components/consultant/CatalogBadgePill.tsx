"use client";

import React from "react";
import {
  Trophy,
  Sparkles,
  Heart,
  Zap,
  Briefcase,
  GraduationCap,
  Landmark,
  Globe,
  Plane,
  BadgeDollarSign,
  Tag,
  Languages,
  FlaskConical,
  Laptop,
  CalendarCheck,
  Home,
} from "lucide-react";
import type {
  CatalogBadgeColor,
  CatalogBadgeDefinition,
  CatalogBadgeIconName,
} from "@dellics/config";

export const BADGE_ICON_MAP: Record<CatalogBadgeIconName, React.ComponentType<{ className?: string }>> = {
  Trophy,
  Sparkles,
  Heart,
  Zap,
  Briefcase,
  GraduationCap,
  Landmark,
  Globe,
  Plane,
  BadgeDollarSign,
  Tag,
  Languages,
  FlaskConical,
  Laptop,
  CalendarCheck,
  Home,
};

export const BADGE_LIGHT_COLOR_MAP: Record<
  CatalogBadgeColor,
  { pill: string; activeCard: string; icon: string }
> = {
  amber: {
    pill: "bg-amber-50 text-amber-800 border-amber-200",
    activeCard: "bg-amber-50/90 border-amber-400 text-amber-950 ring-1 ring-amber-300",
    icon: "text-amber-600",
  },
  orange: {
    pill: "bg-orange-50 text-orange-800 border-orange-200",
    activeCard: "bg-orange-50/90 border-orange-400 text-orange-950 ring-1 ring-orange-300",
    icon: "text-orange-600",
  },
  rose: {
    pill: "bg-rose-50 text-rose-800 border-rose-200",
    activeCard: "bg-rose-50/90 border-rose-400 text-rose-950 ring-1 ring-rose-300",
    icon: "text-rose-600",
  },
  emerald: {
    pill: "bg-emerald-50 text-emerald-800 border-emerald-200",
    activeCard: "bg-emerald-50/90 border-emerald-400 text-emerald-950 ring-1 ring-emerald-300",
    icon: "text-emerald-600",
  },
  blue: {
    pill: "bg-blue-50 text-blue-800 border-blue-200",
    activeCard: "bg-blue-50/90 border-blue-400 text-blue-950 ring-1 ring-blue-300",
    icon: "text-blue-600",
  },
  violet: {
    pill: "bg-violet-50 text-violet-800 border-violet-200",
    activeCard: "bg-violet-50/90 border-violet-400 text-violet-950 ring-1 ring-violet-300",
    icon: "text-violet-600",
  },
  teal: {
    pill: "bg-teal-50 text-teal-800 border-teal-200",
    activeCard: "bg-teal-50/90 border-teal-400 text-teal-950 ring-1 ring-teal-300",
    icon: "text-teal-600",
  },
  sky: {
    pill: "bg-sky-50 text-sky-800 border-sky-200",
    activeCard: "bg-sky-50/90 border-sky-400 text-sky-950 ring-1 ring-sky-300",
    icon: "text-sky-600",
  },
  indigo: {
    pill: "bg-indigo-50 text-indigo-800 border-indigo-200",
    activeCard: "bg-indigo-50/90 border-indigo-400 text-indigo-950 ring-1 ring-indigo-300",
    icon: "text-indigo-600",
  },
  green: {
    pill: "bg-green-50 text-green-800 border-green-200",
    activeCard: "bg-green-50/90 border-green-400 text-green-950 ring-1 ring-green-300",
    icon: "text-green-600",
  },
  cyan: {
    pill: "bg-cyan-50 text-cyan-800 border-cyan-200",
    activeCard: "bg-cyan-50/90 border-cyan-400 text-cyan-950 ring-1 ring-cyan-300",
    icon: "text-cyan-600",
  },
  fuchsia: {
    pill: "bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200",
    activeCard: "bg-fuchsia-50/90 border-fuchsia-400 text-fuchsia-950 ring-1 ring-fuchsia-300",
    icon: "text-fuchsia-600",
  },
  slate: {
    pill: "bg-slate-100 text-slate-800 border-slate-300",
    activeCard: "bg-slate-100 border-slate-400 text-slate-950 ring-1 ring-slate-300",
    icon: "text-slate-600",
  },
  purple: {
    pill: "bg-purple-50 text-purple-800 border-purple-200",
    activeCard: "bg-purple-50/90 border-purple-400 text-purple-950 ring-1 ring-purple-300",
    icon: "text-purple-600",
  },
  lime: {
    pill: "bg-lime-50 text-lime-800 border-lime-200",
    activeCard: "bg-lime-50/90 border-lime-400 text-lime-950 ring-1 ring-lime-300",
    icon: "text-lime-700",
  },
  yellow: {
    pill: "bg-yellow-50 text-yellow-800 border-yellow-200",
    activeCard: "bg-yellow-50/90 border-yellow-400 text-yellow-950 ring-1 ring-yellow-300",
    icon: "text-yellow-700",
  },
};

export function CatalogBadgeIcon({
  name,
  className = "size-3.5 shrink-0",
}: {
  name: CatalogBadgeIconName;
  className?: string;
}) {
  const Icon = BADGE_ICON_MAP[name] || Sparkles;
  return <Icon className={className} />;
}

export function CatalogBadgePill({
  badge,
}: {
  badge: CatalogBadgeDefinition;
}) {
  const styles = BADGE_LIGHT_COLOR_MAP[badge.color] || BADGE_LIGHT_COLOR_MAP.slate;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${styles.pill}`}
    >
      <CatalogBadgeIcon name={badge.icon} className={`size-3 shrink-0 ${styles.icon}`} />
      <span>{badge.label}</span>
    </span>
  );
}
