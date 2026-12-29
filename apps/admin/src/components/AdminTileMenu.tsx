"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, LucideIcon } from "lucide-react";

export interface AdminTileItem {
  id: string;
  label: string;
  description?: string;
  icon: LucideIcon;
  href?: string;
  badge?: string | number;
}

interface AdminTileMenuProps {
  title: string;
  subtitle?: string;
  tiles: AdminTileItem[];
  activeId?: string | null;
  onSelect?: (id: string) => void;
}

export function AdminTileMenu({
  title,
  subtitle,
  tiles,
  activeId,
  onSelect,
}: AdminTileMenuProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          const isActive = activeId === tile.id;
          const cardClass = `group relative min-w-0 flex flex-col items-center justify-center text-center rounded-2xl p-4 sm:p-6 transition-all border ${
            isActive
              ? "bg-white border-indigo-500 ring-2 ring-indigo-100 shadow-sm"
              : "bg-slate-50 border-slate-200 hover:bg-white hover:border-indigo-400 hover:shadow-sm"
          }`;

          const content = (
            <>
              {tile.badge !== undefined && tile.badge !== "" && (
                <span className="absolute top-3 right-3 rounded-full bg-indigo-100 text-indigo-700 px-2 py-0.5 text-[11px] font-semibold">
                  {tile.badge}
                </span>
              )}
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center mb-3 transition-colors ${
                  isActive
                    ? "bg-indigo-600 text-white"
                    : "bg-white text-slate-700 border border-slate-200 group-hover:bg-indigo-50 group-hover:text-indigo-600 group-hover:border-indigo-200"
                }`}
              >
                <Icon className="w-6 h-6" />
              </div>
              <span className="text-sm font-semibold text-slate-900">{tile.label}</span>
              {tile.description && (
                <span className="text-xs text-slate-500 mt-1 line-clamp-2">{tile.description}</span>
              )}
            </>
          );

          if (tile.href) {
            return (
              <Link key={tile.id} href={tile.href} className={cardClass}>
                {content}
              </Link>
            );
          }

          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => onSelect?.(tile.id)}
              className={cardClass}
            >
              {content}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AdminTileBackHeader({
  title,
  subtitle,
  backHref,
  onBack,
  backLabel = "Back to menu",
  rightSlot,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  onBack?: () => void;
  backLabel?: string;
  rightSlot?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
      <div className="flex items-center gap-3">
        {backHref ? (
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-indigo-300 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {backLabel}
          </Link>
        ) : (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-indigo-300 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {backLabel}
          </button>
        )}
        <div>
          <h1 className="text-xl font-bold text-slate-900">{title}</h1>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {rightSlot}
    </div>
  );
}
