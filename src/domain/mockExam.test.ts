import { describe, expect, it } from "vitest";
import { examHomePath, gradeMock, mockMinutes, mockParts, mockPath, mockQuestionTag, parseMockTarget, type MockTarget } from "./mockExam.ts";
import { EXAM_SUBMIT_GRACE_SECONDS, answersCountedAtSubmit, examAcceptsAnswers, examDeadline, settleExamClock } from "./mockMode.ts";

const MINUTE = 60_000;
const toeic = parseMockTarget("toeic-01") as MockTarget;

describe("parseMockTarget", () => {
  it("reads the exam and level from the mock id", () => {
    expect(parseMockTarget("toeic-01")).toEqual({ exam: "toeic", level: "all", mockId: "toeic-01" });
    expect(parseMockTarget("n3-02")).toEqual({ exam: "jlpt", level: "n3", mockId: "n3-02" });
  });

  it.each(["toeic-1", "toeic-001", "n6-01", "itpassport-01", "eiken-2-01", "TOEIC-01", ""])("rejects %j", (mockId) => {
    expect(parseMockTarget(mockId)).toBeNull();
  });
});

describe("TOEIC mock structure", () => {
  it("times Listening at 45 minutes and Reading at 75, as the official test", () => {
    expect(mockParts(toeic).map(({ key, sections, minutes }) => ({ key, sections, minutes }))).toEqual([
      { key: "toeicListening", sections: ["LIS"], minutes: 45 },
      { key: "toeicReading", sections: ["REA"], minutes: 75 },
    ]);
    expect(mockMinutes(toeic)).toBe(120);
  });

  it("lives under /toeic while JLPT stays under its level", () => {
    expect(examHomePath(toeic)).toBe("/toeic");
    expect(mockPath(toeic)).toBe("/toeic/mock/toeic-01");
    expect(mockPath(parseMockTarget("n5-01") as MockTarget)).toBe("/jlpt/n5/mock/n5-01");
  });

  it("tags TOEIC questions by Part and JLPT questions by the translated section name", () => {
    const sectionName = (section: string) => ({ VOC: "文字词汇", REA: "阅读" })[section] ?? section;
    expect(mockQuestionTag({ section: "REA", questionType: "toeic_multiple_passages" }, sectionName)).toBe("Part 7");
    expect(mockQuestionTag({ section: "LIS", questionType: "toeic_question_response" }, sectionName)).toBe("Part 2");
    expect(mockQuestionTag({ section: "VOC", questionType: "kanji_reading" }, sectionName)).toBe("文字词汇");
    expect(mockQuestionTag({ section: "REA", questionType: null }, sectionName)).toBe("阅读");
  });
});

describe("TOEIC exam-mode clock", () => {
  const start = Date.UTC(2026, 11, 14, 0, 0, 0);
  const minutes = mockParts(toeic).map((part) => part.minutes);
  const deadline = examDeadline(start, mockMinutes(toeic));

  it("moves from Listening to Reading at 45 minutes and finishes at 120", () => {
    expect(settleExamClock(minutes, { partIndex: 0, partStartedAt: start }, deadline, start + 45 * MINUTE - 1)).toEqual({
      progress: { partIndex: 0, partStartedAt: start },
      finished: false,
    });
    expect(settleExamClock(minutes, { partIndex: 0, partStartedAt: start }, deadline, start + 45 * MINUTE)).toEqual({
      progress: { partIndex: 1, partStartedAt: start + 45 * MINUTE },
      finished: false,
    });
    expect(settleExamClock(minutes, { partIndex: 0, partStartedAt: start }, deadline, start + 120 * MINUTE).finished).toBe(true);
  });

  it("ends Reading at the session deadline even when Listening was finished early", () => {
    const early = { partIndex: 1, partStartedAt: start + 10 * MINUTE };
    expect(settleExamClock(minutes, early, deadline, start + 120 * MINUTE)).toEqual({ progress: early, finished: true });
  });

  it("accepts answers until 120 minutes plus the grace period, then counts the checkpoint", () => {
    const graceEnd = deadline + EXAM_SUBMIT_GRACE_SECONDS * 1000;
    expect(examAcceptsAnswers(start, mockMinutes(toeic), graceEnd)).toBe(true);
    expect(examAcceptsAnswers(start, mockMinutes(toeic), graceEnd + 1)).toBe(false);
    const session = { mode: "exam" as const, startedAt: start, checkpointAnswers: { "TOEIC-LIS-0001": 1 } };
    const submitted = { "TOEIC-LIS-0001": 2, "TOEIC-REA-0001": 3 };
    expect(answersCountedAtSubmit(session, submitted, mockMinutes(toeic), graceEnd)).toBe(submitted);
    expect(answersCountedAtSubmit(session, submitted, mockMinutes(toeic), graceEnd + 1)).toEqual({ "TOEIC-LIS-0001": 1 });
  });
});

describe("gradeMock for TOEIC", () => {
  const items = [
    { section: "LIS", questionType: "toeic_question_response" as const, correct: true },
    { section: "LIS", questionType: "toeic_question_response" as const, correct: false },
    { section: "LIS", questionType: "toeic_talks" as const, correct: true },
    { section: "REA", questionType: "toeic_single_passages" as const, correct: true },
    { section: "REA", questionType: "toeic_multiple_passages" as const, correct: false },
  ];

  it("reports accuracy per section and nothing that reads as a TOEIC score", () => {
    const grade = gradeMock(toeic, items, true);
    expect(grade.exam).toBe("toeic");
    expect(grade.score).toEqual({
      sections: [
        { section: "LIS", correct: 2, total: 3 },
        { section: "REA", correct: 1, total: 2 },
      ],
    });
  });

  it("breaks results down by Part in Part order, with both Part 7 types together", () => {
    expect(gradeMock(toeic, items, true).breakdown).toEqual({
      kind: "full",
      rows: [
        { part: 2, correct: 1, total: 2 },
        { part: 4, correct: 1, total: 1 },
        { part: 7, correct: 1, total: 2 },
      ],
    });
  });

  it("shows only how many Parts are locked when the viewer has no pass", () => {
    expect(gradeMock(toeic, items, false).breakdown).toEqual({ kind: "teaser", typeCount: 3 });
  });

  it("keeps a stored score instead of regrading", () => {
    const stored = { sections: [{ section: "LIS", correct: 90, total: 100 }] };
    expect(gradeMock(toeic, items, false, stored).score).toBe(stored);
  });
});

describe("gradeMock for JLPT", () => {
  it("keeps the estimated JLPT score and the question-type breakdown", () => {
    const grade = gradeMock(parseMockTarget("n5-01") as MockTarget, [
      { section: "VOC", questionType: "kanji_reading", correct: true },
      { section: "LIS", questionType: "quick_response", correct: false },
    ], true);
    if (grade.exam !== "jlpt") throw new Error("expected a JLPT grade");
    expect(grade.score.categories.map(({ key, correctCount, questionCount }) => ({ key, correctCount, questionCount }))).toEqual([
      { key: "languageReading", correctCount: 1, questionCount: 1 },
      { key: "listening", correctCount: 0, questionCount: 1 },
    ]);
    expect(grade.breakdown.kind === "full" && grade.breakdown.rows.map((row) => row.type)).toEqual(["quick_response", "kanji_reading"]);
  });
});
