"use server";

import { hasLocale } from "next-intl";
import { parseContentId } from "@/domain/exams";
import { canStartMode } from "@/domain/mockAccess";
import { mockMinutes, parseMockTarget, type MockTarget } from "@/domain/mockExam";
import { examAcceptsAnswers, parseMockMode, type MockMode } from "@/domain/mockMode";
import { routing } from "@/i18n/routing";
import { createServiceClient } from "./admin";
import { getSignedInUser } from "./access";
import { claimFreeExamRun } from "./mockAccess";
import { gradeAndSaveMockExam, loadMockExam, loadOpenMockSession } from "./mockContent";

const UUID_PATTERN = /^[0-9a-f-]{36}$/i;

export type MockSessionClock = {
  sessionId: string | null;
  mode: MockMode;
  startedAt: number;
  serverNow: number;
};

export type MockSessionStart = { kind: "started"; clock: MockSessionClock } | { kind: "denied" } | { kind: "failed" };

export type MockSessionResume = { kind: "open"; clock: MockSessionClock } | { kind: "closed" };

function parseTarget(rawMockId: unknown): MockTarget | null {
  return typeof rawMockId === "string" ? parseMockTarget(rawMockId) : null;
}

function parseSessionId(raw: unknown): string | null {
  return typeof raw === "string" && UUID_PATTERN.test(raw) ? raw : null;
}

function parseAnswers(target: MockTarget, raw: unknown): Record<string, number> | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const clean: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const owner = parseContentId(key);
    if (owner?.kind !== "question" || owner.exam !== target.exam || owner.level !== target.level) continue;
    if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 4) {
      clean[key] = value;
    }
  }
  return clean;
}

export async function startMockSession(rawMockId: unknown, rawMode: unknown): Promise<MockSessionStart> {
  const target = parseTarget(rawMockId);
  const mode = parseMockMode(rawMode);
  if (!target || !mode) return { kind: "failed" };
  const now = Date.now();
  const unrecorded: MockSessionStart = { kind: "started", clock: { sessionId: null, mode, startedAt: now, serverNow: now } };

  const loaded = await loadMockExam(target.mockId);
  if (loaded.kind === "notFound") return { kind: "failed" };
  if (loaded.kind === "locked" || !canStartMode(loaded.access, mode)) return { kind: "denied" };

  const user = await getSignedInUser();
  if (mode === "exam" && loaded.access.exam.kind === "free") {
    if (!user || !(await claimFreeExamRun(user.id, target))) return { kind: "denied" };
  }
  if (loaded.source !== "database" || !user) return unrecorded;

  const service = createServiceClient();
  if (!service) return unrecorded;
  const { data } = await service
    .from("mock_sessions")
    .insert({ user_id: user.id, mock_id: target.mockId, mode, status: "in_progress" })
    .select("id, started_at")
    .single();
  if (!data?.id) return unrecorded;
  return {
    kind: "started",
    clock: { sessionId: String(data.id), mode, startedAt: Date.parse(String(data.started_at)), serverNow: Date.now() },
  };
}

export async function resumeMockSession(rawMockId: unknown, rawSessionId: unknown): Promise<MockSessionResume> {
  const target = parseTarget(rawMockId);
  const sessionId = parseSessionId(rawSessionId);
  if (!target || !sessionId) return { kind: "closed" };
  const user = await getSignedInUser();
  if (!user) return { kind: "closed" };
  const session = await loadOpenMockSession(user.id, target.mockId, sessionId);
  if (!session) return { kind: "closed" };
  return {
    kind: "open",
    clock: { sessionId: session.id, mode: session.mode, startedAt: session.startedAt, serverNow: Date.now() },
  };
}

export async function saveExamCheckpoint(input: { mockId: unknown; sessionId: unknown; answers: unknown }): Promise<{ saved: boolean }> {
  const target = parseTarget(input.mockId);
  const sessionId = parseSessionId(input.sessionId);
  const answers = target ? parseAnswers(target, input.answers) : null;
  if (!target || !sessionId || !answers) return { saved: false };
  const user = await getSignedInUser();
  if (!user) return { saved: false };
  const session = await loadOpenMockSession(user.id, target.mockId, sessionId);
  if (!session || session.mode !== "exam") return { saved: false };
  if (!examAcceptsAnswers(session.startedAt, mockMinutes(target), Date.now())) return { saved: false };

  const service = createServiceClient();
  if (!service) return { saved: false };
  const { error } = await service
    .from("mock_sessions")
    .update({ checkpoint_answers: answers })
    .eq("id", session.id)
    .eq("status", "in_progress");
  return { saved: !error };
}

export async function submitMockExam(input: {
  mockId: unknown;
  answers: unknown;
  mode: unknown;
  locale: unknown;
  sessionId?: unknown;
}) {
  const target = parseTarget(input.mockId);
  if (!target) return null;
  if (typeof input.locale !== "string" || !hasLocale(routing.locales, input.locale)) return null;
  const answers = parseAnswers(target, input.answers);
  if (!answers) return null;

  return gradeAndSaveMockExam({
    mockId: target.mockId,
    answers,
    mode: parseMockMode(input.mode) ?? "study",
    locale: input.locale,
    sessionId: parseSessionId(input.sessionId),
  });
}
