import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ACTIVE_EXAM_KEY,
  clearActiveExam,
  examEntryHref,
  examFromPathname,
  examHomeHref,
  examMistakesHref,
  examPricingHref,
  examStatsHref,
  isFocusRoute,
  mistakesEntryHref,
  readActiveExam,
  saveActiveExam,
  subscribeActiveExam,
} from "./examContext.ts";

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

describe("navigation without an exam", () => {
  it("falls back to the exam list and the shared mistakes page", () => {
    expect(examEntryHref(null)).toBe("/#exams");
    expect(mistakesEntryHref(null)).toBe("/mistakes");
    expect(examEntryHref("jlpt")).toBe("/jlpt");
    expect(mistakesEntryHref("toeic")).toBe("/toeic/mistakes");
  });

  it("treats answering pages as focus routes", () => {
    expect(["/jlpt/n2/practice/gra", "/toeic/mock/toeic-01", "/toeic/mistakes/review"].every(isFocusRoute)).toBe(true);
    expect(["/", "/today", "/jlpt/mistakes", "/toeic"].some(isFocusRoute)).toBe(false);
  });
});

describe("active exam", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("never advertises a plan without a live paid exam", () => {
    expect(examPricingHref(null)).toBeNull();
    expect(examPricingHref("toeic")).toBeNull();
    expect(examPricingHref("eiken")).toBeNull();
    expect(examFromPathname("/eiken")).toBeNull();
  });

  it("ignores stale exams and clears only the selection, notifying the current tab", () => {
    const entries = new Map([[ACTIVE_EXAM_KEY, "eiken"], ["progress", "intact"]]);
    const localStorage = {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => entries.set(key, value),
      removeItem: (key: string) => entries.delete(key),
    };
    vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage }));
    const changed = vi.fn();
    const unsubscribe = subscribeActiveExam(changed);
    expect(readActiveExam()).toBeNull();
    saveActiveExam("toeic");
    expect(readActiveExam()).toBe("toeic");
    saveActiveExam("eiken");
    expect(readActiveExam()).toBe("toeic");
    clearActiveExam();
    expect(readActiveExam()).toBeNull();
    expect(entries.get("progress")).toBe("intact");
    unsubscribe();
    saveActiveExam("jlpt");
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("stays neutral when browser storage is unavailable", () => {
    vi.stubGlobal("window", {
      get localStorage() {
        throw new Error("Storage disabled");
      },
    });
    saveActiveExam("jlpt");
    expect(readActiveExam()).toBeNull();
    expect(() => clearActiveExam()).not.toThrow();
  });
});
