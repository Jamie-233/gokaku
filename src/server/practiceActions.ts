"use server";

import { hasLocale } from "next-intl";
import { parseAttemptSource } from "@/domain/attemptSource";
import { routing } from "@/i18n/routing";
import { getSignedInUser } from "./access";
import { mergeLocalAttempts, type LocalAttemptInput } from "./attempts";
import { gradeAnswer, type GradedAnswer } from "./practiceContent";

const QUESTION_ID_PATTERN = /^N[1-5]-(VOC|GRA|REA|LIS)-[0-9]{4}$/;

export async function checkAnswer(
  questionId: unknown,
  choice: unknown,
  locale: unknown,
  source?: unknown,
): Promise<GradedAnswer | null> {
  if (typeof questionId !== "string" || !QUESTION_ID_PATTERN.test(questionId)) return null;
  if (typeof choice !== "number" || !Number.isInteger(choice) || choice < 1 || choice > 4) return null;
  if (typeof locale !== "string" || !hasLocale(routing.locales, locale)) return null;
  return gradeAnswer(questionId, choice, locale, parseAttemptSource(source) ?? "practice");
}

export async function syncLocalProgress(rawEntries: unknown): Promise<{ synced: number; ok: boolean }> {
  const user = await getSignedInUser();
  if (!user || !Array.isArray(rawEntries)) return { synced: 0, ok: false };
  const entries: LocalAttemptInput[] = [];
  for (const item of rawEntries) {
    if (typeof item !== "object" || item === null) continue;
    const candidate = item as { questionId?: unknown; choice?: unknown; correct?: unknown; answeredAt?: unknown; source?: unknown };
    if (typeof candidate.questionId !== "string" || !QUESTION_ID_PATTERN.test(candidate.questionId)) continue;
    if (typeof candidate.choice !== "number" || !Number.isInteger(candidate.choice) || candidate.choice < 1 || candidate.choice > 4) continue;
    if (typeof candidate.correct !== "boolean") continue;
    entries.push({
      questionId: candidate.questionId,
      choice: candidate.choice,
      correct: candidate.correct,
      answeredAt: typeof candidate.answeredAt === "string" ? candidate.answeredAt : undefined,
      source: parseAttemptSource(candidate.source) ?? "practice",
    });
  }
  if (entries.length === 0) return { synced: 0, ok: true };
  return mergeLocalAttempts(user.id, entries);
}
