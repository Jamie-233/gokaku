"use client";

import { useEffect } from "react";
import { saveStudyPlan, syncStudyPlan } from "@/server/planActions";
import type { StudyPlan } from "./plan";
import { readProgress, updateProgress } from "./useLearner";

let synced = false;

function hasAuthCookie(): boolean {
  return /(?:^|;\s*)sb-[^=]+-auth-token/.test(document.cookie);
}

function timezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function usePlanSync() {
  useEffect(() => {
    if (synced || !hasAuthCookie()) return;
    synced = true;
    const local = readProgress().plan;
    void syncStudyPlan(local, timezone()).then((result) => {
      if (!result || JSON.stringify(result.plan) === JSON.stringify(readProgress().plan)) return;
      updateProgress((current) => ({ ...current, plan: result.plan }));
    });
  }, []);
}

export function pushPlan(plan: StudyPlan | null) {
  if (hasAuthCookie()) void saveStudyPlan(plan, timezone());
}
