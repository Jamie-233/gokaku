import { describe, expect, it, vi } from "vitest";
import { highlightEvidence, masteredKey, mergeGuestMastered, parseMastered, readMastered, withoutMastered, writeMastered } from "./mastered";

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

  it("keeps the guest list when the account list cannot be written", () => {
    const guestKey = masteredKey("jlpt", null);
    const store = new Map<string, string>([[guestKey, JSON.stringify(["N2-VOC-0001"])]]);
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (key !== guestKey) throw new Error("quota");
          store.set(key, value);
        },
      },
      dispatchEvent: () => true,
    });
    try {
      mergeGuestMastered("jlpt", "user-1");
      expect(parseMastered(readMastered("jlpt", null))).toEqual(["N2-VOC-0001"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("merges guest mastered questions into a signed-in user's list", () => {
    const store = new Map<string, string>([
      [masteredKey("jlpt", null), JSON.stringify(["N2-VOC-0001", "N2-GRA-0001"])],
      [masteredKey("jlpt", "user-1"), JSON.stringify(["N2-GRA-0001", "N2-REA-0001"])],
    ]);
    const fakeWindow = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
      },
      dispatchEvent: () => true,
    };
    vi.stubGlobal("window", fakeWindow);
    try {
      expect(mergeGuestMastered("jlpt", "user-1")).toEqual(["N2-GRA-0001", "N2-REA-0001", "N2-VOC-0001"]);
      expect(JSON.parse(store.get(masteredKey("jlpt", "user-1")) ?? "[]")).toEqual([
        "N2-GRA-0001",
        "N2-REA-0001",
        "N2-VOC-0001",
      ]);
      expect(parseMastered(readMastered("jlpt", null))).toEqual([]);

      writeMastered("jlpt", "user-1", ["N2-GRA-0001"]);
      expect(mergeGuestMastered("jlpt", "user-1")).toEqual(["N2-GRA-0001"]);
      expect(mergeGuestMastered("jlpt", "user-2")).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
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
