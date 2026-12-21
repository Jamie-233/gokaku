import type { ExamId } from "../domain/exams.ts";
import { LEVELS, parseLevel, type Level } from "../domain/jlpt.ts";
import { parseToeicPartSlug, TOEIC_PARTS } from "../domain/toeic.ts";

export const GOAL_OPTIONS = {
  jlpt: {
    targets: LEVELS,
    stages: ["starting", "studying", "passed", "retaking"],
    focus: ["voc", "gra", "rea", "lis"],
  },
  toeic: {
    targets: ["500", "600", "700", "750", "800", "850", "900", "950", "990"],
    stages: ["first", "below400", "below600", "below800", "above800"],
    focus: ["lis", "rea"],
  },
} as const satisfies Partial<Record<ExamId, { targets: readonly string[]; stages: readonly string[]; focus: readonly string[] }>>;

export type GoalExam = keyof typeof GOAL_OPTIONS;
type Options = (typeof GOAL_OPTIONS)[GoalExam];
export type StudyGoal = {
  target: Options["targets"][number] | null;
  stage: Options["stages"][number] | null;
  focus: Options["focus"][number] | null;
  examDate?: string;
  asked?: true;
};
export type GoalState = StudyGoal | "skip" | null;

function isCalendarDate(value: string): boolean {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(value) : Number.NaN;
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function supportsGoal(exam: ExamId): exam is GoalExam {
  return Object.hasOwn(GOAL_OPTIONS, exam);
}

export function goalKey(exam: ExamId, userId: string | null) {
  return `gokaku:goal:v1:${userId ? "user:" + userId : "guest"}:${exam}`;
}

export function parseGoal(exam: ExamId, raw: string | null): GoalState {
  if (!supportsGoal(exam) || !raw) return null;
  if (raw === "skip") return "skip";
  try {
    const fields = JSON.parse(raw);
    const options = GOAL_OPTIONS[exam];
    const target = options.targets.find(value => value === fields.target) ?? null;
    const stage = options.stages.find(value => value === fields.stage) ?? null;
    const focus = options.focus.find(value => value === fields.focus) ?? null;
    if ((fields.target && !target) || (fields.stage && !stage) || (fields.focus && !focus)) return null;
    const examDate = typeof fields.examDate === "string" && isCalendarDate(fields.examDate) ? fields.examDate : undefined;
    if (fields.examDate && !examDate) return null;
    const asked = fields.asked === true;
    if (!target && !stage && !focus && !examDate && !asked) return null;
    return { target, stage, focus, ...(examDate && { examDate }), ...(asked && { asked }) };
  } catch {
    return null;
  }
}

export type LevelTotals = Partial<Record<Level, number>>;

export function goalMatchesResume(exam: ExamId, goal: GoalState, href: string): boolean {
  if (!goal || goal === "skip") return true;
  const [, , level, , section] = href.split("?")[0].split("/");
  if (exam === "jlpt") return (!goal.target || goal.target === level) && (!goal.focus || goal.focus === section);
  if (exam === "toeic" && goal.focus) {
    const part = parseToeicPartSlug(href.split("?")[0].split("/").at(-1) ?? "");
    return part !== null && TOEIC_PARTS[part].section === goal.focus.toUpperCase();
  }
  return true;
}

export function goalDestination(exam: ExamId, goal: GoalState, totals?: LevelTotals): string {
  if (!goal || goal === "skip") return `/${exam}`;
  const level = parseLevel(goal.target ?? "");
  if (exam === "jlpt" && level) {
    return goal.focus && totals?.[level] !== 0 ? `/jlpt/${level}/practice/${goal.focus}` : `/jlpt/${level}`;
  }
  if (exam === "toeic" && (goal.focus === "lis" || goal.focus === "rea")) {
    return `/toeic#toeic-${goal.focus.toUpperCase()}`;
  }
  return `/${exam}`;
}
