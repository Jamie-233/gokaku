import { describe, expect, it } from "vitest";
import { gradeAndSaveMockExam, listLevelMocks, loadMockExam } from "./mockContent";

describe("mockContent", () => {
  it("lists sample mocks for N5 and returns empty for levels without mocks", async () => {
    const n5Mocks = await listLevelMocks("n5");
    expect(n5Mocks).toHaveLength(1);
    expect(n5Mocks[0]).toMatchObject({
      mockId: "n5-01",
      level: "n5",
      questionCount: 10,
      isFree: true,
      source: "sample",
    });

    expect(await listLevelMocks("n1")).toEqual([]);
  });

  it("loads mock exam questions without leaking answers or explanations", async () => {
    const loaded = await loadMockExam("n5", "n5-01");
    expect(loaded.kind).toBe("ready");
    if (loaded.kind !== "ready") return;
    expect(loaded.access).toEqual({ study: true, exam: { kind: "signIn", total: 1 }, breakdown: false });
    const questions = loaded.parts.flatMap((part) => part.questions);
    expect(questions).toHaveLength(10);
    for (const question of questions) {
      expect("answer" in question).toBe(false);
      expect("explanations" in question).toBe(false);
    }
  });

  it("grades submitted answers and computes estimated score", async () => {
    const perfectAnswers = {
      "N5-VOC-0001": 2,
      "N5-VOC-0002": 3,
      "N5-VOC-0003": 1,
      "N5-VOC-0004": 4,
      "N5-VOC-0005": 2,
      "N5-GRA-0001": 2,
      "N5-GRA-0002": 3,
      "N5-GRA-0003": 2,
      "N5-GRA-0004": 3,
      "N5-REA-0001": 2,
    };
    const graded = await gradeAndSaveMockExam({
      level: "n5",
      mockId: "n5-01",
      answers: perfectAnswers,
      mode: "exam",
      locale: "en",
      sessionId: null,
    });
    expect(graded).not.toBeNull();
    expect(graded!.score.totalScore).toBe(120);
    expect(graded!.score.passed).toBe(true);
    expect(graded!.score.partial).toBe(true);
    expect(graded!.review).toHaveLength(10);
    expect(graded!.review.every((item) => item.correct)).toBe(true);
    expect(graded!.mode).toBe("exam");
    expect(graded!.review.every((item) => !("questionType" in item))).toBe(true);
    expect(graded!.breakdown.kind).toBe("teaser");
    if (graded!.breakdown.kind === "teaser") {
      expect(graded!.breakdown.typeCount).toBeGreaterThan(0);
    }
  });
});
