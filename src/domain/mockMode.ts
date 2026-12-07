export const MOCK_MODES = ["study", "exam"] as const;

export type MockMode = (typeof MOCK_MODES)[number];

export function parseMockMode(value: unknown): MockMode | null {
  return typeof value === "string" && (MOCK_MODES as readonly string[]).includes(value) ? (value as MockMode) : null;
}

export const EXAM_SUBMIT_GRACE_SECONDS = 60;

const MINUTE_MS = 60_000;

export function examDeadline(startedAt: number, minutes: number): number {
  return startedAt + minutes * MINUTE_MS;
}

export function examAcceptsAnswers(startedAt: number, minutes: number, now: number): boolean {
  return now <= examDeadline(startedAt, minutes) + EXAM_SUBMIT_GRACE_SECONDS * 1000;
}

export type ExamProgress = {
  partIndex: number;
  partStartedAt: number;
};

export type ExamClock = {
  progress: ExamProgress;
  finished: boolean;
};

export function examPartEndsAt(partMinutes: readonly number[], progress: ExamProgress, sessionDeadline: number): number {
  const minutes = partMinutes[progress.partIndex] ?? 0;
  return Math.min(examDeadline(progress.partStartedAt, minutes), sessionDeadline);
}

export function settleExamClock(
  partMinutes: readonly number[],
  progress: ExamProgress,
  sessionDeadline: number,
  now: number,
): ExamClock {
  let current = progress;
  for (;;) {
    const endsAt = examPartEndsAt(partMinutes, current, sessionDeadline);
    if (now < endsAt) return { progress: current, finished: false };
    if (current.partIndex + 1 >= partMinutes.length) return { progress: current, finished: true };
    current = { partIndex: current.partIndex + 1, partStartedAt: endsAt };
  }
}

export type TimedSession = {
  mode: MockMode;
  startedAt: number;
  checkpointAnswers: Record<string, number>;
};

export function answersCountedAtSubmit(
  session: TimedSession | null,
  submitted: Record<string, number>,
  minutes: number,
  now: number,
): Record<string, number> {
  if (session?.mode !== "exam" || examAcceptsAnswers(session.startedAt, minutes, now)) return submitted;
  return session.checkpointAnswers;
}

export function finishExamPart(partMinutes: readonly number[], progress: ExamProgress, now: number): ExamClock {
  const nextIndex = progress.partIndex + 1;
  if (nextIndex >= partMinutes.length) return { progress, finished: true };
  return { progress: { partIndex: nextIndex, partStartedAt: now }, finished: false };
}
