import type { StudyStatus } from "./model";

export type SrsRating = "again" | "hard" | "good" | "easy";

export type MemoryStrength = "new" | "weak" | "medium" | "strong";

export type SrsCardState = {
  dueAt: number;
  intervalDays: number;
  ease: number;
  reps: number;
  lapses: number;
  lastReviewedAt: number;
};

export type SrsMap = Record<string, SrsCardState>;

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const MIN_EASE = 1.3;
const DEFAULT_EASE = 2.5;
const AGAIN_DELAY_MINUTES = 10;
const MAX_INTERVAL_DAYS = 180;

export function gradeSrsCard(
  current: SrsCardState | undefined,
  rating: SrsRating,
  nowMs: number,
): SrsCardState {
  const ease = current?.ease ?? DEFAULT_EASE;
  const interval = current?.intervalDays ?? 0;
  const reps = current?.reps ?? 0;
  const lapses = current?.lapses ?? 0;

  if (rating === "again") {
    return {
      dueAt: nowMs + AGAIN_DELAY_MINUTES * MINUTE_MS,
      intervalDays: 0,
      ease: Math.max(MIN_EASE, Number((ease - 0.2).toFixed(2))),
      reps: 0,
      lapses: lapses + 1,
      lastReviewedAt: nowMs,
    };
  }

  if (rating === "hard") {
    const nextDays = reps === 0 ? 1 : Math.min(MAX_INTERVAL_DAYS, Math.max(1, Math.round(interval * 1.2)));
    return {
      dueAt: nowMs + nextDays * DAY_MS,
      intervalDays: nextDays,
      ease: Math.max(MIN_EASE, Number((ease - 0.15).toFixed(2))),
      reps: reps + 1,
      lapses,
      lastReviewedAt: nowMs,
    };
  }

  if (rating === "good") {
    const nextDays =
      reps === 0
        ? 1
        : reps === 1
          ? 3
          : Math.min(MAX_INTERVAL_DAYS, Math.max(interval + 1, Math.round(interval * ease)));
    return {
      dueAt: nowMs + nextDays * DAY_MS,
      intervalDays: nextDays,
      ease,
      reps: reps + 1,
      lapses,
      lastReviewedAt: nowMs,
    };
  }

  const nextEase = Number((ease + 0.15).toFixed(2));
  const nextDays =
    reps === 0
      ? 4
      : reps === 1
        ? 7
        : Math.min(MAX_INTERVAL_DAYS, Math.max(interval + 2, Math.round(interval * nextEase * 1.3)));
  return {
    dueAt: nowMs + nextDays * DAY_MS,
    intervalDays: nextDays,
    ease: nextEase,
    reps: reps + 1,
    lapses,
    lastReviewedAt: nowMs,
  };
}

export function isSrsDue(card: SrsCardState | undefined, nowMs: number): boolean {
  return card !== undefined && card.dueAt <= nowMs;
}

export function memoryStrength(
  card: SrsCardState | undefined,
  status: StudyStatus | undefined,
): MemoryStrength {
  if (!card) {
    if (status === "mastered") return "strong";
    if (status === "learning") return "weak";
    return "new";
  }
  if (card.reps === 0 || card.intervalDays < 3) return "weak";
  if (card.intervalDays < 14) return "medium";
  return "strong";
}

export function studyStatusFromSrs(card: SrsCardState, rating: SrsRating): StudyStatus {
  if (rating === "again") return "learning";
  if (rating === "easy" || (card.reps >= 2 && card.intervalDays >= 7)) return "mastered";
  return "learning";
}

export function buildSrsQueue<T extends { id: string }>(
  entries: readonly T[],
  srs: SrsMap,
  progress: Record<string, StudyStatus>,
  nowMs: number,
): { due: T[]; learning: T[]; fresh: T[]; queue: T[] } {
  const due: T[] = [];
  const learning: T[] = [];
  const fresh: T[] = [];

  for (const entry of entries) {
    const card = srs[entry.id];
    const status = progress[entry.id];
    if (isSrsDue(card, nowMs)) {
      due.push(entry);
    } else if (!card && status === "learning") {
      learning.push(entry);
    } else if (!card && status !== "mastered") {
      fresh.push(entry);
    }
  }

  due.sort((a, b) => (srs[a.id]?.dueAt ?? 0) - (srs[b.id]?.dueAt ?? 0));
  return { due, learning, fresh, queue: [...due, ...learning, ...fresh] };
}

export type IntervalPreview = {
  minutes: number | null;
  days: number | null;
};

export function previewIntervals(
  current: SrsCardState | undefined,
  nowMs: number,
): Record<SrsRating, IntervalPreview> {
  const make = (rating: SrsRating): IntervalPreview => {
    const next = gradeSrsCard(current, rating, nowMs);
    if (next.intervalDays === 0) return { minutes: AGAIN_DELAY_MINUTES, days: null };
    return { minutes: null, days: next.intervalDays };
  };
  return {
    again: make("again"),
    hard: make("hard"),
    good: make("good"),
    easy: make("easy"),
  };
}
