import type { ExamId } from "../domain/exams.ts";
import { dayNumber } from "./dates.ts";
import { SOCIAL_EXAMS, socialProfile } from "./profile.ts";

export const EXAM_BY_WEEKDAY: readonly ExamId[] = ["jlpt", "jlpt", "toeic", "jlpt", "jlpt", "toeic", "jlpt"];

const WEEK = EXAM_BY_WEEKDAY.length;

const EPOCH_WEEKDAY = 4;

function openExam(planned: ExamId): ExamId {
  return SOCIAL_EXAMS.includes(planned) ? planned : SOCIAL_EXAMS[0];
}

function weekPosition(date: string): { week: number; weekday: number } {
  const day = dayNumber(date) + EPOCH_WEEKDAY;
  const week = Math.floor(day / WEEK);
  return { week, weekday: day - week * WEEK };
}

export function examOfDay(date: string): ExamId {
  return openExam(EXAM_BY_WEEKDAY[weekPosition(date).weekday]);
}

export function examStep(exam: ExamId, date: string): number {
  if (socialProfile(exam).countsEveryDay) return dayNumber(date);
  const { week, weekday } = weekPosition(date);
  const turns = EXAM_BY_WEEKDAY.map((planned) => openExam(planned) === exam);
  const turnsPerWeek = turns.filter(Boolean).length;
  if (turnsPerWeek === 0) return dayNumber(date);
  return week * turnsPerWeek + turns.slice(0, weekday).filter(Boolean).length;
}
