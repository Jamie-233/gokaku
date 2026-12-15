import { parseContentId, type ExamId } from "../domain/exams.ts";
import { toeicPartOfQuestionType, toeicPartSlug, type ToeicPartNumber } from "../domain/toeic.ts";
import type { ReviewItem } from "./progress.ts";

export const WEAK_SPOT_WINDOW_DAYS = 30;
export const WEAK_SPOT_MIN_ATTEMPTS = 10;
export const WEAK_SPOT_MARGIN = 10;
export const WEAK_SPOT_LIMIT = 3;

export type QuestionType = { exam: ExamId; level: string; section: string; part?: ToeicPartNumber };

export type TypeTally = QuestionType & { attempts: number; correct: number };

export type WeakSpot = QuestionType & { attempts: number; accuracy: number | null };

export type WeakSpotsView = { spots: WeakSpot[]; locked: boolean };

export function typeKey({ exam, level, section, part }: QuestionType): string {
  return part === undefined ? `${exam}:${level}:${section}` : `${exam}:${level}:${section}:part-${part}`;
}

export function tallyAttempts(rows: readonly { questionId: string; correct: boolean; questionType?: string | null }[]): TypeTally[] {
  const tallies = new Map<string, TypeTally>();
  for (const row of rows) {
    const id = parseContentId(row.questionId);
    if (!id || id.kind !== "question" || !id.section) continue;
    const part = id.exam === "toeic" && row.questionType ? toeicPartOfQuestionType(row.questionType) : null;
    const type: QuestionType =
      part === null ? { exam: id.exam, level: id.level, section: id.section } : { exam: id.exam, level: id.level, section: id.section, part };
    const key = typeKey(type);
    const tally = tallies.get(key) ?? { ...type, attempts: 0, correct: 0 };
    tally.attempts += 1;
    if (row.correct) tally.correct += 1;
    tallies.set(key, tally);
  }
  return [...tallies.values()];
}

export function pickWeakSpots(tallies: readonly TypeTally[]): WeakSpot[] {
  const attempts = tallies.reduce((sum, row) => sum + row.attempts, 0);
  if (attempts === 0) return [];
  const overall = (tallies.reduce((sum, row) => sum + row.correct, 0) / attempts) * 100;
  return tallies
    .filter((row) => row.attempts >= WEAK_SPOT_MIN_ATTEMPTS)
    .map((row) => ({
      exam: row.exam,
      level: row.level,
      section: row.section,
      ...(row.part === undefined ? {} : { part: row.part }),
      attempts: row.attempts,
      accuracy: (row.correct / row.attempts) * 100,
    }))
    .filter((row) => row.accuracy <= overall - WEAK_SPOT_MARGIN)
    .sort((a, b) => a.accuracy - b.accuracy || typeKey(a).localeCompare(typeKey(b)))
    .slice(0, WEAK_SPOT_LIMIT)
    .map((row) => ({ ...row, accuracy: Math.round(row.accuracy) }));
}

export function visibleWeakSpots(spots: readonly WeakSpot[], access: readonly boolean[]): WeakSpotsView {
  const firstLocked = access.findIndex((open) => !open);
  return {
    spots: spots.flatMap((spot, index) => {
      if (access[index]) return [spot];
      return index === firstLocked ? [{ ...spot, accuracy: null }] : [];
    }),
    locked: firstLocked !== -1,
  };
}

export type LocalWeakSpot = QuestionType & { misses: number };

export function localWeakSpot(
  reviews: readonly (Pick<ReviewItem, "level" | "section" | "misses"> & { questionId?: string })[],
  examFilter?: ExamId,
): LocalWeakSpot | null {
  const tallies = new Map<string, LocalWeakSpot>();
  for (const item of reviews) {
    const parsed = item.questionId ? parseContentId(item.questionId) : null;
    const exam = parsed?.exam ?? "jlpt";
    if (examFilter && exam !== examFilter) continue;
    const type: QuestionType = { exam, level: parsed?.level ?? item.level, section: parsed?.section ?? item.section };
    const key = typeKey(type);
    tallies.set(key, { ...type, misses: (tallies.get(key)?.misses ?? 0) + item.misses });
  }
  return [...tallies.values()].sort((a, b) => b.misses - a.misses || typeKey(a).localeCompare(typeKey(b)))[0] ?? null;
}

export function practiceHref({ exam, level, section, part }: QuestionType): string {
  if (exam === "toeic") return part === undefined ? "/toeic" : `/toeic/practice/${toeicPartSlug(part)}`;
  return `/${exam}/${level}/practice/${section.toLowerCase()}`;
}
