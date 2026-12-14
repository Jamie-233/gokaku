import { describe, expect, it } from "vitest";
import { matchesType, mistakeTypes, mistakesHref, parseMistakeType, reviewHref } from "./mistakeFilter.ts";

describe("parseMistakeType", () => {
  it("accepts a known level and section", () => {
    expect(parseMistakeType("n3", "GRA")).toEqual({ level: "n3", section: "GRA" });
  });

  it("rejects missing or unknown values", () => {
    expect(parseMistakeType(undefined, "GRA")).toBeNull();
    expect(parseMistakeType("n9", "GRA")).toBeNull();
    expect(parseMistakeType("n3", "gra")).toBeNull();
  });
});

describe("mistakeTypes", () => {
  it("lists each type once, ordered by level then section", () => {
    const items = [
      { level: "n3", section: "LIS" },
      { level: "n5", section: "GRA" },
      { level: "n3", section: "VOC" },
      { level: "n3", section: "LIS" },
    ] as const;
    expect(mistakeTypes(items)).toEqual([
      { level: "n5", section: "GRA" },
      { level: "n3", section: "VOC" },
      { level: "n3", section: "LIS" },
    ]);
  });
});

describe("matchesType", () => {
  it("keeps every item without a filter and only the type with one", () => {
    const item = { level: "n3", section: "VOC" } as const;
    expect(matchesType(item, null)).toBe(true);
    expect(matchesType(item, { level: "n3", section: "VOC" })).toBe(true);
    expect(matchesType(item, { level: "n2", section: "VOC" })).toBe(false);
  });
});

describe("mistakesHref", () => {
  it("round-trips through parseMistakeType", () => {
    const url = new URL(mistakesHref({ level: "n2", section: "REA" }), "https://x.test");
    expect(parseMistakeType(url.searchParams.get("level") ?? undefined, url.searchParams.get("section") ?? undefined)).toEqual({ level: "n2", section: "REA" });
    expect(mistakesHref(null)).toBe("/mistakes");
  });
});

describe("reviewHref", () => {
  it("builds filtered and unfiltered review links", () => {
    const url = new URL(reviewHref({ level: "n3", section: "VOC" }), "https://x.test");
    expect(url.pathname).toBe("/mistakes/review");
    expect(parseMistakeType(url.searchParams.get("level") ?? undefined, url.searchParams.get("section") ?? undefined)).toEqual({ level: "n3", section: "VOC" });
    expect(reviewHref(null)).toBe("/mistakes/review");
  });
});
