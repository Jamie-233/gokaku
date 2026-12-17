import { describe, expect, it } from "vitest";
import { cloudMistakeItem, deriveCloudMistakes, type DbQuestionRow } from "./attempts";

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

describe("cloudMistakeItem", () => {
  const summary = { questionId: "TOEIC-LIS-0085", misses: 1, lastAnsweredAt: "2026-12-15T00:00:00Z" };
  const scene = { id: "TOEIC-LIS-G049", body: "Photograph Scene: a woman examines a floor plan.", audio_id: "TOEIC-LIS-G049" };
  const row = (imageId: string | null): DbQuestionRow => ({
    id: "TOEIC-LIS-0085",
    exam: "toeic",
    level: "all",
    section: "LIS",
    question_type: "toeic_photographs",
    group_id: "TOEIC-LIS-G049",
    stem: "Look at the photograph scene and select the statement that best describes it.",
    choices: ["She is typing.", "She is looking over a blueprint.", "She is hanging drawings.", "She is rolling up papers."],
    audio_id: null,
    image_id: imageId,
    is_free: true,
    is_active: true,
  });

  it("re-asks a Part 1 picture question without its written scene or spoken statements", () => {
    const item = cloudMistakeItem(row("TOEIC-LIS-0085"), "toeic", scene, summary);
    expect(item).toMatchObject({ imageId: "TOEIC-LIS-0085", passage: null, choices: ["", "", "", ""], audioId: "TOEIC-LIS-G049" });
    expect(JSON.stringify(item)).not.toMatch(/floor plan|blueprint/);
  });

  it("keeps the written scene for rows imported before the picture", () => {
    const item = cloudMistakeItem(row(null), "toeic", scene, summary);
    expect(item).toMatchObject({ imageId: null, passage: scene.body, choices: row(null).choices });
  });
});
