import { describe, expect, it } from "vitest";
import { EXAM_STRUCTURE, totalMinutes } from "./jlptExam";
import {
  EXAM_SUBMIT_GRACE_SECONDS,
  answersCountedAtSubmit,
  examAcceptsAnswers,
  examDeadline,
  examPartEndsAt,
  finishExamPart,
  parseMockMode,
  settleExamClock,
} from "./mockMode";

const MINUTE = 60_000;
const start = Date.UTC(2026, 11, 6, 0, 0, 0);
const n3Minutes = EXAM_STRUCTURE.n3.map((part) => part.minutes);
const n3Deadline = examDeadline(start, totalMinutes("n3"));

describe("parseMockMode", () => {
  it("accepts the two modes only", () => {
    expect(parseMockMode("study")).toBe("study");
    expect(parseMockMode("exam")).toBe("exam");
    expect(parseMockMode("EXAM")).toBeNull();
    expect(parseMockMode(undefined)).toBeNull();
  });
});

describe("exam deadline", () => {
  it("is the start plus the level's official minutes", () => {
    expect(examDeadline(start, totalMinutes("n3"))).toBe(start + 140 * MINUTE);
  });

  it("accepts answers until the grace period after the deadline ends", () => {
    const graceEnd = n3Deadline + EXAM_SUBMIT_GRACE_SECONDS * 1000;
    expect(examAcceptsAnswers(start, totalMinutes("n3"), start)).toBe(true);
    expect(examAcceptsAnswers(start, totalMinutes("n3"), graceEnd)).toBe(true);
    expect(examAcceptsAnswers(start, totalMinutes("n3"), graceEnd + 1)).toBe(false);
  });
});

describe("exam part clock", () => {
  it("gives each part its official minutes from when it starts", () => {
    const progress = { partIndex: 0, partStartedAt: start };
    expect(examPartEndsAt(n3Minutes, progress, n3Deadline)).toBe(start + 30 * MINUTE);
  });

  it("never lets a part run past the session deadline", () => {
    const tampered = { partIndex: 2, partStartedAt: start + 200 * MINUTE };
    expect(examPartEndsAt(n3Minutes, tampered, n3Deadline)).toBe(n3Deadline);
  });

  it("keeps the current part while its time remains", () => {
    const progress = { partIndex: 0, partStartedAt: start };
    expect(settleExamClock(n3Minutes, progress, n3Deadline, start + 29 * MINUTE)).toEqual({ progress, finished: false });
  });

  it("locks a part when its time runs out and starts the next one at that moment", () => {
    const settled = settleExamClock(n3Minutes, { partIndex: 0, partStartedAt: start }, n3Deadline, start + 30 * MINUTE);
    expect(settled).toEqual({ progress: { partIndex: 1, partStartedAt: start + 30 * MINUTE }, finished: false });
  });

  it("catches up across several parts after the learner was away", () => {
    const settled = settleExamClock(n3Minutes, { partIndex: 0, partStartedAt: start }, n3Deadline, start + 105 * MINUTE);
    expect(settled).toEqual({ progress: { partIndex: 2, partStartedAt: start + 100 * MINUTE }, finished: false });
  });

  it("finishes the exam when the last part's time runs out", () => {
    const settled = settleExamClock(n3Minutes, { partIndex: 0, partStartedAt: start }, n3Deadline, n3Deadline);
    expect(settled.finished).toBe(true);
  });

  it("starts the next part with its full time when the learner finishes early", () => {
    const finished = finishExamPart(n3Minutes, { partIndex: 0, partStartedAt: start }, start + 10 * MINUTE);
    expect(finished).toEqual({ progress: { partIndex: 1, partStartedAt: start + 10 * MINUTE }, finished: false });
    expect(examPartEndsAt(n3Minutes, finished.progress, n3Deadline)).toBe(start + 80 * MINUTE);
  });

  it("finishes the exam when the learner finishes the last part", () => {
    const last = { partIndex: 2, partStartedAt: start + 100 * MINUTE };
    expect(finishExamPart(n3Minutes, last, start + 110 * MINUTE)).toEqual({ progress: last, finished: true });
  });
});

describe("answersCountedAtSubmit", () => {
  const submitted = { "N3-VOC-0001": 1, "N3-LIS-0001": 2 };
  const checkpoint = { "N3-VOC-0001": 1 };
  const examSession = { mode: "exam" as const, startedAt: start, checkpointAnswers: checkpoint };
  const graceEnd = n3Deadline + EXAM_SUBMIT_GRACE_SECONDS * 1000;

  it("counts the submitted answers when an exam arrives in time", () => {
    expect(answersCountedAtSubmit(examSession, submitted, totalMinutes("n3"), graceEnd)).toBe(submitted);
  });

  it("ignores answers sent after the exam deadline and keeps only the ones saved in time", () => {
    expect(answersCountedAtSubmit(examSession, submitted, totalMinutes("n3"), graceEnd + 1)).toBe(checkpoint);
  });

  it("never times out study sessions or unrecorded sessions", () => {
    const studySession = { ...examSession, mode: "study" as const };
    expect(answersCountedAtSubmit(studySession, submitted, totalMinutes("n3"), graceEnd + 1)).toBe(submitted);
    expect(answersCountedAtSubmit(null, submitted, totalMinutes("n3"), graceEnd + 1)).toBe(submitted);
  });
});
