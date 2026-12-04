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

export const BADGE_DARK_COLOR_MAP: Record<
  CatalogBadgeColor,
  { pill: string; chipActive: string; icon: string }
> = {
  amber: {
    pill: "bg-amber-500/20 text-amber-200 border-amber-400/35",
    chipActive: "bg-amber-500/25 text-amber-100 border-amber-400 shadow-sm",
    icon: "text-amber-300",
  },
  orange: {
    pill: "bg-orange-500/20 text-orange-200 border-orange-400/35",
    chipActive: "bg-orange-500/25 text-orange-100 border-orange-400 shadow-sm",
    icon: "text-orange-300",
  },
  rose: {
    pill: "bg-rose-500/20 text-rose-200 border-rose-400/35",
    chipActive: "bg-rose-500/25 text-rose-100 border-rose-400 shadow-sm",
    icon: "text-rose-300",
  },
  emerald: {
    pill: "bg-emerald-500/20 text-emerald-200 border-emerald-400/35",
    chipActive: "bg-emerald-500/25 text-emerald-100 border-emerald-400 shadow-sm",
    icon: "text-emerald-300",
  },
  blue: {
    pill: "bg-blue-500/20 text-blue-200 border-blue-400/35",
    chipActive: "bg-blue-500/25 text-blue-100 border-blue-400 shadow-sm",
    icon: "text-blue-300",
  },
  violet: {
    pill: "bg-violet-500/20 text-violet-200 border-violet-400/35",
    chipActive: "bg-violet-500/25 text-violet-100 border-violet-400 shadow-sm",
    icon: "text-violet-300",
  },
  teal: {
    pill: "bg-teal-500/20 text-teal-200 border-teal-400/35",
    chipActive: "bg-teal-500/25 text-teal-100 border-teal-400 shadow-sm",
    icon: "text-teal-300",
  },
  sky: {
    pill: "bg-sky-500/20 text-sky-200 border-sky-400/35",
    chipActive: "bg-sky-500/25 text-sky-100 border-sky-400 shadow-sm",
    icon: "text-sky-300",
  },
  indigo: {
    pill: "bg-indigo-500/20 text-indigo-200 border-indigo-400/35",
    chipActive: "bg-indigo-500/25 text-indigo-100 border-indigo-400 shadow-sm",
    icon: "text-indigo-300",
  },
  green: {
    pill: "bg-green-500/20 text-green-200 border-green-400/35",
    chipActive: "bg-green-500/25 text-green-100 border-green-400 shadow-sm",
    icon: "text-green-300",
  },
  cyan: {
    pill: "bg-cyan-500/20 text-cyan-200 border-cyan-400/35",
    chipActive: "bg-cyan-500/25 text-cyan-100 border-cyan-400 shadow-sm",
    icon: "text-cyan-300",
  },
  fuchsia: {
    pill: "bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/35",
    chipActive: "bg-fuchsia-500/25 text-fuchsia-100 border-fuchsia-400 shadow-sm",
    icon: "text-fuchsia-300",
  },
  slate: {
    pill: "bg-slate-500/25 text-slate-200 border-slate-400/35",
    chipActive: "bg-slate-500/35 text-white border-slate-300 shadow-sm",
    icon: "text-slate-300",
  },
  purple: {
    pill: "bg-purple-500/20 text-purple-200 border-purple-400/35",
    chipActive: "bg-purple-500/25 text-purple-100 border-purple-400 shadow-sm",
    icon: "text-purple-300",
  },
  lime: {
    pill: "bg-lime-500/20 text-lime-200 border-lime-400/35",
    chipActive: "bg-lime-500/25 text-lime-100 border-lime-400 shadow-sm",
    icon: "text-lime-300",
  },
  yellow: {
    pill: "bg-yellow-500/20 text-yellow-200 border-yellow-400/35",
    chipActive: "bg-yellow-500/25 text-yellow-100 border-yellow-400 shadow-sm",
    icon: "text-yellow-300",
  },
};

export function CatalogBadgeIcon({
  name,
  className = "w-3 h-3 shrink-0",
}: {
  name: CatalogBadgeIconName;
  className?: string;
}) {
  const Icon = BADGE_ICON_MAP[name] || Sparkles;
  return <Icon className={className} />;
}

export function CatalogBadgePill({
  badge,
  size = "sm",
}: {
  badge: CatalogBadgeDefinition;
  size?: "xs" | "sm";
}) {
  const styles = BADGE_DARK_COLOR_MAP[badge.color] || BADGE_DARK_COLOR_MAP.slate;
  const sizeClass =
    size === "xs"
      ? "px-1.5 py-0.5 text-[9px] gap-1"
      : "px-2 py-0.5 text-[10px] gap-1";

  return (
    <span
      className={`inline-flex items-center rounded-full border font-semibold normal-case ${sizeClass} ${styles.pill}`}
    >
      <CatalogBadgeIcon
        name={badge.icon}
        className={size === "xs" ? `w-2.5 h-2.5 shrink-0 ${styles.icon}` : `w-3 h-3 shrink-0 ${styles.icon}`}
      />
      <span>{badge.label}</span>
    </span>
  );
}
