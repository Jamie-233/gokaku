"use client";

import { track } from "@/analytics/client";
import type { ExamId } from "@/domain/exams";
import { saveActiveExam } from "@/practice/examContext";
import { readGoal, storeGoal } from "@/practice/useStudyGoal";

export type ChoiceSource = "home_picker" | "home_search" | "home_trial" | "home_hub";

export function rememberExamChoice(exam: ExamId, target: string | null, userId: string | null, source: ChoiceSource) {
  track("exam_selected", { exam, kind: "live", source });
  if (target) {
    const known = readGoal(exam, userId);
    storeGoal(exam, userId, JSON.stringify({ ...(known !== "skip" && known), target }));
  }
  saveActiveExam(exam);
}
