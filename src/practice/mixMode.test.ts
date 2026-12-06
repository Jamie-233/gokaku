import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRACTICE_MIX_CONFIG,
  describeMixPlan,
  lowerAdjacentLevel,
  mixPracticeQuestions,
  normalizePracticeMixConfig,
  upperAdjacentLevel,
} from "./mixMode";

const makePool = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, idx) => ({ id: `${prefix}-${String(idx + 1).padStart(4, "0")}`, level: prefix }));

describe("practice mixMode", () => {
  it("resolves adjacent lower and upper JLPT levels accurately", () => {
    expect(lowerAdjacentLevel("n1")).toBe("n2");
    expect(lowerAdjacentLevel("n2")).toBe("n3");
    expect(lowerAdjacentLevel("n3")).toBe("n4");
    expect(lowerAdjacentLevel("n4")).toBe("n5");
    expect(lowerAdjacentLevel("n5")).toBeNull();

    expect(upperAdjacentLevel("n5")).toBe("n4");
    expect(upperAdjacentLevel("n4")).toBe("n3");
    expect(upperAdjacentLevel("n3")).toBe("n2");
    expect(upperAdjacentLevel("n2")).toBe("n1");
    expect(upperAdjacentLevel("n1")).toBeNull();
  });

  it("normalizes and clamps invalid config payloads safely", () => {
    expect(normalizePracticeMixConfig(null)).toEqual(DEFAULT_PRACTICE_MIX_CONFIG);
    expect(normalizePracticeMixConfig({ mode: "mixed", lowerPercent: 80, upperPercent: 30 })).toEqual({
      mode: "mixed",
      lowerPercent: 50,
      upperPercent: 10,
    });
    expect(normalizePracticeMixConfig({ mode: "unknown", lowerPercent: -5, upperPercent: 15 })).toEqual({
      mode: "normal",
      lowerPercent: 0,
      upperPercent: 15,
    });
  });

  it("returns primary questions untouched in normal mode", () => {
    const n1 = makePool("n1", 20);
    const n2 = makePool("n2", 20);
    const result = mixPracticeQuestions(n1, n2, [], { mode: "normal", lowerPercent: 20, upperPercent: 20 }, "2026-12-07");
    expect(result).toEqual(n1);
  });

  it("mixes 20% N2 questions into N1 practice evenly and deterministically", () => {
    const n1 = makePool("n1", 20);
    const n2 = makePool("n2", 20);
    const first = mixPracticeQuestions(n1, n2, [], { mode: "mixed", lowerPercent: 20, upperPercent: 0 }, "2026-12-07:n1:VOC");
    const second = mixPracticeQuestions(n1, n2, [], { mode: "mixed", lowerPercent: 20, upperPercent: 0 }, "2026-12-07:n1:VOC");
    expect(first).toEqual(second);
    expect(first).toHaveLength(24);
    expect(first.filter((q) => q.level === "n2")).toHaveLength(4);
    expect(new Set(first.map((q) => q.id)).size).toBe(24);
  });

  it("mixes upper N4 questions into N5 practice and both directions into N3", () => {
    const n5 = makePool("n5", 20);
    const n4 = makePool("n4", 20);
    const n5Mixed = mixPracticeQuestions(n5, [], n4, { mode: "mixed", lowerPercent: 20, upperPercent: 15 }, "2026-12-07:n5:VOC");
    expect(n5Mixed).toHaveLength(23);
    expect(n5Mixed.filter((q) => q.level === "n4")).toHaveLength(3);

    const n3 = makePool("n3", 20);
    const n2 = makePool("n2", 20);
    const n3Mixed = mixPracticeQuestions(n3, n4, n2, { mode: "mixed", lowerPercent: 20, upperPercent: 10 }, "2026-12-07:n3:VOC");
    expect(n3Mixed).toHaveLength(26);
    expect(n3Mixed.filter((q) => q.level === "n4")).toHaveLength(4);
    expect(n3Mixed.filter((q) => q.level === "n2")).toHaveLength(2);
  });

  it("describes per-level mix previews cleanly", () => {
    const preview = describeMixPlan({ mode: "mixed", lowerPercent: 20, upperPercent: 10 });
    expect(preview.find((item) => item.level === "n1")).toEqual({
      level: "n1",
      lower: { level: "n2", percent: 20 },
      upper: null,
    });
    expect(preview.find((item) => item.level === "n5")).toEqual({
      level: "n5",
      lower: null,
      upper: { level: "n4", percent: 10 },
    });
  });
});
