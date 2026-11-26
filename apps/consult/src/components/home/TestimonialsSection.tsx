"use client";

import React from "react";
import Link from "next/link";
import { GraduationCap, ArrowRight } from "lucide-react";

export function TestimonialsSection() {
  return (
    <section className="bg-slate-50 py-20 border-t border-slate-200/70">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <p className="text-brand-orange font-bold text-xs tracking-widest uppercase mb-3">
            Student Experiences
          </p>
          <h2 className="text-3xl font-display font-bold text-navy sm:text-4xl">
            Verified Student Stories
          </h2>
          <p className="mt-4 text-slate-600 text-sm">
            Read verified reviews and insights from students navigating international admissions and visas with Dellics.
          </p>
        </div>

        <div className="max-w-xl mx-auto my-6 bg-white p-8 sm:p-10 rounded-3xl border border-slate-200/80 text-center shadow-xs space-y-4">
          <div className="size-14 mx-auto rounded-2xl bg-brand-orange/10 text-brand-orange flex items-center justify-center">
            <GraduationCap className="size-7" />
          </div>
          <h3 className="text-xl font-bold font-display text-navy">
            Success Stories Coming Soon
          </h3>
          <p className="text-slate-600 text-xs sm:text-sm leading-relaxed max-w-md mx-auto">
            We are currently compiling verified case studies and consenting student testimonials from our latest admissions cohorts across the UK, Canada, USA, and Australia.
          </p>
          <div className="pt-2">
            <Link
              href="/consultation"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-brand-orange hover:bg-brand-orange-light text-white font-bold text-xs shadow-md transition-all cursor-pointer"
            >
              <span>Plan Your Study Journey</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
