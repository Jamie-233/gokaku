import { describe, expect, it } from "vitest";
import { buildContentCoverage, formatCoverageMarkdown } from "./coverage";
import type { Question } from "./model";

function sampleQuestion(overrides: Partial<Extract<Question, { exam: "jlpt" }>>): Question {
  return {
    exam: "jlpt",
    level: "n2",
    section: "GRA",
    questionType: "grammar_form",
    id: "N2-GRA-0001",
    group: null,
    stem: "stem",
    choices: ["a", "b", "c", "d"],
    answer: 1,
    explanations: { en: "e", ja: "j", zh: "z", vi: "v" },
    optionNotes: {},
    evidence: [],
    audioId: null,
    imageId: null,
    isFree: true,
    isActive: true,
    tags: [],
    source: { file: "content/jlpt/n2/gra.csv", row: 2 },
    ...overrides,
  };
}

describe("buildContentCoverage", () => {
  it("counts active, inactive, explanations, option notes, evidence and tags within scope", () => {
    const report = buildContentCoverage(
      [
        sampleQuestion({
          id: "N2-GRA-0001",
          optionNotes: {
            en: { "2": "no", "3": "no", "4": "no" },
            ja: { "2": "no", "3": "no", "4": "no" },
            zh: { "2": "no", "3": "no", "4": "no" },
            vi: { "2": "no", "3": "no", "4": "no" },
          },
          tags: ["逆接", "敬語"],
        }),
        sampleQuestion({
          id: "N2-GRA-0002",
          isActive: false,
          tags: ["ignored"],
        }),
        sampleQuestion({
          id: "N2-REA-0001",
          section: "REA",
          questionType: "short_passage",
          explanations: { zh: "z", vi: "v" },
          evidence: ["exact quote"],
          isFree: false,
        }),
        sampleQuestion({
          id: "N3-GRA-0001",
          level: "n3",
        }),
      ],
      { exam: "jlpt", level: "n2" },
    );

    expect(report.active).toBe(2);
    expect(report.inactive).toBe(1);
    expect(report.free).toBe(1);
    expect(report.allExplanations).toBe(1);
    expect(report.zhViExplanations).toBe(2);
    expect(report.allOptionNotes).toBe(1);
    expect(report.evidence).toBe(1);
    expect(report.tagged).toBe(1);
    expect(report.topTags).toEqual([
      { tag: "敬語", count: 1 },
      { tag: "逆接", count: 1 },
    ]);
    expect(report.sections.map((section) => [section.section, section.active, section.inactive])).toEqual([
      ["GRA", 1, 1],
      ["REA", 1, 0],
    ]);
  });

  it("requires every wrong choice in every language to count option notes as complete", () => {
    const report = buildContentCoverage(
      [
        sampleQuestion({
          id: "N2-GRA-0001",
          choices: ["a", "b", "c"],
          answer: 2,
          optionNotes: {
            en: { "1": "no", "3": "no" },
            ja: { "1": "no", "3": "no" },
            zh: { "1": "no", "3": "no" },
            vi: { "1": "no" },
          },
        }),
      ],
      { exam: "jlpt", level: "n2" },
    );

    expect(report.allOptionNotes).toBe(0);
  });

  it("renders a markdown summary table", () => {
    const report = buildContentCoverage([sampleQuestion({ tags: ["因果"] })], { exam: "jlpt", level: "n2" });
    const markdown = formatCoverageMarkdown(report);
    expect(markdown).toContain("# JLPT N2 题库覆盖报告");
    expect(markdown).toContain("| GRA | grammar_form | 1 | 0 | 1 | 0 | 0 | 1 |");
    expect(markdown).toContain("| 因果 | 1 |");
  });
});
