import { describe, expect, it } from "vitest";
import { breakdownByQuestionType } from "./questionTypeBreakdown";

describe("breakdownByQuestionType", () => {
  it("counts correct answers per official question type", () => {
    const breakdown = breakdownByQuestionType([
      { questionType: "kanji_reading", correct: true },
      { questionType: "kanji_reading", correct: false },
      { questionType: "grammar_form", correct: true },
    ]);
    expect(breakdown).toEqual([
      { type: "kanji_reading", name: "漢字読み", section: "VOC", correct: 1, total: 2 },
      { type: "grammar_form", name: "文法形式の判断", section: "GRA", correct: 1, total: 1 },
    ]);
  });

  it("puts the weakest types first, then the ones that lost more points, then official order", () => {
    const breakdown = breakdownByQuestionType([
      { questionType: "task_listening", correct: true },
      { questionType: "orthography", correct: false },
      { questionType: "orthography", correct: true },
      { questionType: "kanji_reading", correct: false },
      { questionType: "short_passage", correct: false },
      { questionType: "short_passage", correct: false },
      { questionType: "paraphrase", correct: false },
    ]);
    expect(breakdown.map((row) => row.type)).toEqual([
      "short_passage",
      "kanji_reading",
      "paraphrase",
      "orthography",
      "task_listening",
    ]);
  });

  it("returns nothing for an empty review", () => {
    expect(breakdownByQuestionType([])).toEqual([]);
  });
});
