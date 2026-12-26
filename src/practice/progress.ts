import { examOfQuestion, type ExamId } from "../domain/exams.ts";
import { LEVELS, type Level } from "../domain/jlpt.ts";
import type { LanguageCode } from "../i18n/languages.ts";
import { parsePlan, type StudyPlan } from "./plan.ts";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const JST_OFFSET = 9 * HOUR;
const MAX_EPOCH_MS = 8_640_000_000_000_000;

export const REVIEW_INTERVALS = [4 * HOUR, DAY, 3 * DAY, 7 * DAY] as const;

export const DAILY_GOAL = 10;

export const XP_PER_CORRECT = 10;

export const REVIVAL_XP = XP_PER_CORRECT * 2;

export type QuestionSnapshot = {
  stem: string;
  choices: string[];
  answer: number;
  explanation: string;
  explanationLanguage?: LanguageCode;
  passage: string | null;
  audioId?: string | null;
  imageId?: string | null;
  transcript?: string | null;
};

export type ReviewItem = {
  questionId: string;
  level: string;
  section: string;
  questionType?: string | null;
  stage: number;
  dueAt: number;
  misses: number;
  choice?: number;
  answeredAt?: number;
  snapshot: QuestionSnapshot;
};

export type Progress = {
  version: 1;
  reviews: Record<string, ReviewItem>;
  days: Record<string, number>;
  xp: number;
  goal: Level | null;
  solved: Record<string, true>;
  solvedAt?: Record<string, number>;
  stamps: Record<string, true>;
  plan: StudyPlan | null;
  planDirty: boolean;
};

export type AnsweredQuestion = {
  questionId: string;
  level: string;
  section: string;
  questionType?: string | null;
  correct: boolean;
  choice?: number;
  snapshot: QuestionSnapshot;
};

export const emptyProgress: Progress = { version: 1, reviews: {}, days: {}, xp: 0, goal: null, solved: {}, stamps: {}, plan: null, planDirty: false };

export function jstDay(now: number): string {
  return new Date(now + JST_OFFSET).toISOString().slice(0, 10);
}

export function jstHour(now: number): number {
  return new Date(now + JST_OFFSET).getUTCHours();
}

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([candidate]) => candidate !== key));
}

export function isValidTimestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= MAX_EPOCH_MS;
}

export function reviewProgressedAt(item: ReviewItem): number | undefined {
  const at = item.dueAt - REVIEW_INTERVALS[item.stage];
  return isValidTimestamp(at) ? at : undefined;
}

export type ReviewState = { stage: number; dueAt: number };

export function nextReviewState(current: ReviewState | null, correct: boolean, answeredAt: number): ReviewState | null {
  if (!correct) return { stage: 0, dueAt: answeredAt + REVIEW_INTERVALS[0] };
  if (!current || current.dueAt > answeredAt) return current;
  const stage = current.stage + 1;
  return stage < REVIEW_INTERVALS.length ? { stage, dueAt: answeredAt + REVIEW_INTERVALS[stage] } : null;
}

export function dueFirst<T extends Pick<ReviewState, "dueAt">>(items: readonly T[], now: number): T[] {
  return items.filter((item) => item.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt);
}

function nextReviews(reviews: Progress["reviews"], answered: AnsweredQuestion, now: number): Progress["reviews"] {
  const existing = reviews[answered.questionId] ?? null;
  const next = nextReviewState(existing, answered.correct, now);
  if (next === existing) return reviews;
  if (!next) return withoutKey(reviews, answered.questionId);
  if (!answered.correct) {
    return {
      ...reviews,
      [answered.questionId]: {
        questionId: answered.questionId,
        level: answered.level,
        section: answered.section,
        ...(answered.questionType ? { questionType: answered.questionType } : {}),
        ...next,
        misses: (existing?.misses ?? 0) + 1,
        ...(answered.choice ? { choice: answered.choice } : {}),
        answeredAt: now,
        snapshot: answered.snapshot,
      },
    };
  }
  return { ...reviews, [answered.questionId]: { ...existing, ...next } };
}

export function xpFor(progress: Progress, answered: AnsweredQuestion): number {
  if (!answered.correct) return 0;
  return progress.reviews[answered.questionId] ? REVIVAL_XP : XP_PER_CORRECT;
}

export function recordAnswer(progress: Progress, answered: AnsweredQuestion, now: number): Progress {
  const day = jstDay(now);
  return {
    ...progress,
    reviews: nextReviews(progress.reviews, answered, now),
    days: { ...progress.days, [day]: (progress.days[day] ?? 0) + 1 },
    xp: progress.xp + xpFor(progress, answered),
    solved: answered.correct ? { ...progress.solved, [answered.questionId]: true } : progress.solved,
    ...(answered.correct ? { solvedAt: { ...progress.solvedAt, [answered.questionId]: now } } : {}),
  };
}

export function dueReviews(progress: Progress, now: number): ReviewItem[] {
  return dueFirst(Object.values(progress.reviews), now);
}

export function dueReviewsForExam(progress: Progress, exam: ExamId, now: number): ReviewItem[] {
  return dueReviews(progress, now).filter((item) => examOfQuestion(item.questionId) === exam);
}

export function answeredToday(progress: Progress, now: number): number {
  return progress.days[jstDay(now)] ?? 0;
}

export function dayStreak(progress: Progress, now: number): number {
  let cursor = progress.days[jstDay(now)] ? now : now - DAY;
  let streak = 0;
  while (progress.days[jstDay(cursor)]) {
    streak += 1;
    cursor -= DAY;
  }
  return streak;
}

function isRecord(value: unknown): value is Record<string, never> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseReviewItem(raw: unknown): ReviewItem | null {
  if (!isRecord(raw)) return null;
  const item = raw as Record<string, unknown>;
  if (!("answeredAt" in item) || isValidTimestamp(item.answeredAt)) return item as unknown as ReviewItem;
  return withoutKey(item, "answeredAt") as unknown as ReviewItem;
}

function parseReviews(raw: unknown): Record<string, ReviewItem> {
  if (!isRecord(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).flatMap(([id, item]) => {
      const parsed = parseReviewItem(item);
      return parsed ? [[id, parsed]] : [];
    }),
  );
}

function parseSolvedAt(raw: unknown): Record<string, number> | undefined {
  if (!isRecord(raw)) return undefined;
  const entries = Object.entries(raw as Record<string, unknown>).filter(
    (entry): entry is [string, number] => isValidTimestamp(entry[1]),
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

export function parseProgress(raw: unknown): Progress {
  if (!isRecord(raw) || (raw as { version?: unknown }).version !== 1) return emptyProgress;
  const candidate = raw as { [key in keyof Progress]?: unknown };
  const xp = candidate.xp;
  const goal = candidate.goal;
  const solvedAt = parseSolvedAt(candidate.solvedAt);
  return {
    version: 1,
    reviews: parseReviews(candidate.reviews),
    days: isRecord(candidate.days) ? candidate.days : {},
    xp: typeof xp === "number" && Number.isFinite(xp) && xp >= 0 ? xp : 0,
    goal: typeof goal === "string" && (LEVELS as readonly string[]).includes(goal) ? (goal as Level) : null,
    solved: isRecord(candidate.solved) ? candidate.solved : {},
    ...(solvedAt ? { solvedAt } : {}),
    stamps: isRecord(candidate.stamps) ? candidate.stamps : {},
    plan: parsePlan(candidate.plan),
    planDirty: candidate.planDirty === true,
  };
}

function mergeReviews(own: Progress["reviews"], incoming: Progress["reviews"]): Progress["reviews"] {
  const merged = { ...own };
  for (const [id, item] of Object.entries(incoming)) {
    const existing = own[id];
    if (!existing) {
      merged[id] = item;
      continue;
    }
    const revision = reviewProgressedAt(item) ?? item.answeredAt ?? 0;
    const existingRevision = reviewProgressedAt(existing) ?? existing.answeredAt ?? 0;
    const takesIncoming = revision > existingRevision || (revision === existingRevision && item.stage >= existing.stage);
    const latest = takesIncoming ? item : existing;
    merged[id] = { ...latest, misses: existing.misses + item.misses };
  }
  return merged;
}

export function mergeProgress(incoming: Progress, own: Progress): Progress {
  const days = { ...own.days };
  for (const [day, count] of Object.entries(incoming.days)) days[day] = (days[day] ?? 0) + count;
  const takesPlan = incoming.plan !== null && incoming.plan.createdAt >= (own.plan?.createdAt ?? 0);
  return {
    ...own,
    reviews: mergeReviews(own.reviews, incoming.reviews),
    days,
    xp: own.xp + incoming.xp,
    goal: own.goal ?? incoming.goal,
    solved: { ...own.solved, ...incoming.solved },
    ...(own.solvedAt || incoming.solvedAt ? { solvedAt: { ...own.solvedAt, ...incoming.solvedAt } } : {}),
    stamps: { ...own.stamps, ...incoming.stamps },
    ...(takesPlan ? { plan: incoming.plan, planDirty: own.planDirty || incoming.planDirty } : {}),
  };
}
