import { describe, expect, it } from "vitest";
import { emptyProgress, recordAnswer, type Progress } from "./progress";
import { reviewOutlook } from "./reviewOutlook";

const HOUR = 60 * 60 * 1000;
const start = Date.parse("2026-12-25T03:00:00Z");

function miss(progress: Progress, questionId: string, section: string, at: number): Progress {
  return recordAnswer(
    progress,
    {
      questionId,
      level: "n2",
      section,
      correct: false,
      snapshot: { stem: "s", choices: ["a", "b", "c", "d"], answer: 1, explanation: "e", passage: null },
    },
    at,
  );
}

describe("reviewOutlook", () => {
  it("is finished only when no mistake is left", () => {
    expect(reviewOutlook(emptyProgress, "jlpt", null)).toEqual({ kind: "finished" });
  });

  it("reports how many mistakes wait and when the earliest one opens", () => {
    const progress = miss(miss(emptyProgress, "N2-VOC-0001", "VOC", start + HOUR), "N2-GRA-0001", "GRA", start);
    expect(reviewOutlook(progress, "jlpt", null)).toEqual({ kind: "scheduled", count: 2, nextDueAt: start + 4 * HOUR });
    expect(reviewOutlook(progress, "jlpt", { exam: "jlpt", level: "n2", section: "VOC" })).toEqual({
      kind: "scheduled",
      count: 1,
      nextDueAt: start + 5 * HOUR,
    });
  });

  it("does not claim completion when only other question types have mistakes", () => {
    const progress = miss(emptyProgress, "N2-VOC-0001", "VOC", start);
    expect(reviewOutlook(progress, "jlpt", { exam: "jlpt", level: "n2", section: "LIS" })).toEqual({ kind: "otherTypes" });
  });

  it("keeps exams apart", () => {
    expect(reviewOutlook(miss(emptyProgress, "N2-VOC-0001", "VOC", start), "toeic", null)).toEqual({ kind: "finished" });
  });
});
