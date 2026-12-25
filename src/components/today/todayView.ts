import type { RetestStep } from "@/components/home/monsters";
import { examMistakes, type CloudStudy } from "./cloudStudyModel";
import { EXAMS, examOfQuestion, parseContentId, type ExamId } from "@/domain/exams";
import { examHomeHref } from "@/practice/examContext";
import { reviewHref } from "@/practice/mistakeFilter";
import { DAILY_GOAL, answeredToday, dueFirst, dueReviewsForExam, type Progress } from "@/practice/progress";
import { nextJlptStep, nextToeicStep, roundOf, type TargetCounts } from "@/practice/shortSet";
import { goalMatchesResume, type GoalState } from "@/practice/studyGoal";
import { localWeakSpot } from "@/practice/weakSpots";

export type TodayInput = {
  exam: ExamId | null;
  now: number;
  progress: Progress;
  cloud: CloudStudy | null;
  goal: GoalState;
  resumeHref: string | null;
  diagnosed: string | null;
  counts: TargetCounts;
};

type Studying = { exam: ExamId; target: string | null; href: string; today: number };

export type TodayView =
  | { kind: "pick" }
  | (Studying & { kind: "first" | "resume" | "set" })
  | (Studying & { kind: "review"; due: number });

export function monsterStep(today: number): RetestStep {
  if (today <= 0) return 0;
  if (today >= DAILY_GOAL) return 3;
  return today * 2 < DAILY_GOAL ? 1 : 2;
}

function lastPractised(exam: ExamId, progress: Progress, cloud: CloudStudy | null): string | null {
  const answered: [string, number][] = [
    ...Object.values(progress.reviews).map((item): [string, number] => [item.questionId, item.answeredAt ?? 0]),
    ...Object.keys(progress.solved).map((id): [string, number] => [id, progress.solvedAt?.[id] ?? 0]),
  ];
  const latest = cloud?.latest[exam];
  if (latest) answered.push([latest.questionId, latest.answeredAt]);
  return answered
    .filter(([id]) => examOfQuestion(id) === exam)
    .reduce<[string, number] | null>((best, entry) => (best && best[1] >= entry[1] ? best : entry), null)?.[0] ?? null;
}

export function studyTarget(exam: ExamId, progress: Progress, cloud: CloudStudy | null, goal: GoalState): string | null {
  if (goal && goal !== "skip" && goal.target) return goal.target;
  const last = lastPractised(exam, progress, cloud);
  const level = last ? parseContentId(last)?.level : undefined;
  return level && EXAMS[exam].targets.includes(level) ? level : EXAMS[exam].startingTarget;
}

function dueCount(exam: ExamId, progress: Progress, cloud: CloudStudy | null, now: number): number {
  if (!cloud) return dueReviewsForExam(progress, exam, now).length;
  return dueFirst(examMistakes(cloud, exam), now).length;
}

function firstSetHref(exam: ExamId, target: string | null): string {
  const { firstSet } = EXAMS[exam];
  return firstSet && target ? firstSet(target) : examHomeHref(exam);
}

function nextSetHref(exam: ExamId, target: string | null, today: number, { progress, goal, diagnosed, counts }: TodayInput): string {
  const situation = { goal, due: 0, weak: localWeakSpot(Object.values(progress.reviews), exam), diagnosed, round: roundOf(today) };
  const step =
    exam === "jlpt"
      ? nextJlptStep(target ?? "", situation, true, EXAMS.jlpt.sections)
      : exam === "toeic"
        ? nextToeicStep(situation, counts)
        : null;
  return step?.kind === "set" ? step.href : firstSetHref(exam, target);
}

export function todayView(input: TodayInput): TodayView {
  const { exam, now, progress, cloud, goal, resumeHref } = input;
  if (!exam) return { kind: "pick" };
  const target = studyTarget(exam, progress, cloud, goal);
  const today = Math.max(answeredToday(progress, now), cloud?.answeredToday ?? 0);
  const studying = { exam, target, today };
  const due = dueCount(exam, progress, cloud, now);
  if (due > 0) return { ...studying, kind: "review", due, href: reviewHref(exam) };
  if (!lastPractised(exam, progress, cloud)) return { ...studying, kind: "first", href: firstSetHref(exam, target) };
  const unfinished = resumeHref?.includes("?set=") && goalMatchesResume(exam, goal, resumeHref) ? resumeHref : null;
  if (unfinished) return { ...studying, kind: "resume", href: unfinished };
  return { ...studying, kind: "set", href: nextSetHref(exam, target, today, input) };
}
