import { describe, expect, it } from "vitest";
import { highlightEvidence, masteredKey, parseMastered, withoutMastered } from "./mastered";

describe("mastered questions", () => {
  it("keeps guests, accounts and exams apart", () => {
    expect(new Set([masteredKey("toeic", null), masteredKey("jlpt", null), masteredKey("toeic", "a"), masteredKey("toeic", "b")]).size).toBe(4);
  });

  it("reads only a clean list of ids", () => {
    expect(parseMastered('["TOEIC-REA-0001","TOEIC-REA-0001",3,null]')).toEqual(["TOEIC-REA-0001"]);
    for (const raw of [null, "", "oops", "{}", '"x"']) expect(parseMastered(raw)).toEqual([]);
  });

  it("drops mastered questions from a practice set and keeps the order", () => {
    const set = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(withoutMastered(set, ["b"]).map((item) => item.id)).toEqual(["a", "c"]);
    expect(withoutMastered(set, [])).toEqual(set);
  });
});

describe("highlightEvidence", () => {
  it("marks every quote and merges overlaps", () => {
    expect(highlightEvidence("one two three two", ["two", "two three"])).toEqual([
      { text: "one ", evidence: false },
      { text: "two three", evidence: true },
      { text: " ", evidence: false },
      { text: "two", evidence: true },
    ]);
  });

  it("leaves the text alone without quotes or matches", () => {
    expect(highlightEvidence("abc", [])).toEqual([{ text: "abc", evidence: false }]);
    expect(highlightEvidence("abc", ["zzz"])).toEqual([{ text: "abc", evidence: false }]);
  });
});
