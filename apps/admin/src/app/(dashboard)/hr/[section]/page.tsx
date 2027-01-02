"use client";

import React from "react";
import { useParams } from "next/navigation";
import HrPage, { HrTab } from "../page";

const VALID_SECTIONS: HrTab[] = [
  "me",
  "payslips",
  "attendance",
  "people",
  "leave",
  "operations",
  "policies",
  "knowledge",
  "hiring",
  "payroll",
  "performance",
  "insights",
  "settings",
];

export default function HrSectionPage() {
  const params = useParams<{ section?: string }>();
  const raw = String(params?.section || "me").toLowerCase() as HrTab;
  const section: HrTab = VALID_SECTIONS.includes(raw) ? raw : "me";
  return <HrPage initialSection={section} />;
}
