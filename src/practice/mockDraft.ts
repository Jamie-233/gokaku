import { parseMockMode, type ExamProgress, type MockMode } from "../domain/mockMode.ts";

export type OnceAudioProgress = number | "done";

export type MockDraft = {
  sessionId: string | null;
  paperKey: string | null;
  mode: MockMode;
  startedAt: number;
  answers: Record<string, number>;
  flagged: Record<string, true>;
  index: number;
  exam: ExamProgress | null;
  audio: Record<string, OnceAudioProgress>;
};

export function mockDraftKey(mockId: string): string {
  return `gokaku:mock-draft:v1:${mockId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function parseMockDraft(value: unknown, questionIds: readonly string[], partCount: number): MockDraft | null {
  if (!isRecord(value)) return null;
  const mode = parseMockMode(value.mode);
  if (!mode || !isFiniteNumber(value.startedAt)) return null;
  const sessionId = typeof value.sessionId === "string" ? value.sessionId : null;
  const paperKey = typeof value.paperKey === "string" ? value.paperKey : null;
  const known = new Set(questionIds);

  const answers: Record<string, number> = {};
  for (const [id, choice] of Object.entries(isRecord(value.answers) ? value.answers : {})) {
    if (known.has(id) && isFiniteNumber(choice) && Number.isInteger(choice) && choice >= 1 && choice <= 4) answers[id] = choice;
  }
  const flagged: Record<string, true> = {};
  for (const [id, mark] of Object.entries(isRecord(value.flagged) ? value.flagged : {})) {
    if (known.has(id) && mark === true) flagged[id] = true;
  }
  const audio: Record<string, OnceAudioProgress> = {};
  for (const [id, progress] of Object.entries(isRecord(value.audio) ? value.audio : {})) {
    if (progress === "done" || (isFiniteNumber(progress) && progress >= 0)) audio[id] = progress;
  }

  const rawIndex = isFiniteNumber(value.index) ? Math.trunc(value.index) : 0;
  const index = Math.min(Math.max(rawIndex, 0), Math.max(questionIds.length - 1, 0));

  let exam: ExamProgress | null = null;
  if (mode === "exam") {
    const rawExam = isRecord(value.exam) ? value.exam : {};
    const partIndex = isFiniteNumber(rawExam.partIndex) ? Math.trunc(rawExam.partIndex) : 0;
    exam = {
      partIndex: Math.min(Math.max(partIndex, 0), Math.max(partCount - 1, 0)),
      partStartedAt: isFiniteNumber(rawExam.partStartedAt) ? rawExam.partStartedAt : value.startedAt,
    };
  }

  return { sessionId, paperKey, mode, startedAt: value.startedAt, answers, flagged, index, exam, audio };
}

export function draftAnsweredIds(value: unknown): string[] {
  return isRecord(value) && isRecord(value.answers) ? Object.keys(value.answers) : [];
}

export function draftSessionId(value: unknown): string | null {
  return isRecord(value) && typeof value.sessionId === "string" ? value.sessionId : null;
}
