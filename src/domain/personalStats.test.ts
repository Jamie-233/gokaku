import { describe, expect, it } from "vitest";
import { buildExamPersonalStats, buildLocalExamStats, recentMocksForExam } from "./personalStats.ts";

describe("buildExamPersonalStats", () => {
  const nowMs = Date.parse("2026-12-15T10:00:00Z");
  const attempts = [
    { question_id: "TOEIC-REA-0001", is_correct: true, answered_at: "2026-12-15T01:00:00Z", question_type: "toeic_incomplete_sentences" },
    { question_id: "TOEIC-REA-0002", is_correct: false, answered_at: "2026-12-15T02:00:00Z", question_type: "toeic_incomplete_sentences" },
    { question_id: "TOEIC-REA-0081", is_correct: true, answered_at: "2026-12-14T01:00:00Z", question_type: "toeic_single_passages" },
    { question_id: "N3-VOC-0001", is_correct: true, answered_at: "2026-12-15T03:00:00Z", question_type: "kanji_reading" },
    { question_id: "N5-GRA-0001", is_correct: false, answered_at: "2026-12-15T04:00:00Z", question_type: "grammar_form" },
  ];
  const progress = [
    { item_type: "vocab", item_id: "N5-WORD-0001", status: "mastered" },
    { item_type: "vocab", item_id: "N5-WORD-0002", status: "learning" },
    { item_type: "grammar", item_id: "N3-GRAM-0001", status: "mastered" },
  ];
  const mocks = [
    { id: "s1", mock_id: "toeic-01", submitted_at: "2026-12-15T00:00:00Z", score: { sections: [{ section: "LIS", correct: 70, total: 100 }, { section: "REA", correct: 60, total: 100 }] } },
    { id: "s2", mock_id: "n3-01", submitted_at: "2026-12-14T00:00:00Z", score: { totalScore: 120, totalMax: 180, passed: true } },
  ];

  it("isolates TOEIC attempts, Part breakdown, 7-day chart, and TOEIC mocks from JLPT", () => {
    const stats = buildExamPersonalStats("toeic", attempts, progress, mocks, nowMs);
    expect(stats.exam).toBe("toeic");
    expect(stats.totalAttempts).toBe(3);
    expect(stats.accuracyPercent).toBe(67);
    expect(stats.vocabMastered).toBe(0);
    expect(stats.grammarMastered).toBe(0);
    expect(stats.breakdown).toEqual([
      { kind: "part", part: 5, attempts: 2, correct: 1 },
      { kind: "part", part: 7, attempts: 1, correct: 1 },
    ]);
    expect(stats.dailyActivity.slice(-2)).toEqual([
      { day: "2026-12-14", count: 1 },
      { day: "2026-12-15", count: 2 },
    ]);
    expect(stats.recentMocks).toEqual([
      { exam: "toeic", id: "s1", mockId: "toeic-01", href: "/toeic/mock/toeic-01/result/s1", submittedAt: "2026-12-15T00:00:00Z", correct: 130, total: 200 },
    ]);
  });

  it("isolates JLPT attempts, level breakdown, study mastery, and JLPT mocks from TOEIC", () => {
    const stats = buildExamPersonalStats("jlpt", attempts, progress, mocks, nowMs);
    expect(stats.exam).toBe("jlpt");
    expect(stats.totalAttempts).toBe(2);
    expect(stats.accuracyPercent).toBe(50);
    expect(stats.vocabMastered).toBe(1);
    expect(stats.grammarMastered).toBe(1);
    expect(stats.breakdown).toEqual([
      { kind: "level", level: "n5", attempts: 1, correct: 0, vocabMastered: 1, grammarMastered: 0 },
      { kind: "level", level: "n3", attempts: 1, correct: 1, vocabMastered: 0, grammarMastered: 1 },
    ]);
    expect(stats.recentMocks).toEqual([
      { exam: "jlpt", id: "s2", mockId: "n3-01", href: "/jlpt/n3/mock/n3-01/result/s2", submittedAt: "2026-12-14T00:00:00Z", totalScore: 120, totalMax: 180, passed: true },
    ]);
  });
});

describe("buildLocalExamStats", () => {
  it("isolates local progress by exam", () => {
    const toeic = buildLocalExamStats(
      "toeic",
      ["TOEIC-REA-0001", "N3-VOC-0001"],
      [{ questionId: "TOEIC-REA-0001", questionType: "toeic_incomplete_sentences" }, { questionId: "TOEIC-REA-0081", questionType: "toeic_single_passages" }],
      { "N5-WORD-0001": "mastered" },
      {},
    );
    expect(toeic).toEqual({
      exam: "toeic",
      practiced: 2,
      vocabMastered: 0,
      grammarMastered: 0,
      breakdown: [
        { kind: "part", part: 5, practiced: 1 },
        { kind: "part", part: 7, practiced: 1 },
      ],
    });
  });
});

describe("recentMocksForExam", () => {
  it("skips incomplete mock rows and mocks from other exams", () => {
    expect(recentMocksForExam("toeic", [{ id: "s3", mock_id: "toeic-01", submitted_at: null, score: null }])).toEqual([]);
  });
});
