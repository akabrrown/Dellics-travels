"use client";

import React from "react";
import { useParams } from "next/navigation";
import SalesPage, { SalesSection } from "../page";

const VALID: SalesSection[] = ["overview", "sales", "profit", "expenses"];

export default function SalesSectionPage() {
  const params = useParams<{ section?: string }>();
  const raw = String(params?.section || "overview").toLowerCase() as SalesSection;
  return <SalesPage initialSection={VALID.includes(raw) ? raw : "overview"} />;
}
