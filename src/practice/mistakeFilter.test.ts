import { describe, expect, it } from "vitest";
import {
  filterEquals,
  matchesMistakeFilter,
  mistakeFiltersForExam,
  mistakesHref,
  parseMistakeFilter,
  reviewHref,
} from "./mistakeFilter.ts";

describe("parseMistakeFilter", () => {
  it("parses JLPT level and section params and rejects invalid ones", () => {
    expect(parseMistakeFilter("jlpt", { level: "n3", section: "GRA" })).toEqual({ exam: "jlpt", level: "n3", section: "GRA" });
    expect(parseMistakeFilter("jlpt", { level: undefined, section: "GRA" })).toBeNull();
    expect(parseMistakeFilter("jlpt", { level: "n9", section: "GRA" })).toBeNull();
    expect(parseMistakeFilter("jlpt", { level: "n3", section: "gra" })).toBeNull();
  });

  it("parses TOEIC part params as numbers or slugs", () => {
    expect(parseMistakeFilter("toeic", { part: "5" })).toEqual({ exam: "toeic", part: 5 });
    expect(parseMistakeFilter("toeic", { part: "part-7" })).toEqual({ exam: "toeic", part: 7 });
    expect(parseMistakeFilter("toeic", { part: "8" })).toBeNull();
    expect(parseMistakeFilter("toeic", { level: "n3", section: "VOC" })).toBeNull();
  });
});

describe("mistakeFiltersForExam", () => {
  const mixed = [
    { questionId: "N3-LIS-0001", level: "n3", section: "LIS", questionType: null },
    { questionId: "N5-GRA-0001", level: "n5", section: "GRA", questionType: null },
    { questionId: "N3-VOC-0001", level: "n3", section: "VOC", questionType: null },
    { questionId: "TOEIC-REA-0081", level: "all", section: "REA", questionType: "toeic_single_passages" },
    { questionId: "TOEIC-REA-0001", level: "all", section: "REA", questionType: "toeic_incomplete_sentences" },
    { questionId: "TOEIC-REA-0095", level: "all", section: "REA", questionType: "toeic_multiple_passages" },
  ];

  it("extracts only JLPT filters in level then section order", () => {
    expect(mistakeFiltersForExam("jlpt", mixed)).toEqual([
      { exam: "jlpt", level: "n5", section: "GRA" },
      { exam: "jlpt", level: "n3", section: "VOC" },
      { exam: "jlpt", level: "n3", section: "LIS" },
    ]);
  });

  it("extracts only TOEIC Part filters in part order", () => {
    expect(mistakeFiltersForExam("toeic", mixed)).toEqual([
      { exam: "toeic", part: 5 },
      { exam: "toeic", part: 7 },
    ]);
  });
});

describe("matchesMistakeFilter", () => {
  const jlptItem = { questionId: "N3-VOC-0001", level: "n3", section: "VOC", questionType: null };
  const toeicItem = { questionId: "TOEIC-REA-0001", level: "all", section: "REA", questionType: "toeic_incomplete_sentences" };

  it("always isolates items to their own exam even without a sub-filter", () => {
    expect(matchesMistakeFilter("jlpt", jlptItem, null)).toBe(true);
    expect(matchesMistakeFilter("jlpt", toeicItem, null)).toBe(false);
    expect(matchesMistakeFilter("toeic", toeicItem, null)).toBe(true);
    expect(matchesMistakeFilter("toeic", jlptItem, null)).toBe(false);
  });

  it("filters JLPT by level+section and TOEIC by part", () => {
    expect(matchesMistakeFilter("jlpt", jlptItem, { exam: "jlpt", level: "n3", section: "VOC" })).toBe(true);
    expect(matchesMistakeFilter("jlpt", jlptItem, { exam: "jlpt", level: "n2", section: "VOC" })).toBe(false);
    expect(matchesMistakeFilter("toeic", toeicItem, { exam: "toeic", part: 5 })).toBe(true);
    expect(matchesMistakeFilter("toeic", toeicItem, { exam: "toeic", part: 7 })).toBe(false);
  });
});

describe("mistakesHref and reviewHref", () => {
  it("builds exam-scoped mistake and review links", () => {
    expect(mistakesHref("jlpt", null)).toBe("/jlpt/mistakes");
    expect(mistakesHref("jlpt", { exam: "jlpt", level: "n2", section: "REA" })).toBe("/jlpt/mistakes?level=n2&section=REA");
    expect(mistakesHref("toeic", { exam: "toeic", part: 5 })).toBe("/toeic/mistakes?part=5");
    expect(reviewHref("toeic", null)).toBe("/toeic/mistakes/review");
    expect(reviewHref("toeic", { exam: "toeic", part: 7 })).toBe("/toeic/mistakes/review?part=7");
    expect(filterEquals({ exam: "toeic", part: 5 }, { exam: "toeic", part: 5 })).toBe(true);
    expect(filterEquals({ exam: "toeic", part: 5 }, { exam: "toeic", part: 6 })).toBe(false);
  });
});
