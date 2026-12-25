import { readActiveExam } from "@/practice/examContext";
import { jstDay, type Progress } from "@/practice/progress";
import { readProgress } from "@/practice/useLearner";
import { analyticsEnabled, track } from "./client";

export const STARTED_KEY = "gokaku:started:v1";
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

function markToday(key: string, today: string): boolean {
  try {
    if (window.localStorage.getItem(key) === today) return false;
    window.localStorage.setItem(key, today);
    return true;
  } catch {
    return false;
  }
}

export function observeStart(now = Date.now(), emit = track, enabled = analyticsEnabled): void {
  if (!enabled() || learnerDay(readProgress().days, now) !== 0 || !markToday(STARTED_KEY, jstDay(now))) return;
  emit("learner_started", { learner_day: 0, exam: readActiveExam() });
}

export function observeReturn(now = Date.now(), emit = track, enabled = analyticsEnabled): void {
  if (!enabled()) return;
  const day = learnerDay(readProgress().days, now);
  if (day === null || day < 1 || !markToday(RETURNED_KEY, jstDay(now))) return;
  emit("learner_returned", { learner_day: day, exam: readActiveExam() });
}
