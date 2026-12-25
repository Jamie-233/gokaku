import { examOfQuestion, parseContentId, type ExamId } from "@/domain/exams";
import { jstDay } from "@/practice/progress";

export type AnsweredAt = { questionId: string; answeredAt: number };

export type DueMistake = { questionId: string; dueAt: number };

export type CloudStudy = {
  answeredToday: number;
  latest: Partial<Record<ExamId, AnsweredAt>>;
  mistakes: DueMistake[];
};

export function examMistakes(cloud: CloudStudy, exam: ExamId): DueMistake[] {
  return cloud.mistakes.filter(({ questionId }) => examOfQuestion(questionId) === exam);
}

export function summarizeCloudStudy(attempts: readonly AnsweredAt[], mistakes: DueMistake[], now: number): CloudStudy {
  const latest: CloudStudy["latest"] = {};
  for (const attempt of attempts) {
    const exam = parseContentId(attempt.questionId)?.exam;
    if (exam && attempt.answeredAt > (latest[exam]?.answeredAt ?? 0)) latest[exam] = attempt;
  }
  const today = jstDay(now);
  return { answeredToday: attempts.filter(({ answeredAt }) => jstDay(answeredAt) === today).length, latest, mistakes };
}
