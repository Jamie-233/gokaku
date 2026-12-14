import { EXAMS, isExamLevel, parseExamId, type ExamId } from "../domain/exams.ts";
import { jstDateIso } from "../domain/jlptSchedule.ts";

export const PLAN_TARGET_MIN = 5;
export const PLAN_TARGET_MAX = 40;
export const PLAN_REVIEW_BUFFER_DAYS = 7;
export const PLAN_MAX_YEARS_AHEAD = 2;

const DAY_MS = 24 * 60 * 60 * 1000;
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

export type StudyPlan = {
  exam: ExamId;
  level: string;
  examDate: string;
  createdAt: number;
};

export type PlanStatus =
  | { kind: "active"; daysLeft: number; target: number; remaining: number }
  | { kind: "ended" };

export function daysUntil(examDate: string, now: number): number {
  return Math.round((Date.parse(examDate) - Date.parse(jstDateIso(now))) / DAY_MS);
}

export function latestPlanDate(now: number): string {
  const today = new Date(Date.parse(jstDateIso(now)));
  today.setUTCFullYear(today.getUTCFullYear() + PLAN_MAX_YEARS_AHEAD);
  return today.toISOString().slice(0, 10);
}

export function isValidPlanDate(examDate: string, now: number): boolean {
  if (!isoDatePattern.test(examDate) || Number.isNaN(Date.parse(examDate))) return false;
  return examDate >= jstDateIso(now) && examDate <= latestPlanDate(now);
}

export function dailyTarget(remaining: number, daysLeft: number): number {
  const studyDays = Math.max(daysLeft - PLAN_REVIEW_BUFFER_DAYS, 1);
  const target = Math.ceil(Math.max(remaining, 0) / studyDays);
  return Math.min(Math.max(target, PLAN_TARGET_MIN), PLAN_TARGET_MAX);
}

export function solvedForPlan(solved: Record<string, true>, plan: Pick<StudyPlan, "exam" | "level">): number {
  const prefix = `${EXAMS[plan.exam].idPrefix(plan.level)}-`;
  return Object.keys(solved).filter((id) => id.startsWith(prefix)).length;
}

export function planStatus(plan: StudyPlan, total: number, solved: number, now: number): PlanStatus {
  const daysLeft = daysUntil(plan.examDate, now);
  if (daysLeft < 0) return { kind: "ended" };
  const remaining = Math.max(total - solved, 0);
  return { kind: "active", daysLeft, target: dailyTarget(remaining, daysLeft), remaining };
}

export function parsePlan(raw: unknown): StudyPlan | null {
  if (typeof raw !== "object" || raw === null) return null;
  const candidate = raw as Record<string, unknown>;
  const exam = typeof candidate.exam === "string" ? parseExamId(candidate.exam) : null;
  const { level, examDate, createdAt } = candidate;
  if (!exam || typeof level !== "string" || !isExamLevel(exam, level)) return null;
  if (typeof examDate !== "string" || !isoDatePattern.test(examDate) || Number.isNaN(Date.parse(examDate))) return null;
  if (typeof createdAt !== "number" || !Number.isFinite(createdAt)) return null;
  return { exam, level, examDate, createdAt };
}

export type CloudPlan = { plan: StudyPlan | null } | null;

export type PlanMerge = "push" | "pull" | "keep";

export function mergePlan(local: StudyPlan | null, dirty: boolean, cloud: CloudPlan): PlanMerge {
  if (dirty) return "push";
  if (cloud) return "pull";
  return local ? "push" : "keep";
}
