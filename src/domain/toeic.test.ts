import { describe, expect, it } from "vitest";
import { isBlindQuestionType } from "../content/questionTypes.ts";
import { EXAMS, examOfQuestion } from "./exams.ts";
import { nextToeicPart, parseToeicPartSlug, toeicPartCount, toeicPartSlug } from "./toeic.ts";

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

  it("hides only Part 1 and Part 2 text before answering", () => {
    expect(isBlindQuestionType("toeic_photographs")).toBe(true);
    expect(isBlindQuestionType("toeic_question_response")).toBe(true);
    expect(isBlindQuestionType("toeic_talks")).toBe(false);
    expect(isBlindQuestionType("quick_response")).toBe(false);
    expect(isBlindQuestionType("unknown")).toBe(false);
    expect(isBlindQuestionType(undefined)).toBe(false);
  });

  it("labels TOEIC choices with letters and JLPT choices with numbers", () => {
    expect(EXAMS[examOfQuestion("TOEIC-LIS-0001")].choiceMarkers).toEqual(["A", "B", "C", "D"]);
    expect(EXAMS[examOfQuestion("N3-VOC-0001")].choiceMarkers).toEqual(["1", "2", "3", "4"]);
  });
});
