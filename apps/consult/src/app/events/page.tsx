"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  ChevronRight,
  Clock,
  Globe,
  Loader2,
  MapPin,
  Users,
} from "lucide-react";
import {
  ConsultEventItem,
  fetchPublicEvents,
  formatEventDate,
  formatEventTime12h,
} from "@/lib/consult-events";
import { EventRegistrationModal } from "@/components/events/EventRegistrationModal";

export default function EventsCalendarPage() {
  const [events, setEvents] = useState<ConsultEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [formatFilter, setFormatFilter] = useState<"all" | "In-Person" | "Virtual">("all");
  const [selectedEvent, setSelectedEvent] = useState<ConsultEventItem | null>(null);

  const loadEvents = async () => {
    setLoading(true);
    try {
      const items = await fetchPublicEvents();
      setEvents(items);
    } catch {
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  const handleRegistered = (eventId: string, seatsLeft: number) => {
    setEvents((prev) =>
      prev.map((evt) =>
        evt.id === eventId
          ? { ...evt, seatsLeft, seatsTaken: Math.max(0, evt.totalSeats - seatsLeft) }
          : evt
      )
    );
  };

  const visibleEvents = events.filter((evt) =>
    formatFilter === "all" ? true : evt.format === formatFilter
  );

  return (
    <main className="min-h-screen bg-slate-50 font-sans pt-16 pb-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500 mb-8">
          <Link href="/" className="hover:text-brand-orange transition-colors">
            Home
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-navy font-semibold">Events Calendar</span>
        </nav>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 py-1 px-3.5 rounded-full bg-brand-orange/10 text-brand-orange text-xs font-bold uppercase tracking-wider mb-3 border border-brand-orange/20">
              <Calendar className="w-3.5 h-3.5" /> Upcoming Events &amp; Webinars
            </span>
            <h1 className="text-3xl sm:text-4xl font-display font-bold text-navy tracking-tight">
              Dellics Education Event Calendar
            </h1>
            <p className="text-slate-600 text-sm sm:text-base mt-2 leading-relaxed">
              Join our admissions workshops, scholarship briefings, and in-person info sessions at our Tema office or live online.
            </p>
          </div>

          <div className="inline-flex items-center rounded-xl bg-white border border-slate-200 p-1 shadow-2xs self-start">
            {(["all", "In-Person", "Virtual"] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  formatFilter === fmt
                    ? "bg-navy text-white shadow-xs"
                    : "text-slate-600 hover:text-navy"
                }`}
              >
                {fmt === "all" ? "All Events" : fmt}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-14 text-center text-sm text-slate-500 flex items-center justify-center gap-2.5">
            <Loader2 className="w-5 h-5 animate-spin text-brand-orange" />
            <span>Loading upcoming events...</span>
          </div>
        ) : visibleEvents.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-brand-orange/10 text-brand-orange flex items-center justify-center mx-auto">
              <Calendar className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-display font-bold text-navy">
              No upcoming events right now — check back soon
            </h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Prefer direct 1-on-1 guidance on universities, scholarships, or student visas? Schedule a private session with our advisors anytime.
            </p>
            <div className="pt-2">
              <Link
                href="/consultation"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-brand-orange hover:bg-brand-orange-light text-white text-sm font-bold shadow-md transition-colors"
              >
                <span>Book Free Consultation</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleEvents.map((evt) => {
              const isFull = evt.seatsLeft <= 0;
              return (
                <article
                  key={evt.id}
                  className="bg-white rounded-3xl border border-slate-200/90 p-6 flex flex-col justify-between shadow-sm hover:shadow-lg transition-all"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {evt.format === "Virtual" ? (
                          <Globe className="w-3 h-3" />
                        ) : (
                          <MapPin className="w-3 h-3" />
                        )}
                        {evt.format}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                          isFull
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        {isFull ? "Full" : `${evt.seatsLeft} seats left`}
                      </span>
                    </div>

                    <h2 className="text-lg font-display font-bold text-navy mb-2">
                      {evt.title}
                    </h2>

                    <div className="space-y-1.5 text-xs text-slate-600 mb-4">
                      <p className="flex items-center gap-2 font-semibold text-slate-800">
                        <Calendar className="w-3.5 h-3.5 text-brand-orange shrink-0" />
                        {formatEventDate(evt.eventDate)}
                      </p>
                      <p className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-brand-orange shrink-0" />
                        {formatEventTime12h(evt.startTime)} – {formatEventTime12h(evt.endTime)} GMT
                      </p>
                      <p className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-brand-orange shrink-0" />
                        {evt.location}
                      </p>
                      <p className="flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        Capacity: {evt.totalSeats} seats
                      </p>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{evt.description}</p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={isFull}
                      onClick={() => setSelectedEvent(evt)}
                      className="w-full py-2.5 px-4 rounded-xl bg-brand-orange hover:bg-brand-orange-light text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
                    >
                      <span>{isFull ? "Event Full" : evt.buttonText || "Register Free"}</span>
                      {!isFull && <ArrowRight className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <EventRegistrationModal
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onRegistered={handleRegistered}
      />
    </main>
  );
}
