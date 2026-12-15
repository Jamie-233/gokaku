import { describe, expect, it } from "vitest";
import { examFromPathname, examHomeHref, examMistakesHref, examPricingHref, examStatsHref } from "./examContext.ts";

describe("examFromPathname", () => {
  it("extracts registered exam ids from exam-scoped routes", () => {
    expect(examFromPathname("/jlpt")).toBe("jlpt");
    expect(examFromPathname("/jlpt/mistakes")).toBe("jlpt");
    expect(examFromPathname("/jlpt/n3/practice/voc")).toBe("jlpt");
    expect(examFromPathname("/toeic")).toBe("toeic");
    expect(examFromPathname("/toeic/mistakes/review")).toBe("toeic");
    expect(examFromPathname("/toeic/practice/part-5")).toBe("toeic");
  });

  it("returns null on platform routes", () => {
    expect(examFromPathname("/")).toBeNull();
    expect(examFromPathname("/account")).toBeNull();
    expect(examFromPathname("/pricing")).toBeNull();
    expect(examFromPathname("/mistakes")).toBeNull();
  });
});

describe("exam route builders", () => {
  it("builds scoped links for any exam", () => {
    expect(examHomeHref("toeic")).toBe("/toeic");
    expect(examMistakesHref("toeic")).toBe("/toeic/mistakes");
    expect(examStatsHref("jlpt")).toBe("/jlpt/stats");
    expect(examPricingHref("jlpt")).toBe("/pricing?exam=jlpt");
  });
});
