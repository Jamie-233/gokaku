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

  it("ignores unregistered image ids and malformed audio ids in local snapshots", () => {
    const invalidImage = localReviewQuestion(part1Item({ imageId: "TOEIC-LIS-0001" }), "en");
    expect(invalidImage.imageId).toBeNull();
    expect(invalidImage.audioId).toBeNull();
    expect(hidesTextBeforeAnswer(invalidImage)).toBe(false);

    const invalidAudio = localReviewQuestion(part1Item({ audioId: "../bad" }), "en");
    expect(invalidAudio.imageId).toBe("TOEIC-LIS-0085");
    expect(invalidAudio.audioId).toBeNull();
    expect(hidesTextBeforeAnswer(invalidAudio)).toBe(false);
  });
});
