import type { Progress, ReviewItem } from "./progress";

export type LocalSyncEntry = {
  questionId: string;
  choice: number;
  correct: boolean;
};

function missedChoice({ choice, snapshot }: ReviewItem): number {
  const saved = Number.isInteger(choice) ? Number(choice) : 0;
  if (saved >= 1 && saved <= snapshot.choices.length && saved !== snapshot.answer) return saved;
  return snapshot.answer === 1 ? 2 : 1;
}

export function buildLocalSyncEntries(progress: Progress): LocalSyncEntry[] {
  const entries: LocalSyncEntry[] = [];
  for (const item of Object.values(progress.reviews)) {
    entries.push({ questionId: item.questionId, choice: missedChoice(item), correct: false });
  }
  for (const questionId of Object.keys(progress.solved)) {
    if (progress.reviews[questionId]) continue;
    entries.push({ questionId, choice: 1, correct: true });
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
