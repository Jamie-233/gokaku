import { isValidTimestamp, type Progress, type ReviewItem } from "./progress";

export type LocalSyncEntry = {
  questionId: string;
  choice: number;
  correct: boolean;
  answeredAt?: string;
};

function missedChoice({ choice, snapshot }: ReviewItem): number {
  const saved = Number.isInteger(choice) ? Number(choice) : 0;
  if (saved >= 1 && saved <= snapshot.choices.length && saved !== snapshot.answer) return saved;
  return snapshot.answer === 1 ? 2 : 1;
}

function isoTimestamp(value: unknown): string | undefined {
  return isValidTimestamp(value) ? new Date(value).toISOString() : undefined;
}

export function buildLocalSyncEntries(progress: Progress): LocalSyncEntry[] {
  const entries: LocalSyncEntry[] = [];
  for (const item of Object.values(progress.reviews)) {
    const answeredAt = isoTimestamp(item.answeredAt);
    entries.push({
      questionId: item.questionId,
      choice: missedChoice(item),
      correct: false,
      ...(answeredAt ? { answeredAt } : {}),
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

export function buildSyncSignature(entries: readonly Pick<LocalSyncEntry, "questionId" | "correct">[]): string {
  return entries
    .map((entry) => `${entry.questionId}:${entry.correct ? 1 : 0}`)
    .sort()
    .join(",");
}

export function syncMarkerKey(userId: string): string {
  return `gokaku:synced:v2:${userId}`;
}
