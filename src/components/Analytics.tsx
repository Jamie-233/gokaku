"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { startAnalytics } from "@/analytics/client";
import { observeScoringLocation } from "@/analytics/scoring";

export function Analytics() {
  const pathname = usePathname();

  useEffect(() => {
    startAnalytics();
  }, []);

  useEffect(() => {
    observeScoringLocation(pathname, window.location.search);
  }, [pathname]);

  return null;
}
