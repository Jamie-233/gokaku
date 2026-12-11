"use client";

import { useEffect } from "react";
import { excludeThisBrowser } from "@/analytics/client";

export function ExcludeFromAnalytics() {
  useEffect(() => {
    excludeThisBrowser();
  }, []);
  return null;
}
