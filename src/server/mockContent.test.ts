import { describe, expect, it } from "vitest";
import { gradeAndSaveMockExam, listMocks, loadMockExam } from "./mockContent";

async function paperKeyOf(mockId: string): Promise<string> {
  const loaded = await loadMockExam(mockId);
  if (loaded.kind !== "ready") throw new Error(`expected a ready mock, got ${loaded.kind}`);
  return loaded.paper.key;
}

function gradedOf<T extends { kind: string } | null>(submission: T): Extract<T, { kind: "graded" }> {
  if (submission?.kind !== "graded") throw new Error(`expected a graded submission, got ${submission?.kind ?? "null"}`);
  return submission as Extract<T, { kind: "graded" }>;
}

describe("mockContent", () => {
  it("lists sample mocks for N5 and returns empty for levels without mocks", async () => {
    const n5Mocks = await listMocks({ exam: "jlpt", level: "n5" });
    expect(n5Mocks).toHaveLength(1);
    expect(n5Mocks[0]).toMatchObject({
      mockId: "n5-01",
      level: "n5",
      questionCount: 10,
      isFree: true,
      source: "sample",
    });

    expect(await listMocks({ exam: "jlpt", level: "n1" })).toEqual([]);
  });

  it("loads mock exam questions without leaking answers or explanations", async () => {
    const loaded = await loadMockExam("n5-01");
    expect(loaded.kind).toBe("ready");
    if (loaded.kind !== "ready") return;
    expect(loaded.access).toEqual({ study: true, exam: { kind: "signIn", total: 1 }, breakdown: false });
    const questions = loaded.paper.parts.flatMap((part) => part.questions);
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
    const graded = gradedOf(
      await gradeAndSaveMockExam({
        mockId: "n5-01",
        answers: perfectAnswers,
        mode: "exam",
        locale: "en",
        sessionId: null,
        paperKey: await paperKeyOf("n5-01"),
      }),
    );
    if (graded.grade.exam !== "jlpt") throw new Error("expected a JLPT grade");
    expect(graded.grade.score.totalScore).toBe(120);
    expect(graded.grade.score.passed).toBe(true);
    expect(graded.grade.score.partial).toBe(true);
    expect(graded.review).toHaveLength(10);
    expect(graded.review.every((item) => item.correct)).toBe(true);
    expect(graded.mode).toBe("exam");
    expect(graded.review.every((item) => !("questionType" in item))).toBe(true);
    expect(graded.grade.breakdown.kind).toBe("teaser");
    if (graded.grade.breakdown.kind === "teaser") {
      expect(graded.grade.breakdown.typeCount).toBeGreaterThan(0);
    }
  });
});
