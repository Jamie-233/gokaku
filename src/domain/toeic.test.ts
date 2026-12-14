import { describe, expect, it } from "vitest";
import { hidesTextBeforeAnswer } from "../content/questionTypes.ts";
import { EXAMS, examOfQuestion } from "./exams.ts";
import { nextToeicPart, parseToeicPartSlug, toeicBlankMarker, toeicPartCount, toeicPartSlug } from "./toeic.ts";
import { weakestToeicPart } from "./toeicScore.ts";

describe("TOEIC parts", () => {
  it("round-trips part slugs and rejects anything else", () => {
    expect(parseToeicPartSlug(toeicPartSlug(5))).toBe(5);
    expect(parseToeicPartSlug("part-8")).toBeNull();
    expect(parseToeicPartSlug("5")).toBeNull();
    expect(parseToeicPartSlug("PART-5")).toBeNull();
  });

  it("wraps from Part 7 back to Part 1", () => {
    expect(nextToeicPart(4)).toBe(5);
    expect(nextToeicPart(7)).toBe(1);
  });

  it("counts both Part 7 question types together", () => {
    const counts = { toeic_single_passages: 9, toeic_multiple_passages: 4, toeic_incomplete_sentences: 15 };
    expect(toeicPartCount(counts, 7)).toBe(13);
    expect(toeicPartCount(counts, 5)).toBe(15);
    expect(toeicPartCount(counts, 1)).toBe(0);
  });

  it("hides only Part 1 and Part 2 text before answering, and only when there is audio", () => {
    const withAudio = (questionType: string | undefined) => hidesTextBeforeAnswer({ questionType, audioId: "TOEIC-LIS-G001" });
    expect(withAudio("toeic_photographs")).toBe(true);
    expect(withAudio("toeic_question_response")).toBe(true);
    expect(withAudio("toeic_talks")).toBe(false);
    expect(withAudio("quick_response")).toBe(false);
    expect(withAudio("unknown")).toBe(false);
    expect(withAudio(undefined)).toBe(false);
    expect(hidesTextBeforeAnswer({ questionType: "toeic_question_response", audioId: null })).toBe(false);
  });

  it("labels TOEIC choices with letters and JLPT choices with numbers", () => {
    expect(EXAMS[examOfQuestion("TOEIC-LIS-0001")].choiceMarkers).toEqual(["A", "B", "C", "D"]);
    expect(EXAMS[examOfQuestion("N3-VOC-0001")].choiceMarkers).toEqual(["1", "2", "3", "4"]);
  });
});

describe("TOEIC Part 6 blanks", () => {
  it("finds the blank a text-completion question asks about", () => {
    expect(toeicBlankMarker({ questionType: "toeic_text_completion", stem: "Select the best option for blank [3]." })).toBe("[3]");
  });

  it("ignores other question types and stems without a blank", () => {
    expect(toeicBlankMarker({ questionType: "toeic_single_passages", stem: "What is [1] about?" })).toBeNull();
    expect(toeicBlankMarker({ questionType: "toeic_text_completion", stem: "Choose the best sentence." })).toBeNull();
  });
});

describe("weakestToeicPart", () => {
  it("picks the lowest accuracy part and breaks ties by lower part number", () => {
    expect(
      weakestToeicPart([
        { part: 2, correct: 4, total: 5 },
        { part: 5, correct: 1, total: 2 },
        { part: 7, correct: 2, total: 4 },
      ]),
    ).toBe(5);
  });

  it("returns null when empty or every part is perfect", () => {
    expect(weakestToeicPart([])).toBeNull();
    expect(weakestToeicPart([{ part: 5, correct: 10, total: 10 }])).toBeNull();
  });
});
