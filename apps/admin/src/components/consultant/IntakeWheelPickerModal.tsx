"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, Check, X } from "lucide-react";

export const INTAKE_SEASONS = [
  "Fall / Autumn",
  "Spring",
  "Summer",
  "Winter",
  "Rolling",
] as const;

export const INTAKE_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const ITEM_HEIGHT = 44; // px per wheel option
const VISIBLE_ROWS = 5;
const WHEEL_HEIGHT = ITEM_HEIGHT * VISIBLE_ROWS; // 220px
const SPACER_HEIGHT = ITEM_HEIGHT * 2; // 88px top/bottom so first & last items center cleanly

interface ScrollWheelColumnProps {
  label: string;
  ariaLabel: string;
  items: string[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  onNearBottom?: () => void;
  onStepHorizontal?: (dir: "left" | "right") => void;
  columnRef?: React.RefObject<HTMLDivElement | null>;
}

function ScrollWheelColumn({
  label,
  ariaLabel,
  items,
  selectedIndex,
  onSelectIndex,
  onNearBottom,
  onStepHorizontal,
  columnRef,
}: ScrollWheelColumnProps) {
  const internalRef = useRef<HTMLDivElement>(null);
  const scrollElRef = columnRef || internalRef;
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const programmaticScrollRef = useRef(false);

  // Scroll smoothly or immediately to an index when changed via click / keyboard / mode switch
  const scrollToIndex = (index: number, behavior: ScrollBehavior = "smooth") => {
    const el = scrollElRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    programmaticScrollRef.current = true;
    el.scrollTo({ top: clamped * ITEM_HEIGHT, behavior });
    setTimeout(() => {
      programmaticScrollRef.current = false;
    }, behavior === "smooth" ? 240 : 40);
  };

  useEffect(() => {
    const el = scrollElRef.current;
    if (!el) return;
    const targetTop = selectedIndex * ITEM_HEIGHT;
    if (Math.abs(el.scrollTop - targetTop) > 2) {
      el.scrollTo({ top: targetTop, behavior: "auto" });
    }
  }, [items.length]); // Keep centered after dynamic extension / tab switch

  const handleScroll = () => {
    const el = scrollElRef.current;
    if (!el) return;

    const rawIndex = Math.round(el.scrollTop / ITEM_HEIGHT);
    const clamped = Math.max(0, Math.min(items.length - 1, rawIndex));

    if (clamped !== selectedIndex) {
      onSelectIndex(clamped);
    }

    if (onNearBottom && clamped >= items.length - 6) {
      onNearBottom();
    }

    if (programmaticScrollRef.current) return;

    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = setTimeout(() => {
      const targetTop = clamped * ITEM_HEIGHT;
      if (Math.abs(el.scrollTop - targetTop) > 1) {
        el.scrollTo({ top: targetTop, behavior: "smooth" });
      }
    }, 130);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = Math.min(items.length - 1, selectedIndex + 1);
      onSelectIndex(next);
      scrollToIndex(next, "smooth");
      if (onNearBottom && next >= items.length - 6) {
        onNearBottom();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = Math.max(0, selectedIndex - 1);
      onSelectIndex(prev);
      scrollToIndex(prev, "smooth");
    } else if (e.key === "PageDown") {
      e.preventDefault();
      const next = Math.min(items.length - 1, selectedIndex + 4);
      onSelectIndex(next);
      scrollToIndex(next, "smooth");
      if (onNearBottom && next >= items.length - 6) {
        onNearBottom();
      }
    } else if (e.key === "PageUp") {
      e.preventDefault();
      const prev = Math.max(0, selectedIndex - 4);
      onSelectIndex(prev);
      scrollToIndex(prev, "smooth");
    } else if (e.key === "ArrowLeft" && onStepHorizontal) {
      e.preventDefault();
      onStepHorizontal("left");
    } else if (e.key === "ArrowRight" && onStepHorizontal) {
      e.preventDefault();
      onStepHorizontal("right");
    }
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 text-center mb-2">
        {label}
      </span>

      <div className="relative rounded-2xl border border-slate-200 bg-slate-50/70 overflow-hidden shadow-inner">
        {/* Center Selection Highlight Bar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-2 right-2 top-1/2 -translate-y-1/2 rounded-xl bg-white border border-[#0A0060]/20 shadow-xs z-0"
          style={{ height: `${ITEM_HEIGHT}px` }}
        />

        {/* Top & Bottom Fade Masks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-slate-50 via-slate-50/75 to-transparent z-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-50 via-slate-50/75 to-transparent z-10"
        />

        <div
          ref={scrollElRef}
          role="listbox"
          tabIndex={0}
          aria-label={ariaLabel}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          className="relative z-20 overflow-y-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0060]/40 touch-pan-y select-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ height: `${WHEEL_HEIGHT}px` }}
        >
          <div style={{ height: `${SPACER_HEIGHT}px` }} />
          {items.map((item, idx) => {
            const isSelected = idx === selectedIndex;
            const distance = Math.abs(idx - selectedIndex);
            return (
              <button
                key={`${item}-${idx}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onSelectIndex(idx);
                  scrollToIndex(idx, "smooth");
                  if (onNearBottom && idx >= items.length - 6) {
                    onNearBottom();
                  }
                }}
                style={{ height: `${ITEM_HEIGHT}px` }}
                className={`w-full flex items-center justify-center px-3 text-center transition-all cursor-pointer ${
                  isSelected
                    ? "text-sm sm:text-base font-extrabold text-[#0A0060]"
                    : distance === 1
                    ? "text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-800"
                    : "text-xs font-medium text-slate-400 hover:text-slate-600"
                }`}
              >
                <span className="truncate">{item}</span>
              </button>
            );
          })}
          <div style={{ height: `${SPACER_HEIGHT}px` }} />
        </div>
      </div>
    </div>
  );
}

interface IntakeWheelPickerModalProps {
  isOpen: boolean;
  existingIntakes: string[];
  initialMode?: "season" | "month";
  onModeChange?: (mode: "season" | "month") => void;
  onAdd: (formattedIntake: string) => void;
  onClose: () => void;
}

export function IntakeWheelPickerModal({
  isOpen,
  existingIntakes,
  initialMode = "season",
  onModeChange,
  onAdd,
  onClose,
}: IntakeWheelPickerModalProps) {
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const [mode, setMode] = useState<"season" | "month">(initialMode);
  const [seasonIndex, setSeasonIndex] = useState(0); // Fall / Autumn
  const [monthIndex, setMonthIndex] = useState(8); // September
  const [yearIndex, setYearIndex] = useState(0); // currentYear
  const [yearSpan, setYearSpan] = useState(16); // dynamically grows forever as user scrolls down
  const [duplicateError, setDuplicateError] = useState<string | null>(null);

  const leftWheelRef = useRef<HTMLDivElement>(null);
  const rightWheelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setDuplicateError(null);
    setYearSpan((prev) => Math.max(prev, 16));
    requestAnimationFrame(() => {
      leftWheelRef.current?.focus();
    });
  }, [isOpen, initialMode]);

  const leftItems = useMemo(
    () => (mode === "season" ? [...INTAKE_SEASONS] : [...INTAKE_MONTHS]),
    [mode]
  );

  const yearItems = useMemo(
    () => Array.from({ length: yearSpan }, (_, i) => String(currentYear + i)),
    [currentYear, yearSpan]
  );

  const leftIndex = mode === "season" ? seasonIndex : monthIndex;
  const setLeftIndex = mode === "season" ? setSeasonIndex : setMonthIndex;

  const selectedLeftRaw = leftItems[leftIndex] || leftItems[0];
  const selectedLeftClean =
    selectedLeftRaw === "Fall / Autumn" ? "Fall" : selectedLeftRaw;
  const selectedYear = yearItems[yearIndex] || String(currentYear);
  const previewLabel = `${selectedLeftClean} ${selectedYear}`;

  const extendYears = () => {
    setYearSpan((prev) => prev + 15);
  };

  const handleSwitchMode = (nextMode: "season" | "month") => {
    setMode(nextMode);
    setDuplicateError(null);
    onModeChange?.(nextMode);
    requestAnimationFrame(() => {
      const targetIdx = nextMode === "season" ? seasonIndex : monthIndex;
      leftWheelRef.current?.scrollTo({
        top: targetIdx * ITEM_HEIGHT,
        behavior: "auto",
      });
    });
  };

  const handleConfirm = () => {
    const alreadyExists = existingIntakes.some(
      (i) => i.trim().toLowerCase() === previewLabel.toLowerCase()
    );
    if (alreadyExists) {
      setDuplicateError(`"${previewLabel}" is already in Available Intakes.`);
      return;
    }
    onAdd(previewLabel);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="intake-picker-title"
      className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="size-8 rounded-xl bg-[#0A0060]/10 text-[#0A0060] flex items-center justify-center shrink-0">
              <Calendar className="size-4" />
            </div>
            <div>
              <h4 id="intake-picker-title" className="text-sm font-bold text-[#0A0060]">
                Select Intake Window
              </h4>
              <p className="text-[11px] text-slate-500">
                Scroll, swipe, or use arrow keys
              </p>
            </div>
          </div>

          {/* Season / Month Toggle */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => handleSwitchMode("season")}
              className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                mode === "season"
                  ? "bg-white text-[#0A0060] shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Season
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode("month")}
              className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                mode === "month"
                  ? "bg-white text-[#0A0060] shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Month
            </button>
          </div>
        </div>

        {/* Wheels */}
        <div className="p-5 space-y-4">
          <div className="flex items-stretch gap-3 sm:gap-4">
            <ScrollWheelColumn
              label={mode === "season" ? "Season" : "Month"}
              ariaLabel={mode === "season" ? "Intake season wheel" : "Intake month wheel"}
              items={leftItems}
              selectedIndex={leftIndex}
              onSelectIndex={(idx) => {
                setDuplicateError(null);
                setLeftIndex(idx);
              }}
              onStepHorizontal={(dir) => {
                if (dir === "right") rightWheelRef.current?.focus();
              }}
              columnRef={leftWheelRef}
            />

            <ScrollWheelColumn
              label="Year"
              ariaLabel="Intake year wheel"
              items={yearItems}
              selectedIndex={yearIndex}
              onSelectIndex={(idx) => {
                setDuplicateError(null);
                setYearIndex(idx);
              }}
              onNearBottom={extendYears}
              onStepHorizontal={(dir) => {
                if (dir === "left") leftWheelRef.current?.focus();
              }}
              columnRef={rightWheelRef}
            />
          </div>

          {/* Selected Preview */}
          <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs">
            <span className="font-semibold text-amber-900">Selected Intake:</span>
            <span className="font-extrabold text-[#0A0060] text-sm">{previewLabel}</span>
          </div>

          {duplicateError && (
            <p className="text-xs font-semibold text-rose-600 text-center">
              {duplicateError}
            </p>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <X className="size-3.5" />
            <span>Cancel</span>
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-5 py-2 rounded-xl bg-[#0A0060] hover:bg-[#120088] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Check className="size-3.5" />
            <span>Done</span>
          </button>
        </div>
      </div>
    </div>
  );
}
