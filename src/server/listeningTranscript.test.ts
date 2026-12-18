import { describe, expect, it, vi } from "vitest";
import { gradeAndSaveMockExam, loadMockExam } from "./mockContent";
import { gradeAnswer, loadPracticeSet, loadTodaySet, loadTrialQuestion } from "./practiceContent";

async function paperKeyOf(mockId: string): Promise<string> {
  const loaded = await loadMockExam(mockId);
  if (loaded.kind !== "ready") throw new Error(`expected a ready mock, got ${loaded.kind}`);
  return loaded.paper.key;
}

function gradedOf<T extends { kind: string } | null>(submission: T): Extract<T, { kind: "graded" }> {
  if (submission?.kind !== "graded") throw new Error(`expected a graded submission, got ${submission?.kind ?? "null"}`);
  return submission as Extract<T, { kind: "graded" }>;
}

const TRANSCRIPT = "ナレーター：{男|おとこ}の {人|ひと}と {女|おんな}の {人|ひと}が {話|はな}して います。\n女：あしたは としょかんで あいましょう。\n男：はい、３時に いきます。";
const SPOKEN_LINE = "としょかんで あいましょう";

const LISTENING_FILES: Record<string, string> = {
  "content/jlpt/n4/passages.csv": [
    "id,body,audio_id,image_id,is_active,transcript",
    `N4-LIS-G001,,N4-LIS-G001,,true,"${TRANSCRIPT}"`,
  ].join("\n"),
  "content/jlpt/n4/lis.csv": [
    "id,question_type,group_id,group_order,stem,choice_1,choice_2,choice_3,choice_4,answer,explanation_en,explanation_zh,explanation_vi,audio_id,image_id,is_free,is_active",
    "N4-LIS-0001,task_listening,N4-LIS-G001,1,ふたりは どこで あいますか。,えき,としょかん,がっこう,こうえん,2,They agree to meet at the library.,两人约在图书馆见面。,Hai người hẹn gặp ở thư viện.,,,true,true",
  ].join("\n"),
  "content/jlpt/n4/mocks.csv": ["mock_id,position,question_id", "n4-01,1,N4-LIS-0001"].join("\n"),
};

vi.mock("@/content/snapshotFs", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/content/snapshotFs")>();
  return {
    ...original,
    readWorkingSnapshot: async (root: string) => {
      const snapshot = await original.readWorkingSnapshot(root);
      return new Map([...snapshot, ...Object.entries(LISTENING_FILES)]);
    },
  };
});

describe("listening transcript before submit", () => {
  it("keeps the transcript out of practice questions", async () => {
    const set = await loadPracticeSet({ exam: "jlpt", level: "n4", section: "LIS", questionTypes: null });
    expect(set.questions.map((question) => question.id)).toEqual(["N4-LIS-0001"]);
    expect(set.questions[0].audioId).toBe("N4-LIS-G001");
    expect(JSON.stringify(set)).not.toContain(SPOKEN_LINE);
  });

  it("keeps the transcript out of daily and trial questions", async () => {
    const today = await loadTodaySet("n4");
    expect(today.map((question) => question.id)).toEqual(["N4-LIS-0001"]);
    expect(JSON.stringify(today)).not.toContain(SPOKEN_LINE);
    expect(JSON.stringify(await loadTrialQuestion())).not.toContain("audioScript");
  });

  it("keeps the transcript out of mock exam questions", async () => {
    const loaded = await loadMockExam("n4-01");
    expect(loaded.kind).toBe("ready");
    expect(JSON.stringify(loaded)).not.toContain(SPOKEN_LINE);
  });
});

describe("listening transcript after submit", () => {
  it("returns the transcript with a graded practice answer", async () => {
    const graded = await gradeAnswer("N4-LIS-0001", 1, "en");
    expect(graded).toMatchObject({ correct: false, answer: 2, transcript: TRANSCRIPT });
  });

  it("returns the transcript in the mock exam review", async () => {
    const graded = gradedOf(
      await gradeAndSaveMockExam({
        mockId: "n4-01",
        answers: { "N4-LIS-0001": 2 },
        mode: "exam",
        locale: "en",
        sessionId: null,
        paperKey: await paperKeyOf("n4-01"),
      }),
    );
    expect(graded.review).toEqual([expect.objectContaining({ questionId: "N4-LIS-0001", correct: true, transcript: TRANSCRIPT })]);
  });

  it("returns no transcript for questions without one", async () => {
    const graded = await gradeAnswer("N5-VOC-0001", 2, "en");
    expect(graded).toMatchObject({ correct: true, transcript: null });
  });
});
