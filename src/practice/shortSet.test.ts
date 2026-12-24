import { describe, expect, it } from "vitest";
import {
  MAX_ROUND,
  nextJlptStep,
  nextToeicStep,
  parseRound,
  parseShortSet,
  parseToeicTarget,
  roundOf,
  SHORT_SET_SIZE,
  shortSetQuery,
  targetTags,
  type TargetCounts,
} from "./shortSet";
import { parseGoal } from "./studyGoal";
import type { LocalWeakSpot } from "./weakSpots";

const lisWeak: LocalWeakSpot = { exam: "toeic", level: "all", section: "LIS", misses: 3 };
const reaWeak: LocalWeakSpot = { exam: "toeic", level: "all", section: "REA", misses: 4 };
const jlptWeak: LocalWeakSpot = { exam: "jlpt", level: "n2", section: "REA", misses: 3 };

describe("short set parameters, rounds and target tags", () => {
  it("accepts only the configured short set size and valid TOEIC targets", () => {
    expect(parseShortSet("10")).toBe(SHORT_SET_SIZE);
    for (const invalid of [null, undefined, "", "0", "5", "9", "11", "100", 10, ["10"]]) {
      expect(parseShortSet(invalid)).toBeNull();
    }

    for (const valid of ["500", "600", "700", "750", "800", "850", "900", "950", "990"] as const) {
      expect(parseToeicTarget(valid)).toBe(valid);
    }
    for (const invalid of [null, undefined, "", "400", "650", "730", "860", "1000", 700, ["700"]]) {
      expect(parseToeicTarget(invalid)).toBeNull();
    }
  });

  it("parses valid round query strings 1 through 20 and falls back to 0 otherwise", () => {
    expect(parseRound("1")).toBe(1);
    expect(parseRound("10")).toBe(10);
    expect(parseRound("19")).toBe(19);
    expect(parseRound("20")).toBe(20);
    for (const invalid of [undefined, null, "", "0", "01", "21", "99", "-1", "1.5", 1, ["1"]]) {
      expect(parseRound(invalid)).toBe(0);
    }
  });

  it("advances roundOf every 10 answers today and caps at MAX_ROUND", () => {
    expect(roundOf(0)).toBe(0);
    expect(roundOf(9)).toBe(0);
    expect(roundOf(10)).toBe(1);
    expect(roundOf(19)).toBe(1);
    expect(roundOf(20)).toBe(2);
    expect(roundOf(200)).toBe(MAX_ROUND);
    expect(roundOf(350)).toBe(MAX_ROUND);
  });

  it("maps TOEIC score goals to difficulty tags and formats query strings", () => {
    expect(targetTags("500")).toEqual(["target:600"]);
    expect(targetTags("600")).toEqual(["target:600"]);
    expect(targetTags("700")).toEqual(["target:730"]);
    expect(targetTags("750")).toEqual(["target:730"]);
    for (const high of ["800", "850", "900", "950", "990"] as const) {
      expect(targetTags(high)).toEqual(["target:730", "target:860"]);
    }
    expect(shortSetQuery()).toBe("?set=10");
    expect(shortSetQuery("700")).toBe("?set=10&target=700");
    expect(shortSetQuery("700", 1)).toBe("?set=10&target=700&round=1");
    expect(shortSetQuery(null, 3)).toBe("?set=10&round=3");
  });
});

describe("nextToeicStep", () => {
  const richCounts: TargetCounts = {
    "700": { 2: 12, 3: 18, 5: 25, 7: 15 },
    "800": { 4: 14, 5: 20 },
  };

  it("prioritizes due reviews over focus, weak spots and target score", () => {
    const goal = parseGoal("toeic", '{"target":"700","focus":"rea"}');
    expect(nextToeicStep({ goal, due: 4, weak: lisWeak, round: 2 }, richCounts)).toEqual({
      kind: "review",
      count: 4,
    });
  });

  it("prioritizes learner focus over weak spots, picks the richest matching part, and includes positive rounds", () => {
    const goal = parseGoal("toeic", '{"target":"700","focus":"lis"}');
    expect(nextToeicStep({ goal, due: 0, weak: reaWeak }, richCounts)).toEqual({
      kind: "set",
      reason: "focus",
      section: "LIS",
      part: 3,
      target: "700",
      href: "/toeic/practice/part-3?set=10&target=700",
    });

    expect(nextToeicStep({ goal, due: 0, weak: reaWeak, round: 2 }, richCounts)).toEqual({
      kind: "set",
      reason: "focus",
      section: "LIS",
      part: 3,
      target: "700",
      href: "/toeic/practice/part-3?set=10&target=700&round=2",
    });
  });

  it("prioritizes a weak section with at least three misses over an unfocused target score", () => {
    const goal = parseGoal("toeic", '{"target":"800"}');
    expect(nextToeicStep({ goal, due: 0, weak: lisWeak }, richCounts)).toEqual({
      kind: "set",
      reason: "weak",
      section: "LIS",
      part: 4,
      target: "800",
      href: "/toeic/practice/part-4?set=10&target=800",
    });

    const minorWeak: LocalWeakSpot = { ...lisWeak, misses: 2 };
    expect(nextToeicStep({ goal, due: 0, weak: minorWeak }, richCounts)).toEqual({
      kind: "set",
      reason: "target",
      section: "REA",
      part: 5,
      target: "800",
      href: "/toeic/practice/part-5?set=10&target=800",
    });
  });

  it("falls back to an untargeted short set link when matching target questions are fewer than 10", () => {
    const scarceCounts: TargetCounts = {
      "700": { 2: 9, 3: 4, 5: 9, 7: 8 },
    };
    const targetOnly = parseGoal("toeic", '{"target":"700"}');
    expect(nextToeicStep({ goal: targetOnly, due: 0, weak: null }, scarceCounts)).toEqual({
      kind: "set",
      reason: "start",
      section: "REA",
      part: 5,
      target: null,
      href: "/toeic/practice/part-5?set=10",
    });

    const listeningFocus = parseGoal("toeic", '{"target":"700","focus":"lis"}');
    expect(nextToeicStep({ goal: listeningFocus, due: 0, weak: null, round: 1 }, scarceCounts)).toEqual({
      kind: "set",
      reason: "focus",
      section: "LIS",
      part: 2,
      target: null,
      href: "/toeic/practice/part-2?set=10&round=1",
    });

    expect(nextToeicStep({ goal: "skip", due: 0, weak: lisWeak }, scarceCounts)).toEqual({
      kind: "set",
      reason: "weak",
      section: "LIS",
      part: 2,
      target: null,
      href: "/toeic/practice/part-2?set=10",
    });
  });
});

describe("nextJlptStep", () => {
  const sections = ["VOC", "GRA", "REA", "LIS"] as const;

  it("returns null for invalid JLPT levels or an empty practiced level", () => {
    for (const invalid of ["", "all", "n0", "n6", "N2", "../../admin"]) {
      expect(nextJlptStep(invalid, { goal: null, due: 0, weak: null }, false, sections)).toBeNull();
    }
    expect(nextJlptStep("n2", { goal: null, due: 0, weak: null }, true, [])).toBeNull();
    expect(nextJlptStep("n2", { goal: null, due: 0, weak: null }, false, [])).toBeNull();
  });

  it("prioritizes due reviews, then focus, then weak spots, then diagnostic or starter set", () => {
    const goal = parseGoal("jlpt", '{"target":"n2","focus":"gra"}');
    expect(nextJlptStep("n2", { goal, due: 2, weak: jlptWeak }, false, sections)).toEqual({
      kind: "review",
      count: 2,
    });

    expect(nextJlptStep("n2", { goal, due: 0, weak: jlptWeak }, false, sections)).toEqual({
      kind: "set",
      reason: "focus",
      section: "GRA",
      part: null,
      target: null,
      href: "/jlpt/n2/practice/gra?set=10",
    });

    expect(nextJlptStep("n2", { goal, due: 0, weak: jlptWeak, round: 3 }, false, sections)).toEqual({
      kind: "set",
      reason: "focus",
      section: "GRA",
      part: null,
      target: null,
      href: "/jlpt/n2/practice/gra?set=10&round=3",
    });

    const otherLevelGoal = parseGoal("jlpt", '{"target":"n3","focus":"gra"}');
    expect(nextJlptStep("n2", { goal: otherLevelGoal, due: 0, weak: jlptWeak }, false, sections)).toEqual({
      kind: "set",
      reason: "weak",
      section: "REA",
      part: null,
      target: null,
      href: "/jlpt/n2/practice/rea?set=10",
    });

    const otherLevelWeak: LocalWeakSpot = { ...jlptWeak, level: "n5" };
    expect(nextJlptStep("n2", { goal: null, due: 0, weak: otherLevelWeak }, false, sections)).toEqual({
      kind: "diagnostic",
      href: "/jlpt/n2/diagnostic",
    });

    const belowThresholdWeak: LocalWeakSpot = { ...jlptWeak, misses: 2 };
    expect(nextJlptStep("n2", { goal: "skip", due: 0, weak: belowThresholdWeak }, true, ["GRA", "REA"])).toEqual({
      kind: "set",
      reason: "start",
      section: "GRA",
      part: null,
      target: null,
      href: "/jlpt/n2/practice/gra?set=10",
    });
  });

  it("follows the saved diagnostic over raw miss counts, but not over the chosen focus", () => {
    expect(nextJlptStep("n2", { goal: null, due: 0, weak: jlptWeak, diagnosed: "GRA" }, true, sections)).toEqual({
      kind: "set",
      reason: "diagnosed",
      section: "GRA",
      part: null,
      target: null,
      href: "/jlpt/n2/practice/gra?set=10",
    });
    const goal = parseGoal("jlpt", '{"target":"n2","focus":"voc"}');
    expect(nextJlptStep("n2", { goal, due: 0, weak: jlptWeak, diagnosed: "GRA" }, true, sections)).toMatchObject({ reason: "focus", section: "VOC" });
    expect(nextJlptStep("n2", { goal: null, due: 0, weak: jlptWeak, diagnosed: "LIS" }, true, ["VOC", "REA"])).toMatchObject({ reason: "weak", section: "REA" });
    expect(nextJlptStep("n2", { goal: null, due: 0, weak: jlptWeak, diagnosed: null }, true, sections)).toMatchObject({ reason: "weak", section: "REA" });
  });

  it("skips unavailable sections when choosing focus or weak spots", () => {
    const listeningGoal = parseGoal("jlpt", '{"focus":"lis"}');
    expect(nextJlptStep("n5", { goal: listeningGoal, due: 0, weak: { exam: "jlpt", level: "n5", section: "REA", misses: 3 } }, true, ["VOC", "REA"])).toEqual({
      kind: "set",
      reason: "weak",
      section: "REA",
      part: null,
      target: null,
      href: "/jlpt/n5/practice/rea?set=10",
    });
  });
});
