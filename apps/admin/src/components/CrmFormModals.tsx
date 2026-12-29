"use client";

import React, { useMemo, useState } from "react";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";

/** Clean short-form pop-up modal matching Dellics brand style */
export function QuickFormModal({
  open,
  title,
  description,
  onClose,
  onSubmit,
  submitLabel = "Save",
  submitting = false,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  submitLabel?: string;
  submitting?: boolean;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4">
      <form
        onSubmit={onSubmit}
        className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-xl border border-slate-200 overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-base text-slate-900">{title}</h3>
            {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto text-xs flex-1">{children}</div>

        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Saving..." : submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Required field label with red * */
export function FormLabel({
  label,
  required = false,
}: {
  label: string;
  required?: boolean;
}) {
  return (
    <label className="block text-[11px] font-bold text-slate-700 mb-1">
      {label}
      {required && <span className="text-rose-600 ml-0.5">*</span>}
    </label>
  );
}

/** Searchable select dropdown with inline "+ Add new ..." quick-create trigger */
export function SearchableSelectWithCreate({
  label,
  required = false,
  placeholder = "Search...",
  emptyLabel = "No results found",
  addNewLabel = "+ Add new",
  options,
  value,
  onChange,
  onAddNew,
}: {
  label: string;
  required?: boolean;
  placeholder?: string;
  emptyLabel?: string;
  addNewLabel?: string;
  options: Array<{ id: string; label: string; sublabel?: string }>;
  value: string;
  onChange: (id: string) => void;
  onAddNew?: (searchQuery: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = options.find((o) => o.id === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, 30);
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q)),
    );
  }, [options, query]);

  return (
    <div className="relative">
      <FormLabel label={label} required={required} />
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-left flex items-center justify-between gap-2 text-xs hover:border-indigo-400 cursor-pointer"
      >
        <span className={selected ? "text-slate-900 font-semibold truncate" : "text-slate-400 truncate"}>
          {selected ? `${selected.label}${selected.sublabel ? ` (${selected.sublabel})` : ""}` : placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-2xl shadow-lg p-2 space-y-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <div className="p-3 text-center space-y-2">
                <p className="text-[11px] text-slate-500">{emptyLabel}</p>
                {onAddNew && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onAddNew(query.trim());
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 font-bold text-[11px] hover:bg-indigo-100 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> {addNewLabel}
                  </button>
                )}
              </div>
            ) : (
              filtered.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChange(opt.id);
                    setOpen(false);
                    setQuery("");
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs hover:bg-indigo-50 flex items-center justify-between cursor-pointer ${
                    opt.id === value ? "bg-indigo-50 text-indigo-900 font-bold" : "text-slate-700"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {opt.sublabel && (
                    <span className="text-[10px] text-slate-400 ml-2 shrink-0">{opt.sublabel}</span>
                  )}
                </button>
              ))
            )}
          </div>
          {onAddNew && filtered.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAddNew(query.trim());
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-indigo-700 hover:bg-indigo-50 inline-flex items-center gap-1 cursor-pointer border-t border-slate-100"
            >
              <Plus className="w-3.5 h-3.5" /> {addNewLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export interface WizardStep {
  id: string;
  label: string;
}

/** Multi-step wizard modal with numbered steps, completion ticks, Back/Continue & Review */
export function StepWizardModal({
  open,
  title,
  description,
  steps,
  currentStep,
  onStepChange,
  onClose,
  onSubmit,
  canContinue = true,
  submitting = false,
  submitLabel = "Confirm & Save",
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  steps: WizardStep[];
  currentStep: number;
  onStepChange: (idx: number) => void;
  onClose: () => void;
  onSubmit: () => void;
  canContinue?: boolean;
  submitting?: boolean;
  submitLabel?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  const isLast = currentStep >= steps.length - 1;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-xl border border-slate-200 overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-base text-slate-900">{title}</h3>
            {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wizard"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper bar */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-100 flex items-center gap-2 overflow-x-auto">
          {steps.map((st, idx) => {
            const done = idx < currentStep;
            const active = idx === currentStep;
            return (
              <div key={st.id} className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => idx <= currentStep && onStepChange(idx)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                    done
                      ? "bg-emerald-100 text-emerald-800 cursor-pointer"
                      : active
                      ? "bg-indigo-600 text-white"
                      : "bg-white border border-slate-200 text-slate-400"
                  }`}
                >
                  <span className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] bg-white/20">
                    {done ? <Check className="w-3 h-3" /> : idx + 1}
                  </span>
                  <span>{st.label}</span>
                </button>
                {idx < steps.length - 1 && <div className="w-4 h-px bg-slate-300" />}
              </div>
            );
          })}
        </div>

        <div className="p-6 space-y-4 overflow-y-auto text-xs flex-1">{children}</div>

        <div className="flex items-center justify-between gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50">
          <button
            type="button"
            onClick={() => (currentStep > 0 ? onStepChange(currentStep - 1) : onClose())}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {currentStep > 0 ? "Back" : "Cancel"}
          </button>
          {!isLast ? (
            <button
              type="button"
              disabled={!canContinue}
              onClick={() => onStepChange(currentStep + 1)}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={onSubmit}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Saving..." : submitLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
