import { isValidTimestamp, reviewProgressedAt, REVIEW_INTERVALS, type Progress, type ReviewItem } from "./progress";

export type LocalReviewCheckpoint = {
  stage: number;
  dueAt: string;
  misses: number;
  progressedAt: string;
};

export type LocalSyncEntry = {
  questionId: string;
  choice: number;
  correct: boolean;
  answeredAt?: string;
  checkpoint?: LocalReviewCheckpoint;
};

function savedMissedChoice({ choice, snapshot }: ReviewItem): number | undefined {
  const saved = Number.isInteger(choice) ? Number(choice) : 0;
  const choices = Array.isArray(snapshot?.choices) ? snapshot.choices : [];
  if (saved >= 1 && saved <= choices.length && saved !== snapshot.answer) return saved;
  return undefined;
}

function isoTimestamp(value: unknown): string | undefined {
  return isValidTimestamp(value) ? new Date(value).toISOString() : undefined;
}

function localCheckpoint(item: ReviewItem): LocalReviewCheckpoint | undefined {
  if (!Number.isInteger(item.stage) || item.stage <= 0 || item.stage >= REVIEW_INTERVALS.length) return undefined;
  if (!Number.isInteger(item.misses) || item.misses < 1 || !isValidTimestamp(item.dueAt)) return undefined;
  const progressedAt = isoTimestamp(reviewProgressedAt(item));
  if (!progressedAt) return undefined;
  return {
    stage: item.stage,
    dueAt: new Date(item.dueAt).toISOString(),
    misses: item.misses,
    progressedAt,
  };
}

export function buildLocalSyncEntries(progress: Progress): LocalSyncEntry[] {
  const entries: LocalSyncEntry[] = [];
  for (const item of Object.values(progress.reviews)) {
    const checkpoint = localCheckpoint(item);
    const choice = savedMissedChoice(item);
    const answeredAt = !checkpoint || choice !== undefined ? isoTimestamp(item.answeredAt) : undefined;
    entries.push({
      questionId: item.questionId,
      choice: choice ?? (item.snapshot?.answer === 1 ? 2 : 1),
      correct: false,
      ...(answeredAt ? { answeredAt } : {}),
      ...(checkpoint ? { checkpoint } : {}),
    });
  }
  for (const questionId of Object.keys(progress.solved)) {
    if (progress.reviews[questionId]) continue;
    const answeredAt = isoTimestamp(progress.solvedAt?.[questionId]);
    entries.push({
      questionId,
      choice: 1,
      correct: true,
      ...(answeredAt ? { answeredAt } : {}),
    });
  }
  return entries;
}

export function buildSyncSignature(entries: readonly Pick<LocalSyncEntry, "questionId" | "correct" | "checkpoint">[]): string {
  return entries
    .map(({ questionId, correct, checkpoint }) =>
      `${questionId}:${correct ? 1 : 0}${checkpoint ? `:${checkpoint.stage}:${checkpoint.dueAt}` : ""}`,
    )
    .sort()
    .join(",");
}

export function syncMarkerKey(userId: string): string {
  return `gokaku:synced:v2:${userId}`;
}
