import { EXAMS, type ExamId } from "./exams.ts";

export type CurrentExam = { exam: ExamId; target: string };

export type ExamWish = { exam?: string | null; level?: string | null };

function normalized(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function knownTarget(exam: ExamId, { level }: ExamWish): string | undefined {
  return EXAMS[exam].targets.find((target) => target === normalized(level));
}

export function resolveCurrentExam({
  asked,
  remembered,
  live,
}: {
  asked: ExamWish;
  remembered: ExamWish;
  live: readonly ExamId[];
}): CurrentExam | null {
  const openExam = (wish: ExamWish) => live.find((id) => id === normalized(wish.exam));
  const exam = openExam(asked) ?? openExam(remembered) ?? live[0];
  if (!exam) return null;
  const { targets, startingTarget } = EXAMS[exam];
  return { exam, target: knownTarget(exam, asked) ?? knownTarget(exam, remembered) ?? startingTarget ?? targets[0] ?? "" };
}

export function savedTarget(current: CurrentExam, asked: ExamWish, saved: string | null): CurrentExam {
  return saved && !knownTarget(current.exam, asked) ? { ...current, target: saved } : current;
}

export function targetChoices({ exam, target }: CurrentExam): string[] {
  const { targets } = EXAMS[exam];
  if (!target || targets.includes(target)) return [...targets];
  return [...targets, target].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
}

export function firstSetHref({ exam, target }: CurrentExam): string {
  return EXAMS[exam].firstSet?.(target) ?? `/${exam}`;
}
