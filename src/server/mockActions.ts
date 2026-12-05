"use server";

import { hasLocale } from "next-intl";
import { parseScope } from "@/domain/access";
import { parseLevel } from "@/domain/jlpt";
import { routing } from "@/i18n/routing";
import { createServiceClient } from "./admin";
import { getSignedInUser, hasAccess } from "./access";
import { gradeAndSaveMockExam, loadMockExam } from "./mockContent";

const MOCK_ID_PATTERN = /^n[1-5]-[0-9]{2}$/;
const UUID_PATTERN = /^[0-9a-f-]{36}$/i;

export async function startMockSession(rawLevel: unknown, rawMockId: unknown): Promise<{ sessionId: string | null }> {
  if (typeof rawLevel !== "string" || typeof rawMockId !== "string") return { sessionId: null };
  const level = parseLevel(rawLevel);
  if (!level || !MOCK_ID_PATTERN.test(rawMockId) || !rawMockId.startsWith(`${level}-`)) return { sessionId: null };

  const loaded = await loadMockExam(level, rawMockId);
  if (loaded.kind !== "ready" || loaded.source !== "database") return { sessionId: null };

  const user = await getSignedInUser();
  if (!user) return { sessionId: null };
  const scope = parseScope(`mock:${rawMockId}`);
  if (!loaded.isFree && (!scope || !(await hasAccess(user, scope)))) return { sessionId: null };

  const service = createServiceClient();
  if (!service) return { sessionId: null };
  const { data } = await service
    .from("mock_sessions")
    .insert({ user_id: user.id, mock_id: rawMockId, status: "in_progress" })
    .select("id")
    .single();
  return { sessionId: data?.id ? String(data.id) : null };
}

export async function submitMockExam(input: {
  level: unknown;
  mockId: unknown;
  answers: unknown;
  locale: unknown;
  sessionId?: unknown;
}) {
  if (typeof input.level !== "string" || typeof input.mockId !== "string") return null;
  const level = parseLevel(input.level);
  if (!level || !MOCK_ID_PATTERN.test(input.mockId) || !input.mockId.startsWith(`${level}-`)) return null;
  if (typeof input.locale !== "string" || !hasLocale(routing.locales, input.locale)) return null;
  if (typeof input.answers !== "object" || input.answers === null || Array.isArray(input.answers)) return null;

  const cleanAnswers: Record<string, number> = {};
  for (const [key, value] of Object.entries(input.answers as Record<string, unknown>)) {
    if (!/^N[1-5]-(VOC|GRA|REA|LIS)-[0-9]{4}$/.test(key)) continue;
    if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 4) {
      cleanAnswers[key] = value;
    }
  }
  const sessionId = typeof input.sessionId === "string" && UUID_PATTERN.test(input.sessionId) ? input.sessionId : null;

  return gradeAndSaveMockExam({
    level,
    mockId: input.mockId,
    answers: cleanAnswers,
    locale: input.locale,
    sessionId,
  });
}
