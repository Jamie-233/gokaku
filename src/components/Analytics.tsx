"use client";

import { useEffect } from "react";
import { startAnalytics } from "@/analytics/client";

export function Analytics() {
  useEffect(() => {
    startAnalytics();
  }, []);
  return null;
}
