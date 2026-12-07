"use server";

import { hasLocale } from "next-intl";
import { parseLevel, type Level } from "@/domain/jlpt";
import { totalMinutes } from "@/domain/jlptExam";
import { canStartMode } from "@/domain/mockAccess";
import { examAcceptsAnswers, parseMockMode, type MockMode } from "@/domain/mockMode";
import { routing } from "@/i18n/routing";
import { createServiceClient } from "./admin";
import { getSignedInUser } from "./access";
import { claimFreeExamRun } from "./mockAccess";
import { gradeAndSaveMockExam, loadMockExam, loadOpenMockSession } from "./mockContent";

const MOCK_ID_PATTERN = /^n[1-5]-[0-9]{2}$/;
const UUID_PATTERN = /^[0-9a-f-]{36}$/i;
const QUESTION_ID_PATTERN = /^N[1-5]-(VOC|GRA|REA|LIS)-[0-9]{4}$/;

export type MockSessionClock = {
  sessionId: string | null;
  mode: MockMode;
  startedAt: number;
  serverNow: number;
};

export type MockSessionStart = { kind: "started"; clock: MockSessionClock } | { kind: "denied" } | { kind: "failed" };

export type MockSessionResume = { kind: "open"; clock: MockSessionClock } | { kind: "closed" };

function parseMockTarget(rawLevel: unknown, rawMockId: unknown): { level: Level; mockId: string } | null {
  if (typeof rawLevel !== "string" || typeof rawMockId !== "string") return null;
  const level = parseLevel(rawLevel);
  if (!level || !MOCK_ID_PATTERN.test(rawMockId) || !rawMockId.startsWith(`${level}-`)) return null;
  return { level, mockId: rawMockId };
}

function parseSessionId(raw: unknown): string | null {
  return typeof raw === "string" && UUID_PATTERN.test(raw) ? raw : null;
}

function parseAnswers(raw: unknown): Record<string, number> | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const clean: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!QUESTION_ID_PATTERN.test(key)) continue;
    if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 4) {
      clean[key] = value;
    }
  }
  return clean;
}

export async function startMockSession(rawLevel: unknown, rawMockId: unknown, rawMode: unknown): Promise<MockSessionStart> {
  const target = parseMockTarget(rawLevel, rawMockId);
  const mode = parseMockMode(rawMode);
  if (!target || !mode) return { kind: "failed" };
  const now = Date.now();
  const unrecorded: MockSessionStart = { kind: "started", clock: { sessionId: null, mode, startedAt: now, serverNow: now } };

  const loaded = await loadMockExam(target.level, target.mockId);
  if (loaded.kind === "notFound") return { kind: "failed" };
  if (loaded.kind === "locked" || !canStartMode(loaded.access, mode)) return { kind: "denied" };

  const user = await getSignedInUser();
  if (mode === "exam" && loaded.access.exam.kind === "free") {
    if (!user || !(await claimFreeExamRun(user.id, target.level))) return { kind: "denied" };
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

export async function resumeMockSession(rawLevel: unknown, rawMockId: unknown, rawSessionId: unknown): Promise<MockSessionResume> {
  const target = parseMockTarget(rawLevel, rawMockId);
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

export async function saveExamCheckpoint(input: {
  level: unknown;
  mockId: unknown;
  sessionId: unknown;
  answers: unknown;
}): Promise<{ saved: boolean }> {
  const target = parseMockTarget(input.level, input.mockId);
  const sessionId = parseSessionId(input.sessionId);
  const answers = parseAnswers(input.answers);
  if (!target || !sessionId || !answers) return { saved: false };
  const user = await getSignedInUser();
  if (!user) return { saved: false };
  const session = await loadOpenMockSession(user.id, target.mockId, sessionId);
  if (!session || session.mode !== "exam") return { saved: false };
  if (!examAcceptsAnswers(session.startedAt, totalMinutes(target.level), Date.now())) return { saved: false };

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
  level: unknown;
  mockId: unknown;
  answers: unknown;
  mode: unknown;
  locale: unknown;
  sessionId?: unknown;
}) {
  const target = parseMockTarget(input.level, input.mockId);
  if (!target) return null;
  if (typeof input.locale !== "string" || !hasLocale(routing.locales, input.locale)) return null;
  const answers = parseAnswers(input.answers);
  if (!answers) return null;

  return gradeAndSaveMockExam({
    level: target.level,
    mockId: target.mockId,
    answers,
    mode: parseMockMode(input.mode) ?? "study",
    locale: input.locale,
    sessionId: parseSessionId(input.sessionId),
  });
}
