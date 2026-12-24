import type { ExamId } from "../domain/exams.ts";
import { matchesMistakeFilter, type MistakeFilter } from "./mistakeFilter.ts";
import type { Progress } from "./progress.ts";

export type ReviewOutlook =
  | { kind: "finished" }
  | { kind: "otherTypes" }
  | { kind: "scheduled"; count: number; nextDueAt: number };

export function reviewOutlook(progress: Progress, exam: ExamId, filter: MistakeFilter | null): ReviewOutlook {
  const all = Object.values(progress.reviews);
  const waiting = all.filter((item) => matchesMistakeFilter(exam, item, filter));
  if (waiting.length > 0) {
    return { kind: "scheduled", count: waiting.length, nextDueAt: Math.min(...waiting.map((item) => item.dueAt)) };
  }
  return all.some((item) => matchesMistakeFilter(exam, item, null)) ? { kind: "otherTypes" } : { kind: "finished" };
}
