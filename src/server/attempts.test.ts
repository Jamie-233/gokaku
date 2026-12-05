import { describe, expect, it } from "vitest";
import { deriveCloudMistakes } from "./attempts";

describe("deriveCloudMistakes", () => {
  it("keeps questions whose latest attempt is wrong and removes cleared ones", () => {
    const mistakes = deriveCloudMistakes([
      { question_id: "N3-VOC-0001", choice: 2, is_correct: false, answered_at: "2026-12-01T01:00:00Z" },
      { question_id: "N3-VOC-0001", choice: 1, is_correct: true, answered_at: "2026-12-02T01:00:00Z" },
      { question_id: "N3-VOC-0002", choice: 3, is_correct: false, answered_at: "2026-12-01T02:00:00Z" },
      { question_id: "N3-VOC-0002", choice: 4, is_correct: false, answered_at: "2026-12-03T02:00:00Z" },
      { question_id: "N3-GRA-0001", choice: 1, is_correct: true, answered_at: "2026-12-01T03:00:00Z" },
      { question_id: "N3-GRA-0001", choice: 2, is_correct: false, answered_at: "2026-12-04T03:00:00Z" },
    ]);

    expect(mistakes).toEqual([
      { questionId: "N3-GRA-0001", misses: 1, lastAnsweredAt: "2026-12-04T03:00:00Z" },
      { questionId: "N3-VOC-0002", misses: 2, lastAnsweredAt: "2026-12-03T02:00:00Z" },
    ]);
  });

  it("handles rows arriving in reverse chronological order", () => {
    const mistakes = deriveCloudMistakes([
      { question_id: "N5-VOC-0001", choice: 1, is_correct: true, answered_at: "2026-12-05T10:00:00Z" },
      { question_id: "N5-VOC-0001", choice: 2, is_correct: false, answered_at: "2026-12-04T10:00:00Z" },
    ]);
    expect(mistakes).toEqual([]);
  });
});
