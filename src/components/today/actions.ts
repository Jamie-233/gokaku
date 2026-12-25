"use server";

import { getSignedInUser } from "@/server/access";
import { loadAttempts } from "@/server/attempts";
import { listReservedMockQuestionIds } from "@/server/mockContent";
import { loadPracticeSet } from "@/server/practiceContent";
import { freshSetHref, parseSetHref } from "./freshSet";

const MAX_ANSWERED_IDS = 5000;

export async function findFreshSet(href: unknown, answeredIds: unknown): Promise<string | null> {
  const request = typeof href === "string" ? parseSetHref(href) : null;
  if (!request || !Array.isArray(answeredIds)) return null;
  const known = answeredIds.slice(0, MAX_ANSWERED_IDS).filter((id): id is string => typeof id === "string");
  const user = await getSignedInUser();
  const [set, reserved, answered] = await Promise.all([
    loadPracticeSet(request.scope),
    listReservedMockQuestionIds(request.scope),
    user ? loadAttempts(user.id) : null,
  ]);
  if (set.questions.length === 0) return null;
  return freshSetHref(request, set.questions, reserved, [...known, ...(answered ?? []).map((row) => row.question_id)], Date.now());
}
