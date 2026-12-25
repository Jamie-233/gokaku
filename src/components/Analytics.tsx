"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { startAnalytics } from "@/analytics/client";
import { observeReturn, observeStart } from "@/analytics/retention";
import { observeScoringLocation } from "@/analytics/scoring";
import { subscribeLearner } from "@/practice/useLearner";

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
    observeStart();
    return subscribeLearner(() => observeStart());
  }, []);

  useEffect(() => {
    observeScoringLocation(pathname, window.location.search);
    observeReturn();
  }, [pathname]);

  return null;
}
