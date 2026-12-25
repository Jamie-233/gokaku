"use client";

import { useEffect } from "react";
import { saveStudyPlan, syncStudyPlan } from "@/server/planActions";
import { localOwner, settleLocalRecords, useLocalOwner } from "./localRecords";
import type { StudyPlan } from "./plan";
import { readProgress, updateProgress } from "./useLearner";

let syncedOwner: string | null = null;

function timezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function markSynced(sent: StudyPlan | null, plan: StudyPlan | null, owner: string) {
  updateProgress(
    (current) => (JSON.stringify(current.plan) === JSON.stringify(sent) ? { ...current, plan, planDirty: false } : current),
    owner,
  );
}

export function usePlanSync() {
  const owner = useLocalOwner();
  useEffect(() => {
    if (!owner || syncedOwner === owner) return;
    syncedOwner = owner;
    settleLocalRecords();
    const { plan, planDirty } = readProgress(owner);
    void syncStudyPlan(plan, planDirty, timezone(), owner)
      .then((result) => {
        if (result) markSynced(plan, result.plan, owner);
      })
      .catch(() => undefined);
  }, [owner]);
}

export function savePlan(plan: StudyPlan | null) {
  const owner = localOwner();
  updateProgress((current) => ({ ...current, plan, planDirty: true }), owner);
  if (!owner) return;
  void saveStudyPlan(plan, timezone(), owner)
    .then((result) => {
      if (result.ok) markSynced(plan, plan, owner);
    })
    .catch(() => undefined);
}
