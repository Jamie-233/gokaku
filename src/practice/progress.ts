import type { Level, Section } from "../domain/jlpt.ts";
import type { LanguageCode } from "../i18n/languages.ts";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const JST_OFFSET = 9 * HOUR;

export const REVIEW_INTERVALS = [4 * HOUR, DAY, 3 * DAY, 7 * DAY] as const;

export const DAILY_GOAL = 10;

export type QuestionSnapshot = {
  stem: string;
  choices: string[];
  answer: number;
  explanation: string;
  explanationLanguage?: LanguageCode;
  passage: string | null;
};

export type ReviewItem = {
  questionId: string;
  level: Level;
  section: Section;
  stage: number;
  dueAt: number;
  misses: number;
  snapshot: QuestionSnapshot;
};

export type Progress = {
  version: 1;
  reviews: Record<string, ReviewItem>;
  days: Record<string, number>;
};

export type AnsweredQuestion = {
  questionId: string;
  level: Level;
  section: Section;
  correct: boolean;
  snapshot: QuestionSnapshot;
};

export const emptyProgress: Progress = { version: 1, reviews: {}, days: {} };

export function jstDay(now: number): string {
  return new Date(now + JST_OFFSET).toISOString().slice(0, 10);
}

export function jstHour(now: number): number {
  return new Date(now + JST_OFFSET).getUTCHours();
}

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([candidate]) => candidate !== key));
}

function nextReviews(reviews: Progress["reviews"], answered: AnsweredQuestion, now: number): Progress["reviews"] {
  const existing = reviews[answered.questionId];
  if (!answered.correct) {
    return {
      ...reviews,
      [answered.questionId]: {
        questionId: answered.questionId,
        level: answered.level,
        section: answered.section,
        stage: 0,
        dueAt: now + REVIEW_INTERVALS[0],
        misses: (existing?.misses ?? 0) + 1,
        snapshot: answered.snapshot,
      },
    };
  }
  if (!existing || existing.dueAt > now) return reviews;
  const stage = existing.stage + 1;
  if (stage >= REVIEW_INTERVALS.length) return withoutKey(reviews, answered.questionId);
  return { ...reviews, [answered.questionId]: { ...existing, stage, dueAt: now + REVIEW_INTERVALS[stage] } };
}

export function recordAnswer(progress: Progress, answered: AnsweredQuestion, now: number): Progress {
  const day = jstDay(now);
  return {
    version: 1,
    reviews: nextReviews(progress.reviews, answered, now),
    days: { ...progress.days, [day]: (progress.days[day] ?? 0) + 1 },
  };
}

export function dueReviews(progress: Progress, now: number): ReviewItem[] {
  return Object.values(progress.reviews)
    .filter((item) => item.dueAt <= now)
    .sort((a, b) => a.dueAt - b.dueAt);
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

export function parseProgress(raw: unknown): Progress {
  if (typeof raw !== "object" || raw === null || (raw as { version?: unknown }).version !== 1) return emptyProgress;
  const candidate = raw as Partial<Progress>;
  return {
    version: 1,
    reviews: typeof candidate.reviews === "object" && candidate.reviews !== null ? candidate.reviews : {},
    days: typeof candidate.days === "object" && candidate.days !== null ? candidate.days : {},
  };
}
