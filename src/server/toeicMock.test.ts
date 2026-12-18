import { describe, expect, it, vi } from "vitest";
import { gradeAndSaveMockExam, listMocks, loadMockExam } from "./mockContent";
import { submitMockExam } from "./mockActions";

async function paperKeyOf(mockId: string): Promise<string> {
  const loaded = await loadMockExam(mockId);
  if (loaded.kind !== "ready") throw new Error(`expected a ready mock, got ${loaded.kind}`);
  return loaded.paper.key;
}

function gradedOf<T extends { kind: string } | null>(submission: T): Extract<T, { kind: "graded" }> {
  if (submission?.kind !== "graded") throw new Error(`expected a graded submission, got ${submission?.kind ?? "null"}`);
  return submission as Extract<T, { kind: "graded" }>;
}

const MOCK_QUESTIONS = [
  "TOEIC-LIS-0001",
  "TOEIC-LIS-0031",
  "TOEIC-LIS-0032",
  "TOEIC-LIS-0033",
  "TOEIC-REA-0001",
  "TOEIC-REA-0081",
  "TOEIC-REA-0082",
  "TOEIC-REA-0083",
];

const state = vi.hoisted(() => ({ withMock: true }));

vi.mock("@/content/snapshotFs", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/content/snapshotFs")>();
  return {
    ...original,
    readWorkingSnapshot: async (root: string) => {
      const snapshot = await original.readWorkingSnapshot(root);
      if (!state.withMock) return new Map([...snapshot].filter(([file]) => file !== "content/toeic/all/mocks.csv"));
      const rows = MOCK_QUESTIONS.map((id, index) => `toeic-01,${index + 1},${id}`);
      return new Map([...snapshot, ["content/toeic/all/mocks.csv", ["mock_id,position,question_id", ...rows, ""].join("\n")]]);
    },
  };
});

const answers = { "TOEIC-LIS-0001": 1, "TOEIC-LIS-0031": 1, "TOEIC-REA-0001": 1, "TOEIC-REA-0081": 3 };

describe("TOEIC mock exam", () => {
  it("lists toeic-01 with the official 120 minutes and leaves JLPT listings alone", async () => {
    expect(await listMocks({ exam: "toeic", level: "all" })).toEqual([
      { mockId: "toeic-01", level: "all", questionCount: 8, totalMinutes: 120, isFree: true, source: "sample" },
    ]);
    expect((await listMocks({ exam: "jlpt", level: "n5" })).map((mock) => mock.mockId)).toEqual(["n5-01"]);
  });

  it("splits into a 45-minute Listening part and a 75-minute Reading part without answers, explanations or scripts", async () => {
    const loaded = await loadMockExam("toeic-01");
    if (loaded.kind !== "ready") throw new Error(`expected a ready mock, got ${loaded.kind}`);
    expect(loaded.target).toEqual({ exam: "toeic", level: "all", mockId: "toeic-01" });
    expect(loaded.totalMinutes).toBe(120);
    expect(loaded.access).toEqual({ study: true, exam: { kind: "signIn", total: null }, breakdown: true });
    expect(loaded.paper.parts.map((part) => ({ key: part.key, minutes: part.minutes, ids: part.questions.map((q) => q.id) }))).toEqual([
      { key: "toeicListening", minutes: 45, ids: MOCK_QUESTIONS.slice(0, 4) },
      { key: "toeicReading", minutes: 75, ids: MOCK_QUESTIONS.slice(4) },
    ]);
    const questions = loaded.paper.parts.flatMap((part) => part.questions);
    expect(questions[0]).toMatchObject({ questionType: "toeic_question_response", audioId: "TOEIC-LIS-G001" });
    expect(questions[0].choices).toHaveLength(3);
    for (const question of questions) {
      expect(Object.keys(question).sort()).toEqual(["audioId", "choices", "id", "imageId", "passage", "position", "questionType", "retired", "section", "stem"]);
    }
    expect(JSON.stringify(loaded)).not.toContain("automated packaging line");
  });

  it("grades by accuracy per section, with no scaled score or pass mark", async () => {
    const graded = gradedOf(
      await gradeAndSaveMockExam({ mockId: "toeic-01", answers, mode: "study", locale: "en", sessionId: null, paperKey: await paperKeyOf("toeic-01") }),
    );
    if (graded.grade.exam !== "toeic") throw new Error("expected a TOEIC grade");
    expect(graded.grade.score).toEqual({
      sections: [
        { section: "LIS", correct: 1, total: 4 },
        { section: "REA", correct: 2, total: 4 },
      ],
    });
    expect(graded.grade.breakdown).toEqual({
      kind: "full",
      rows: [
        { part: 2, correct: 1, total: 1 },
        { part: 3, correct: 0, total: 3 },
        { part: 5, correct: 1, total: 1 },
        { part: 7, correct: 1, total: 3 },
      ],
    });
    expect(graded.review.map((item) => item.correct)).toEqual([true, false, false, false, true, true, false, false]);
    expect(graded.review[1].transcript).toContain("automated packaging line");
  });

  it("ignores answers keyed by another exam's question ids", async () => {
    const graded = gradedOf(
      await submitMockExam({
        mockId: "toeic-01",
        answers: { ...answers, "N5-VOC-0001": 1, "TOEIC-LIS-9999": 1, "not-an-id": 2 },
        mode: "study",
        locale: "en",
        paperKey: await paperKeyOf("toeic-01"),
      }),
    );
    expect(graded.review.filter((item) => item.choice !== null).map((item) => item.questionId)).toEqual(Object.keys(answers));
  });

  it("rejects mock ids outside the registry", async () => {
    expect((await loadMockExam("itpassport-01")).kind).toBe("notFound");
    expect((await loadMockExam("toeic-1")).kind).toBe("notFound");
    expect(await gradeAndSaveMockExam({ mockId: "toeic-02", answers, mode: "study", locale: "en", sessionId: null, paperKey: null })).toBeNull();
  });

  it("lists no TOEIC mock while none exists", async () => {
    state.withMock = false;
    try {
      expect(await listMocks({ exam: "toeic", level: "all" })).toEqual([]);
    } finally {
      state.withMock = true;
    }
  });
});
