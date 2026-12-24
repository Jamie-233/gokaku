import { describe, expect, it } from "vitest";
import { hidesTextBeforeAnswer } from "@/content/questionTypes";
import type { ReviewItem } from "@/practice/progress";
import { localReviewQuestion } from "./localReviewQuestion";

function part1Item(overrides: Partial<ReviewItem["snapshot"]> = {}): ReviewItem {
  return {
    questionId: "TOEIC-LIS-0085",
    level: "all",
    section: "LIS",
    questionType: "toeic_photographs",
    stage: 0,
    dueAt: 0,
    misses: 1,
    snapshot: {
      stem: "Look at the photograph scene and select the statement that best describes it.",
      choices: [
        "She is typing on a laptop computer.",
        "She is looking over a blueprint on a table.",
        "She is hanging framed drawings on a wall.",
        "She is rolling up papers to pack into a box.",
      ],
      answer: 2,
      explanation: "The woman is examining a floor plan.",
      explanationLanguage: "en",
      passage: "Photograph Scene: Inside a bright architectural studio, a woman examines a floor plan.",
      audioId: "TOEIC-LIS-G049",
      imageId: "TOEIC-LIS-0085",
      transcript: "M-US:\n(A) She is typing on a laptop computer.\n(B) She is looking over a blueprint on a table.",
      ...overrides,
    },
  };
}

function audioOnlyItem(overrides: Partial<ReviewItem["snapshot"]> = {}): ReviewItem {
  return {
    questionId: "N2-LIS-0054",
    level: "n2",
    section: "LIS",
    questionType: "quick_response",
    stage: 0,
    dueAt: 0,
    misses: 1,
    snapshot: {
      stem: "（なし。音声のみ）",
      choices: ["一", "二", "三"],
      answer: 2,
      explanation: "謝ってすぐ閉めるのが自然です。",
      passage: null,
      ...overrides,
    },
  };
}

describe("localReviewQuestion", () => {
  it("keeps audioId, imageId, and transcript for new Part 1 snapshots so blind listening stays active", () => {
    const question = localReviewQuestion(part1Item(), "en");
    expect(question).toMatchObject({
      id: "TOEIC-LIS-0085",
      audioId: "TOEIC-LIS-G049",
      imageId: "TOEIC-LIS-0085",
      known: {
        answer: 2,
        explanation: "The woman is examining a floor plan.",
        explanationLanguage: "en",
        transcript: expect.stringContaining("blueprint"),
      },
    });
    expect(hidesTextBeforeAnswer(question)).toBe(true);
  });

  it("keeps text choices answerable for legacy Part 1 snapshots saved without audioId", () => {
    const withImage = localReviewQuestion(part1Item({ audioId: undefined, transcript: undefined }), "en");
    expect(withImage.imageId).toBe("TOEIC-LIS-0085");
    expect(withImage.audioId).toBeNull();
    expect(withImage.known?.transcript).toBeNull();
    expect(hidesTextBeforeAnswer(withImage)).toBe(false);

    const textOnly = localReviewQuestion(part1Item({ imageId: undefined, audioId: undefined, transcript: undefined }), "en");
    expect(textOnly.imageId).toBeNull();
    expect(textOnly.audioId).toBeNull();
    expect(textOnly.passage).toContain("floor plan");
    expect(hidesTextBeforeAnswer(textOnly)).toBe(false);
  });

  it("drops an unregistered image id and still plays the audio like normal practice", () => {
    const question = localReviewQuestion(part1Item({ imageId: "TOEIC-LIS-0001" }), "en");
    expect(question.imageId).toBeNull();
    expect(question.audioId).toBe("TOEIC-LIS-G049");
    expect(question.passage).toContain("floor plan");
    expect(hidesTextBeforeAnswer(question)).toBe(true);
  });

  it.each(["../bad", "", 7, null, "N5-WORD-0001"])("ignores the unusable audio id %j", (audioId) => {
    const question = localReviewQuestion(part1Item({ audioId: audioId as string }), "en");
    expect(question.imageId).toBe("TOEIC-LIS-0085");
    expect(question.audioId).toBeNull();
    expect(hidesTextBeforeAnswer(question)).toBe(false);
  });

  it("keeps the audio of a JLPT listening question that has no picture", () => {
    const question = localReviewQuestion(audioOnlyItem({ audioId: "N2-LIS-G054" }), "ja");
    expect(question.audioId).toBe("N2-LIS-G054");
    expect(question.imageId).toBeNull();
  });

  it("loads a JLPT listening mistake saved before the audio id was stored", () => {
    const question = localReviewQuestion(audioOnlyItem(), "ja");
    expect(question).toMatchObject({ id: "N2-LIS-0054", section: "LIS", audioId: null, known: { answer: 2, transcript: null } });
  });
});
