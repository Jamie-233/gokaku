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

function markSynced(sent: StudyPlan | null, plan: StudyPlan | null) {
  updateProgress((current) =>
    JSON.stringify(current.plan) === JSON.stringify(sent) ? { ...current, plan, planDirty: false } : current,
  );
}

export function usePlanSync() {
  useEffect(() => {
    if (synced || !hasAuthCookie()) return;
    synced = true;
    const { plan, planDirty } = readProgress();
    void syncStudyPlan(plan, planDirty, timezone()).then((result) => {
      if (result) markSynced(plan, result.plan);
    });
  }, []);
}

export function savePlan(plan: StudyPlan | null) {
  updateProgress((current) => ({ ...current, plan, planDirty: true }));
  if (!hasAuthCookie()) return;
  void saveStudyPlan(plan, timezone()).then((result) => {
    if (result.ok) markSynced(plan, plan);
  });
}
