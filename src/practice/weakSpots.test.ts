import { describe, expect, it } from "vitest";
import { localWeakSpot, pickWeakSpots, practiceHref, tallyAttempts, visibleWeakSpots, type TypeTally } from "./weakSpots.ts";

function tally(section: string, attempts: number, correct: number, level = "n3"): TypeTally {
  return { exam: "jlpt", level, section, attempts, correct };
}

describe("tallyAttempts", () => {
  it("groups question attempts by exam, level and section", () => {
    const rows = [
      { questionId: "N3-VOC-0001", correct: true },
      { questionId: "N3-VOC-0002", correct: false },
      { questionId: "N5-LIS-0001", correct: true },
      { questionId: "bogus", correct: true },
    ];
    expect(tallyAttempts(rows)).toEqual([tally("VOC", 2, 1), tally("LIS", 1, 1, "n5")]);
  });
});

describe("pickWeakSpots", () => {
  it("ignores types with fewer than 10 answers", () => {
    expect(pickWeakSpots([tally("VOC", 9, 0), tally("GRA", 40, 36)])).toEqual([]);
  });

  it("returns nothing when no type is 10 points below overall", () => {
    expect(pickWeakSpots([tally("VOC", 20, 15), tally("GRA", 20, 16)])).toEqual([]);
  });

  it("returns the weakest types first, at most three, with stable ties", () => {
    const rows = [
      tally("VOC", 50, 50),
      tally("GRA", 50, 50),
      tally("REA", 10, 3),
      tally("LIS", 10, 3),
      tally("VOC", 10, 2, "n4"),
      tally("GRA", 10, 4, "n4"),
    ];
    expect(pickWeakSpots(rows).map((spot) => [spot.level, spot.section, spot.accuracy])).toEqual([
      ["n4", "VOC", 20],
      ["n3", "LIS", 30],
      ["n3", "REA", 30],
    ]);
  });
});

describe("visibleWeakSpots", () => {
  const spots = pickWeakSpots([
    tally("VOC", 50, 50),
    tally("VOC", 10, 1, "n4"),
    tally("REA", 10, 2),
    tally("LIS", 10, 3, "n5"),
  ]);

  it("shows every spot with accuracy when all are accessible", () => {
    expect(visibleWeakSpots(spots, [true, true, true])).toEqual({ spots, locked: false });
  });

  it("keeps only the weakest locked spot without accuracy when none are accessible", () => {
    expect(visibleWeakSpots(spots, [false, false, false])).toEqual({
      spots: [{ exam: "jlpt", level: "n4", section: "VOC", attempts: 10, accuracy: null }],
      locked: true,
    });
  });

  it("shows accessible spots in full and only the weakest locked one with mixed access", () => {
    expect(visibleWeakSpots(spots, [false, true, false])).toEqual({
      spots: [
        { exam: "jlpt", level: "n4", section: "VOC", attempts: 10, accuracy: null },
        { exam: "jlpt", level: "n3", section: "REA", attempts: 10, accuracy: 20 },
      ],
      locked: true,
    });
    expect(visibleWeakSpots(spots, [true, false, false])).toEqual({
      spots: [
        { exam: "jlpt", level: "n4", section: "VOC", attempts: 10, accuracy: 10 },
        { exam: "jlpt", level: "n3", section: "REA", attempts: 10, accuracy: null },
      ],
      locked: true,
    });
  });
});

describe("localWeakSpot", () => {
  it("picks the type with the most misses", () => {
    const reviews = [
      { level: "n3" as const, section: "VOC" as const, misses: 2 },
      { level: "n3" as const, section: "GRA" as const, misses: 1 },
      { level: "n3" as const, section: "GRA" as const, misses: 2 },
    ];
    expect(localWeakSpot(reviews)).toEqual({ exam: "jlpt", level: "n3", section: "GRA", misses: 3 });
    expect(localWeakSpot([])).toBeNull();
  });
});

describe("practiceHref", () => {
  it("links to the section practice page", () => {
    expect(practiceHref({ exam: "jlpt", level: "n3", section: "REA" })).toBe("/jlpt/n3/practice/rea");
  });
});
