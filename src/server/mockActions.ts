"use server";

import { hasLocale } from "next-intl";
import { parseContentId } from "@/domain/exams";
import { canStartMode } from "@/domain/mockAccess";
import { mockMinutes, parseMockTarget, type MockTarget } from "@/domain/mockExam";
import { examAcceptsAnswers, parseMockMode, type MockMode } from "@/domain/mockMode";
import { routing } from "@/i18n/routing";
import { createServiceClient } from "./admin";
import { getSignedInUser } from "./access";
import { gradeAndSaveMockExam, loadMockExam, loadOpenSessionPaper, loadOpenMockSession, type MockPaper } from "./mockContent";

const UUID_PATTERN = /^[0-9a-f-]{36}$/i;
const PAPER_KEY_PATTERN = /^(?:[0-9a-f]{32}|session:[0-9a-f-]{36})$/i;

export type MockSessionClock = {
  sessionId: string | null;
  mode: MockMode;
  startedAt: number;
  serverNow: number;
};

export type MockSessionStart =
  | { kind: "started"; clock: MockSessionClock; paper: MockPaper }
  | { kind: "denied" }
  | { kind: "paperChanged" }
  | { kind: "failed" };

export type MockSessionResume =
  | { kind: "open"; clock: MockSessionClock; paper: MockPaper }
  | { kind: "closed" }
  | { kind: "signIn" }
  | { kind: "unavailable" }
  | { kind: "voided"; freeRunRestored: boolean };

function parseTarget(rawMockId: unknown): MockTarget | null {
  return typeof rawMockId === "string" ? parseMockTarget(rawMockId) : null;
}

function parseSessionId(raw: unknown): string | null {
  return typeof raw === "string" && UUID_PATTERN.test(raw) ? raw : null;
}

function parsePaperKey(raw: unknown): string | null {
  return typeof raw === "string" && PAPER_KEY_PATTERN.test(raw) ? raw : null;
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

type StartRow = { status: string; session_id: string | null; started_at: string | null };

export async function startMockSession(rawMockId: unknown, rawMode: unknown, rawPaperKey?: unknown): Promise<MockSessionStart> {
  const target = parseTarget(rawMockId);
  const mode = parseMockMode(rawMode);
  if (!target || !mode) return { kind: "failed" };

  const loaded = await loadMockExam(target.mockId);
  if (loaded.kind === "notFound" || loaded.kind === "unavailable") return { kind: "failed" };
  if (loaded.kind === "locked" || !canStartMode(loaded.access, mode)) return { kind: "denied" };

  const user = await getSignedInUser();
  const claimFreeRun = mode === "exam" && loaded.access.exam.kind === "free";
  if (mode === "exam" && !user) return { kind: "denied" };
  if (rawPaperKey !== undefined && rawPaperKey !== loaded.paper.key) return { kind: "paperChanged" };
  if (!user || loaded.source !== "database") {
    if (claimFreeRun) return { kind: "denied" };
    const now = Date.now();
    return { kind: "started", clock: { sessionId: null, mode, startedAt: now, serverNow: now }, paper: loaded.paper };
  }

  const service = createServiceClient();
  if (!service) return { kind: "failed" };
  const { data, error } = await service.rpc("start_mock_session", {
    p_user_id: user.id,
    p_mock_id: target.mockId,
    p_mode: mode,
    p_expected_key: loaded.paper.key,
    p_claim_free_run: claimFreeRun,
  });
  const row = Array.isArray(data) ? (data[0] as StartRow | undefined) : undefined;
  if (error || !row) return { kind: "failed" };
  if (row.status === "denied") return { kind: "denied" };
  if (row.status === "paper_changed") return { kind: "paperChanged" };
  if (row.status !== "started" || !row.session_id || !row.started_at) return { kind: "failed" };

  return {
    kind: "started",
    clock: { sessionId: row.session_id, mode, startedAt: Date.parse(row.started_at), serverNow: Date.now() },
    paper: { ...loaded.paper, key: `session:${row.session_id}` },
  };
}

export async function resumeMockSession(rawMockId: unknown, rawSessionId: unknown): Promise<MockSessionResume> {
  const target = parseTarget(rawMockId);
  const sessionId = parseSessionId(rawSessionId);
  if (!target || !sessionId) return { kind: "closed" };
  const user = await getSignedInUser();
  if (!user) return { kind: "signIn" };
  const opened = await loadOpenSessionPaper(user.id, target, sessionId);
  if (opened.kind !== "open") return opened;
  const { session, paper } = opened;
  return {
    kind: "open",
    clock: { sessionId: session.id, mode: session.mode, startedAt: session.startedAt, serverNow: Date.now() },
    paper,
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
  if (!session || session === "unavailable" || session.mode !== "exam" || session.paperSize === null) return { saved: false };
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
  paperKey?: unknown;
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
    paperKey: parsePaperKey(input.paperKey),
  });
}
