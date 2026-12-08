"use client";

import React, { useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  Loader2,
  MapPin,
  X,
} from "lucide-react";
import {
  ConsultEventItem,
  formatEventDate,
  formatEventTime12h,
  getConsultApiBase,
} from "@/lib/consult-events";

interface EventRegistrationModalProps {
  event: ConsultEventItem | null;
  onClose: () => void;
  onRegistered?: (eventId: string, seatsLeft: number) => void;
}

export function EventRegistrationModal({
  event,
  onClose,
  onRegistered,
}: EventRegistrationModalProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmed, setConfirmed] = useState<{
    fullName: string;
    email: string;
    seatsLeft: number;
  } | null>(null);

  if (!event) return null;

  const isFull = event.seatsLeft <= 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!fullName.trim() || !email.trim() || !phone.trim()) {
      setErrorMsg("Please fill in your full name, email address, and phone number.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${getConsultApiBase()}/events/${event.id}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || "Unable to complete registration.");
      }

      const nextSeatsLeft =
        typeof json?.data?.seatsLeft === "number"
          ? json.data.seatsLeft
          : Math.max(0, event.seatsLeft - 1);

      setConfirmed({
        fullName: fullName.trim(),
        email: email.trim(),
        seatsLeft: nextSeatsLeft,
      });
      onRegistered?.(event.id, nextSeatsLeft);
    } catch (err: any) {
      setErrorMsg(err?.message || "Unable to register. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-registration-title"
      className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-slate-900 border border-white/15 rounded-3xl max-w-lg w-full p-6 sm:p-7 text-white shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4 mb-5">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-brand-orange/20 text-brand-orange border border-brand-orange/30 mb-2">
              {event.format === "Virtual" ? (
                <Globe className="w-3 h-3" />
              ) : (
                <MapPin className="w-3 h-3" />
              )}
              {event.format}
            </span>
            <h3 id="event-registration-title" className="text-lg font-display font-bold text-white">
              {event.title}
            </h3>
            <p className="text-xs text-slate-300 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-brand-orange" />
                {formatEventDate(event.eventDate)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-brand-orange" />
                {formatEventTime12h(event.startTime)} – {formatEventTime12h(event.endTime)} GMT
              </span>
            </p>
            <p className="text-xs text-slate-400 mt-1">{event.location}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close registration modal"
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmed ? (
          <div className="space-y-4 text-center py-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-lg font-bold text-white">Seat Reserved!</h4>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Thank you, <strong className="text-white">{confirmed.fullName}</strong>. Your
                registration for <strong className="text-white">{event.title}</strong> is confirmed
                under <strong className="text-brand-orange">{confirmed.email}</strong>.
              </p>
              <p className="text-[11px] text-emerald-400 font-semibold mt-2">
                {confirmed.seatsLeft} seat{confirmed.seatsLeft === 1 ? "" : "s"} remaining
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl bg-brand-orange hover:bg-brand-orange-light text-white text-xs font-bold cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : isFull ? (
          <div className="space-y-4 text-center py-4">
            <p className="text-sm font-semibold text-amber-300">
              All seats for this event have been filled.
            </p>
            <p className="text-xs text-slate-300">
              Book a free 1-on-1 consultation instead to get personalized admissions and visa guidance.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-white/20 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200 font-medium">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Ama Mensah"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-brand-orange"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1.5">
                Email Address *
              </label>
              <input
                type="email"
                required
                placeholder="e.g. ama@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-brand-orange"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1.5">
                Phone Number (WhatsApp) *
              </label>
              <input
                type="tel"
                required
                placeholder="e.g. +233 55 123 4567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-brand-orange"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs font-semibold text-emerald-400">
                {event.seatsLeft} seat{event.seatsLeft === 1 ? "" : "s"} left
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-white/20 text-xs font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-brand-orange hover:bg-brand-orange-light text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{event.buttonText || "Register Free"}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
