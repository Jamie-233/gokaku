import type { ExamId } from "@/domain/exams";
import type { PracticeQuestion } from "@/server/practiceContent";

export const SAMPLE_EXAMS = 3;

export type HomeSample = { exam: ExamId; label: string; question: PracticeQuestion };

export type HomeSampleCache = Readonly<Partial<Record<ExamId, HomeSample | null>>>;

export function leadingSampleExams(live: readonly ExamId[], limit = SAMPLE_EXAMS): ExamId[] {
  return live.slice(0, limit);
}

export function activeHomeSample(initial: readonly HomeSample[], fetched: HomeSampleCache, currentExam: ExamId): HomeSample | null {
  return initial.find(({ exam }) => exam === currentExam) ?? fetched[currentExam] ?? null;
}

export function visibleHomeSamples(initial: readonly HomeSample[], fetched: HomeSampleCache, currentExam: ExamId): HomeSample[] {
  if (initial.some(({ exam }) => exam === currentExam)) return [...initial];
  const loaded = fetched[currentExam];
  return loaded ? [...initial, loaded] : [...initial];
}

export function needsHomeSample(initial: readonly HomeSample[], fetched: HomeSampleCache, currentExam: ExamId, hasSample: boolean): boolean {
  return hasSample && !initial.some(({ exam }) => exam === currentExam) && !Object.hasOwn(fetched, currentExam);
}
