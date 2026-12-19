import { describe, expect, it } from "vitest";
import { LEVELS, type Level } from "./jlpt";
import { SAME_TOTAL_EXAMPLES, checkPass, checkerAnchor, judgeScaledScores, levelFromAnchor } from "./jlptPassCheck";
import { SCORING_RULES } from "./jlptScore";

function scoresTotalling(level: Level, total: number): number[] {
  const { categories } = SCORING_RULES[level];
  let spare = total - categories.reduce((sum, category) => sum + category.passMark, 0);
  return categories.map((category) => {
    const extra = Math.min(spare, category.maxScore - category.passMark);
    spare -= extra;
    return category.passMark + extra;
  });
}

describe("judgeScaledScores", () => {
  it("separates the two N2 examples that share a total of 90", () => {
    const [short, met] = SAME_TOTAL_EXAMPLES.map((scores) => judgeScaledScores("n2", scores));
    expect(short.categories.map((category) => category.score)).toEqual([40, 32, 18]);
    expect(met.categories.map((category) => category.score)).toEqual([40, 31, 19]);
    expect([short.total, met.total]).toEqual([90, 90]);
    expect([short.totalMargin, met.totalMargin]).toEqual([0, 0]);
    expect(short.outcome).toBe("sectionShort");
    expect(short.categories.map((category) => category.margin)).toEqual([21, 13, -1]);
    expect(short.practice).toEqual(["LIS"]);
    expect(met.outcome).toBe("pass");
    expect(met.categories[2].margin).toBe(0);
  });

  it.each(LEVELS)("passes %s exactly on every published mark and fails one point below", (level) => {
    const rule = SCORING_RULES[level];
    const marks = rule.categories.map((category) => category.passMark);
    const onTheLine = scoresTotalling(level, rule.totalPassMark);
    expect(judgeScaledScores(level, onTheLine)).toMatchObject({ outcome: "pass", totalMargin: 0 });

    const oneBelow = scoresTotalling(level, rule.totalPassMark - 1);
    expect(judgeScaledScores(level, oneBelow)).toMatchObject({ outcome: "totalShort", totalMargin: -1 });

    const listeningShort = rule.categories.map((category) => category.maxScore);
    listeningShort[listeningShort.length - 1] = 18;
    expect(judgeScaledScores(level, listeningShort)).toMatchObject({ outcome: "sectionShort", practice: ["LIS"] });

    expect(judgeScaledScores(level, marks.map(() => 0))).toMatchObject({
      outcome: "bothShort",
      total: 0,
      totalMargin: -rule.totalPassMark,
    });
  });

  it.each(["n4", "n5"] as const)("judges %s on two scoring sections and expands the combined one", (level) => {
    const verdict = judgeScaledScores(level, [37, 60]);
    expect(verdict.categories).toHaveLength(2);
    expect(verdict.outcome).toBe("sectionShort");
    expect(verdict.categories[0].margin).toBe(-1);
    expect(verdict.practice).toEqual(["VOC", "GRA", "REA"]);
  });

  it("points to the lowest section when only the total is short and to none at full marks", () => {
    expect(judgeScaledScores("n2", [30, 29, 30])).toMatchObject({ outcome: "totalShort", practice: ["REA"] });
    expect(judgeScaledScores("n2", [60, 60, 60])).toMatchObject({ outcome: "pass", practice: [] });
  });
});

describe("checkPass", () => {
  it("reports missing, non-integer and out-of-range scores per section", () => {
    expect(checkPass("n2", ["", "19.5", "61"])).toEqual({
      ok: false,
      issues: ["missing", "notInteger", "outOfRange"],
    });
    expect(checkPass("n2", ["  ", "abc", "-1"])).toEqual({
      ok: false,
      issues: ["missing", "notInteger", "outOfRange"],
    });
    expect(checkPass("n2", ["1e1", "80%", "40"])).toEqual({
      ok: false,
      issues: ["notInteger", "notInteger", null],
    });
    expect(checkPass("n2", ["40"])).toEqual({ ok: false, issues: [null, "missing", "missing"] });
  });

  it("uses the maximum of each section at the chosen level", () => {
    expect(checkPass("n5", ["120", "60"]).ok).toBe(true);
    expect(checkPass("n5", ["121", "61"])).toEqual({ ok: false, issues: ["outOfRange", "outOfRange"] });
  });

  it("accepts zero, padding and full-width digits", () => {
    expect(checkPass("n2", ["0", " 40 ", "６０"])).toMatchObject({
      ok: true,
      verdict: { total: 100, outcome: "sectionShort", practice: ["VOC", "GRA"] },
    });
  });
});

describe("checker anchors", () => {
  it.each(LEVELS)("round-trips %s", (level) => {
    expect(levelFromAnchor(`#${checkerAnchor(level)}`)).toBe(level);
  });

  it("ignores unrelated anchors", () => {
    for (const hash of ["", "#", "#faq-title", "#check-n6", "#check-N2", "#check-n2-40"]) {
      expect(levelFromAnchor(hash)).toBeNull();
    }
  });
});
