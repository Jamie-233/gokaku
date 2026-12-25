import { EXAMS, isFreeExam, parseMockId, type ExamLevel } from "./exams.ts";
import type { MockMode } from "./mockMode.ts";

export const FREE_MOCK_SET = "01";
export const RESERVED_MOCK_SET = "03";
export const FREE_EXAM_SESSIONS_PER_LEVEL = 1;

export function isFreeMock(mockId: string): boolean {
  return mockId.endsWith(`-${FREE_MOCK_SET}`);
}

export function reservedMockId({ exam, level }: ExamLevel): string {
  return `${EXAMS[exam].mockPrefix(level)}-${RESERVED_MOCK_SET}`;
}

export function freeMockId(mockId: string): string {
  return `${mockId.slice(0, mockId.lastIndexOf("-"))}-${FREE_MOCK_SET}`;
}

export type MockViewer =
  | { kind: "guest" }
  | { kind: "passHolder" }
  | { kind: "free"; freeExamRunUsed: boolean };

export type ExamModeAccess =
  | { kind: "unlimited" }
  | { kind: "free"; remaining: number; total: number }
  | { kind: "signIn"; total: number | null }
  | { kind: "usedUp"; total: number }
  | { kind: "locked" };

export type MockAccess = {
  study: boolean;
  exam: ExamModeAccess;
  breakdown: boolean;
};

const LOCKED: MockAccess = { study: false, exam: { kind: "locked" }, breakdown: false };

export function mockAccess(mockId: string, viewer: MockViewer): MockAccess {
  if (viewer.kind === "passHolder") return { study: true, exam: { kind: "unlimited" }, breakdown: true };
  const parsed = parseMockId(mockId);
  const total = FREE_EXAM_SESSIONS_PER_LEVEL;
  if (parsed && isFreeExam(parsed.exam)) {
    return viewer.kind === "guest"
      ? { study: true, exam: { kind: "signIn", total: null }, breakdown: true }
      : { study: true, exam: { kind: "unlimited" }, breakdown: true };
  }
  if (!isFreeMock(mockId)) return LOCKED;
  if (viewer.kind === "guest") return { study: true, exam: { kind: "signIn", total }, breakdown: false };
  return {
    study: true,
    exam: viewer.freeExamRunUsed ? { kind: "usedUp", total } : { kind: "free", remaining: total, total },
    breakdown: false,
  };
}

export function canStartMode(access: MockAccess, mode: MockMode): boolean {
  if (mode === "study") return access.study;
  return access.exam.kind === "unlimited" || access.exam.kind === "free";
}
