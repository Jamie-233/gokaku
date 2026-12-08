import { describe, expect, it } from "vitest";
import { SCORING_RULES, recommendedPracticeSections, scoreMockExam, type GradedMockItem } from "./jlptScore";

function buildItems(counts: { section: GradedMockItem["section"]; total: number; correct: number }[]): GradedMockItem[] {
  return counts.flatMap(({ section, total, correct }) =>
    Array.from({ length: total }, (_, index) => ({ section, correct: index < correct })),
  );
}

describe("scoreMockExam", () => {
  it("passes N1 when total >= 100 and every section >= 19", () => {
    const result = scoreMockExam(
      "n1",
      buildItems([
        { section: "VOC", total: 10, correct: 6 },
        { section: "GRA", total: 10, correct: 6 },
        { section: "REA", total: 10, correct: 6 },
        { section: "LIS", total: 10, correct: 6 },
      ]),
    );
    expect(result.totalScore).toBe(108);
    expect(result.passMark).toBe(100);
    expect(result.passed).toBe(true);
    expect(result.partial).toBe(false);
    expect(result.estimated).toBe(true);
  });

  it("fails N1 when total >= 100 but listening falls below 19", () => {
    const result = scoreMockExam(
      "n1",
      buildItems([
        { section: "VOC", total: 10, correct: 10 },
        { section: "REA", total: 10, correct: 10 },
        { section: "LIS", total: 10, correct: 3 },
      ]),
    );
    expect(result.totalScore).toBe(138);
    expect(result.categories.find((c) => c.key === "listening")?.score).toBe(18);
    expect(result.categories.find((c) => c.key === "listening")?.passed).toBe(false);
    expect(result.passed).toBe(false);
  });

  it("uses combined 120-point languageReading section with pass mark 38 for N5 and N4", () => {
    const n5Pass = scoreMockExam(
      "n5",
      buildItems([
        { section: "VOC", total: 5, correct: 3 },
        { section: "GRA", total: 5, correct: 2 },
        { section: "REA", total: 2, correct: 1 },
        { section: "LIS", total: 10, correct: 4 },
      ]),
    );
    expect(n5Pass.categories[0].maxScore).toBe(120);
    expect(n5Pass.categories[0].passMark).toBe(38);
    expect(n5Pass.categories[0].score).toBe(60);
    expect(n5Pass.categories[1].score).toBe(24);
    expect(n5Pass.totalScore).toBe(84);
    expect(n5Pass.passed).toBe(true);

    const n4FailSection = scoreMockExam(
      "n4",
      buildItems([
        { section: "VOC", total: 10, correct: 3 },
        { section: "LIS", total: 10, correct: 10 },
      ]),
    );
    expect(n4FailSection.totalScore).toBe(96);
    expect(n4FailSection.categories[0].score).toBe(36);
    expect(n4FailSection.passed).toBe(false);
  });

  it("handles partial sample mocks without listening proportionally", () => {
    const partial = scoreMockExam(
      "n5",
      buildItems([
        { section: "VOC", total: 5, correct: 4 },
        { section: "GRA", total: 4, correct: 3 },
        { section: "REA", total: 1, correct: 1 },
      ]),
    );
    expect(partial.partial).toBe(true);
    expect(partial.totalMax).toBe(120);
    expect(partial.totalScore).toBe(96);
    expect(partial.passed).toBe(true);
  });

  it("encodes official pass marks for every level", () => {
    expect(SCORING_RULES.n1.totalPassMark).toBe(100);
    expect(SCORING_RULES.n2.totalPassMark).toBe(90);
    expect(SCORING_RULES.n3.totalPassMark).toBe(95);
    expect(SCORING_RULES.n4.totalPassMark).toBe(90);
    expect(SCORING_RULES.n5.totalPassMark).toBe(80);
  });
});

describe("recommendedPracticeSections", () => {
  it("sorts failed categories by score ratio ascending and expands sections", () => {
    const result = scoreMockExam(
      "n1",
      buildItems([
        { section: "VOC", total: 10, correct: 8 },
        { section: "REA", total: 10, correct: 3 },
        { section: "LIS", total: 10, correct: 1 },
      ]),
    );
    expect(recommendedPracticeSections(result)).toEqual(["LIS", "REA"]);
  });

  it("picks only the lowest-scoring imperfect category when all assessed categories passed", () => {
    const result = scoreMockExam(
      "n3",
      buildItems([
        { section: "VOC", total: 10, correct: 9 },
        { section: "GRA", total: 10, correct: 9 },
        { section: "REA", total: 10, correct: 7 },
        { section: "LIS", total: 10, correct: 10 },
      ]),
    );
    expect(recommendedPracticeSections(result)).toEqual(["REA"]);
  });

  it("expands N5 languageReading failure into VOC, GRA and REA", () => {
    const onlyLangFailed = scoreMockExam(
      "n5",
      buildItems([
        { section: "VOC", total: 5, correct: 1 },
        { section: "GRA", total: 5, correct: 1 },
        { section: "REA", total: 2, correct: 1 },
        { section: "LIS", total: 10, correct: 8 },
      ]),
    );
    expect(recommendedPracticeSections(onlyLangFailed)).toEqual(["VOC", "GRA", "REA"]);

    const bothFailed = scoreMockExam(
      "n5",
      buildItems([
        { section: "VOC", total: 10, correct: 3 },
        { section: "GRA", total: 10, correct: 3 },
        { section: "LIS", total: 10, correct: 1 },
      ]),
    );
    expect(recommendedPracticeSections(bothFailed)).toEqual(["LIS", "VOC", "GRA", "REA"]);
  });

  it("expands N5 languageReading in partial sample mocks without listening", () => {
    const partialImperfect = scoreMockExam(
      "n5",
      buildItems([
        { section: "VOC", total: 5, correct: 4 },
        { section: "GRA", total: 4, correct: 3 },
        { section: "REA", total: 1, correct: 1 },
      ]),
    );
    expect(partialImperfect.partial).toBe(true);
    expect(partialImperfect.passed).toBe(true);
    expect(recommendedPracticeSections(partialImperfect)).toEqual(["VOC", "GRA", "REA"]);
  });

  it("returns empty array when all assessed categories are perfect or nothing is assessed", () => {
    const perfect = scoreMockExam(
      "n5",
      buildItems([
        { section: "VOC", total: 5, correct: 5 },
        { section: "GRA", total: 5, correct: 5 },
        { section: "REA", total: 2, correct: 2 },
        { section: "LIS", total: 5, correct: 5 },
      ]),
    );
    expect(recommendedPracticeSections(perfect)).toEqual([]);
    const empty = scoreMockExam("n5", []);
    expect(recommendedPracticeSections(empty)).toEqual([]);
  });
});
