import { readActiveExam } from "@/practice/examContext";
import { jstDay, type Progress } from "@/practice/progress";
import { readProgress } from "@/practice/useLearner";
import { analyticsEnabled, track } from "./client";

export const RETURNED_KEY = "gokaku:returned:v2";
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function learnerDay(days: Progress["days"], now: number): number | null {
  const today = jstDay(now);
  const first = Object.keys(days)
    .filter((day) => DAY_PATTERN.test(day) && !Number.isNaN(Date.parse(day)) && day <= today && days[day] > 0)
    .sort()[0];
  return first === undefined ? null : Math.round((Date.parse(today) - Date.parse(first)) / DAY_MS);
}

export function observeReturn(now = Date.now(), emit = track, enabled = analyticsEnabled): void {
  if (!enabled()) return;
  const day = learnerDay(readProgress().days, now);
  if (day === null || day < 1) return;
  const today = jstDay(now);
  try {
    if (window.localStorage.getItem(RETURNED_KEY) === today) return;
    window.localStorage.setItem(RETURNED_KEY, today);
  } catch {
    return;
  }
  emit("learner_returned", { learner_day: day, exam: readActiveExam() });
}
