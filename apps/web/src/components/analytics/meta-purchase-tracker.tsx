"use client";

import { useEffect } from "react";
import { trackMetaPurchase } from "@/components/analytics/meta-pixel";

interface MetaPurchaseTrackerProps {
  value: number;
  currency: string;
  reference: string;
}

export function MetaPurchaseTracker({ value, currency, reference }: MetaPurchaseTrackerProps) {
  useEffect(() => {
    trackMetaPurchase(value, currency || "USD", reference);
  }, [value, currency, reference]);

  return null;
}
