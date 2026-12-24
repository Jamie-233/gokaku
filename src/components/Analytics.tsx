"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { startAnalytics } from "@/analytics/client";
import { observeReturn } from "@/analytics/retention";
import { observeScoringLocation } from "@/analytics/scoring";

export function Analytics() {
  const pathname = usePathname();

  useEffect(() => {
    startAnalytics();
    const onVisible = () => {
      if (document.visibilityState === "visible") observeReturn();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  useEffect(() => {
    observeScoringLocation(pathname, window.location.search);
    observeReturn();
  }, [pathname]);

  return null;
}
