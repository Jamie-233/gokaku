import { describe, expect, it } from "vitest";
import { buildLocalSyncEntries, buildSyncSignature } from "./localSync";
import { emptyProgress, recordAnswer, type AnsweredQuestion, type Progress } from "./progress";

const start = Date.parse("2026-12-25T03:00:00Z");

const missed = (questionId: string, answer: number, choice?: number): AnsweredQuestion => ({
  questionId,
  level: "n5",
  section: "VOC",
  correct: false,
  ...(choice === undefined ? {} : { choice }),
  snapshot: { stem: "s", choices: ["a", "b", "c"], answer, explanation: "e", passage: null },
});

const withMiss = (answered: AnsweredQuestion): Progress => recordAnswer(emptyProgress, answered, start);

describe("buildLocalSyncEntries", () => {
  it("uploads the choice the learner made", () => {
    expect(buildLocalSyncEntries(withMiss(missed("N5-VOC-0001", 1, 3)))).toEqual([
      { questionId: "N5-VOC-0001", choice: 3, correct: false },
    ]);
  });

  it.each([
    [1, 2],
    [3, 1],
  ])("keeps a wrong choice for older mistakes saved without one when the answer is %i", (answer, expected) => {
    expect(buildLocalSyncEntries(withMiss(missed("N5-VOC-0001", answer)))).toEqual([
      { questionId: "N5-VOC-0001", choice: expected, correct: false },
    ]);
  });

  it.each([0, 1, 4, 1.5, "2", null])("does not upload the saved value %j as a wrong choice", (choice) => {
    const progress = withMiss(missed("N5-VOC-0001", 1, 2));
    const damaged = {
      ...progress,
      reviews: { "N5-VOC-0001": { ...progress.reviews["N5-VOC-0001"], choice: choice as number } },
    };
    expect(buildLocalSyncEntries(damaged)).toEqual([{ questionId: "N5-VOC-0001", choice: 2, correct: false }]);
  });

  it("uploads a question once when it is both solved and under review", () => {
    const solved = recordAnswer(emptyProgress, { ...missed("N5-VOC-0001", 1, 1), correct: true }, start);
    const progress = recordAnswer(solved, missed("N5-VOC-0001", 1, 2), start);
    expect(buildLocalSyncEntries(progress)).toEqual([{ questionId: "N5-VOC-0001", choice: 2, correct: false }]);
  });
});

describe("buildSyncSignature", () => {
  it("still matches the marker stored when the same mistakes were uploaded with a made-up choice", () => {
    const entries = buildLocalSyncEntries(withMiss(missed("N5-VOC-0001", 1, 3)));
    expect(buildSyncSignature(entries)).toBe("N5-VOC-0001:0");
    expect(buildSyncSignature(entries)).toBe(buildSyncSignature([{ questionId: "N5-VOC-0001", correct: false }]));
  });

  it("changes when a new mistake is added", () => {
    const first = withMiss(missed("N5-VOC-0001", 1, 3));
    const second = recordAnswer(first, missed("N5-VOC-0002", 1, 2), start);
    expect(buildSyncSignature(buildLocalSyncEntries(second))).not.toBe(buildSyncSignature(buildLocalSyncEntries(first)));
  });
});
