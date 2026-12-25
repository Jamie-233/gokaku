import type { ExamId } from "../domain/exams.ts";
import { matchesMistakeFilter, type FilterableMistake, type MistakeFilter } from "./mistakeFilter.ts";
import { dueFirst } from "./progress.ts";

export type ScheduledMistake = FilterableMistake & { dueAt: number };

export type ReviewOutlook =
  | { kind: "finished" }
  | { kind: "otherTypes" }
  | { kind: "scheduled"; count: number; nextDueAt: number };

export function reviewQueue<T extends ScheduledMistake>(items: readonly T[], exam: ExamId, filter: MistakeFilter | null, now: number): T[] {
  return dueFirst(items, now).filter((item) => matchesMistakeFilter(exam, item, filter));
}

export function reviewOutlook(items: readonly ScheduledMistake[], exam: ExamId, filter: MistakeFilter | null): ReviewOutlook {
  const waiting = items.filter((item) => matchesMistakeFilter(exam, item, filter));
  if (waiting.length > 0) {
    return { kind: "scheduled", count: waiting.length, nextDueAt: Math.min(...waiting.map((item) => item.dueAt)) };
  }
  return items.some((item) => matchesMistakeFilter(exam, item, null)) ? { kind: "otherTypes" } : { kind: "finished" };
}
