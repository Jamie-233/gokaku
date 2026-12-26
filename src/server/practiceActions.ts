"use server";

import { hasLocale } from "next-intl";
import { parseAttemptSource } from "@/domain/attemptSource";
import { parseContentId, parseExamId } from "@/domain/exams";
import { routing } from "@/i18n/routing";
import type { AnswerTerms } from "@/study/answerTerms";
import { getSignedInUser } from "./access";
import { mergeLocalAttempts, type LocalAttemptInput } from "./attempts";
import { gradeAnswer, loadHomeSample, loadQuestionScene, type GradedAnswer, type HomeSampleData } from "./practiceContent";

export async function fetchHomeSample(exam: unknown): Promise<HomeSampleData | null> {
  if (typeof exam !== "string") return null;
  const id = parseExamId(exam);
  return id ? loadHomeSample(id) : null;
}

export async function checkAnswer(
  questionId: unknown,
  choice: unknown,
  locale: unknown,
  source?: unknown,
  learnerId?: unknown,
): Promise<GradedAnswer | null> {
  if (typeof questionId !== "string" || parseContentId(questionId)?.kind !== "question") return null;
  if (typeof choice !== "number" || !Number.isInteger(choice) || choice < 1 || choice > 4) return null;
  if (typeof locale !== "string" || !hasLocale(routing.locales, locale)) return null;
  return gradeAnswer(questionId, choice, locale, parseAttemptSource(source) ?? "practice", learnerId);
}

export async function loadAnswerTerms(questionId: unknown, choice: unknown, locale: unknown): Promise<AnswerTerms | null> {
  return (await checkAnswer(questionId, choice, locale, "mistakes", null))?.terms ?? null;
}

export async function revealScene(questionId: unknown): Promise<string | null> {
  if (typeof questionId !== "string" || parseContentId(questionId)?.kind !== "question") return null;
  return loadQuestionScene(questionId);
}

export async function syncLocalProgress(rawEntries: unknown, learnerId: unknown): Promise<{ synced: number; ok: boolean }> {
  const user = await getSignedInUser();
  if (!user || user.id !== learnerId || !Array.isArray(rawEntries)) return { synced: 0, ok: false };
  const entries: LocalAttemptInput[] = [];
  for (const item of rawEntries) {
    if (typeof item !== "object" || item === null) continue;
    const candidate = item as {
      questionId?: unknown;
      choice?: unknown;
      correct?: unknown;
      answeredAt?: unknown;
      checkpoint?: unknown;
      source?: unknown;
    };
    if (typeof candidate.questionId !== "string" || parseContentId(candidate.questionId)?.kind !== "question") continue;
    if (typeof candidate.choice !== "number" || !Number.isInteger(candidate.choice) || candidate.choice < 1 || candidate.choice > 4) continue;
    if (typeof candidate.correct !== "boolean") continue;
    entries.push({
      questionId: candidate.questionId,
      choice: candidate.choice,
      correct: candidate.correct,
      answeredAt: typeof candidate.answeredAt === "string" ? candidate.answeredAt : undefined,
      checkpoint: candidate.checkpoint,
      source: parseAttemptSource(candidate.source) ?? "practice",
    });
  }
  if (entries.length === 0) return { synced: 0, ok: true };
  return mergeLocalAttempts(user.id, entries);
}
