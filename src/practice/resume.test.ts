import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearPracticeResume,
  practiceFilterAction,
  readPracticeResume,
  restorePractice,
  savePracticeResume,
  type PracticeScope,
} from "./resume";

const scope: PracticeScope = { exam: "jlpt", href: "/jlpt/n2/practice/lis", userId: null };
const questions = [
  { id: "N2-LIS-0001", questionType: "task_listening", stem: "private" },
  { id: "N2-LIS-0007", questionType: "quick_response", stem: "private" },
  { id: "N2-LIS-0008", questionType: "quick_response", stem: "private" },
];
const bookmark = {
  ids: ["N2-LIS-0008", "N2-LIS-0007"],
  index: 1,
  activeType: "quick_response",
  shuffled: true,
  flags: ["N2-LIS-0007"],
};

describe("practice position", () => {
  const data = new Map<string, string>();
  beforeEach(() => {
    data.clear();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => data.set(key, value),
        removeItem: (key: string) => data.delete(key),
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("restores a filtered permutation and marks from current questions without persisting content or grades", () => {
    const state = { ...bookmark, results: [{ answer: 3 }], questions };
    savePracticeResume(scope, state);
    expect([...data.values()].join("")).not.toMatch(/private|results|answer|questions/);
    const updated = questions.map((item) => ({ ...item, stem: "updated" }));
    const restored = restorePractice(scope, updated);
    expect(restored).toEqual({
      questions: [updated[2], updated[1]],
      index: 1,
      activeType: "quick_response",
      shuffled: true,
      flagged: { "N2-LIS-0007": true },
    });
    expect(readPracticeResume("jlpt")).toEqual({ href: scope.href, index: 1, total: 2 });
  });

  it("separates guests, accounts, exams and routes, and clears only the finished route", () => {
    const signed = { ...scope, userId: "alice" };
    const other = { ...signed, href: "/jlpt/n3/practice/lis" };
    savePracticeResume(signed, bookmark);
    expect(readPracticeResume("jlpt")).toBeNull();
    expect(readPracticeResume("jlpt", "bob")).toBeNull();
    expect(readPracticeResume("toeic", "alice")).toBeNull();
    expect(restorePractice(other, questions)).toBeNull();
    savePracticeResume(other, { ...bookmark, ids: ["N3-LIS-0001"], flags: [], index: 0 });
    expect(readPracticeResume("jlpt", "alice")).toEqual({ href: other.href, index: 0, total: 1 });
    expect(restorePractice(signed, questions)?.index).toBe(1);
    clearPracticeResume(signed);
    expect(readPracticeResume("jlpt", "alice")?.href).toBe(other.href);
    clearPracticeResume(other);
    expect(readPracticeResume("jlpt", "alice")).toBeNull();
    expect(restorePractice(other, [{ id: "N3-LIS-0001", questionType: "quick_response" }])).toBeNull();
  });

  it("supports TOEIC parts without mixing them", () => {
    const part = { exam: "toeic", href: "/toeic/practice/part-7", userId: null } as const;
    savePracticeResume(part, { ...bookmark, ids: ["TOEIC-REA-0001"], activeType: "all", flags: [], index: 0 });
    expect(readPracticeResume("toeic")).toEqual({ href: part.href, index: 0, total: 1 });
    expect(restorePractice({ ...part, href: "/toeic/practice/part-5" }, [{ id: "TOEIC-REA-0001" }])).toBeNull();
  });

  it("does not link a TOEIC filter from a different part of the same section", () => {
    const part = { exam: "toeic", href: "/toeic/practice/part-5", userId: null } as const;
    savePracticeResume(part, { ids: ["TOEIC-REA-0001"], activeType: "toeic_text_completion", shuffled: false, flags: [], index: 0 });
    expect(readPracticeResume("toeic")).toBeNull();
  });

  it("keeps valid marks outside the filter and drops unavailable marks", () => {
    savePracticeResume(scope, { ...bookmark, flags: ["N2-LIS-0001", "N2-LIS-0099"] });
    expect(restorePractice(scope, questions)?.flagged).toEqual({ "N2-LIS-0001": true });
  });

  it("drops stale positions after availability, entitlement or type changes", () => {
    savePracticeResume(scope, bookmark);
    expect(restorePractice(scope, questions.slice(1))).not.toBeNull();
    expect(restorePractice(scope, questions.slice(0, 2))).toBeNull();
    expect(restorePractice(scope, [...questions, { id: "N2-LIS-0009", questionType: "quick_response" }])).toBeNull();
    expect(restorePractice(scope, questions.map((item) => ({ ...item, questionType: "task_listening" })))).toBeNull();
  });

  it.each(["//evil.test", "/zh/jlpt/n2/practice/lis", "/jlpt/n2/mock/01", "/jlpt/n2/practice/lis?redirect=x", "/toeic/practice/part-7"])(
    "does not expose an unsafe or mismatched destination %s",
    (href) => {
      savePracticeResume({ ...scope, href }, bookmark);
      expect(readPracticeResume("jlpt")).toBeNull();
    },
  );

  it.each([{ index: -1 }, { index: 2 }, { index: 0.1 }, { ids: ["N2-LIS-0008", "N2-LIS-0008"] }, { activeType: "invalid" }])(
    "rejects malformed state %o",
    (invalid) => {
      savePracticeResume(scope, { ...bookmark, ...invalid });
      expect(readPracticeResume("jlpt")).toBeNull();
      expect(restorePractice(scope, questions)).toBeNull();
    },
  );

  it("keeps daily sets separate from the full practice route and rejects altered parameters", () => {
    const daily = { ...scope, href: scope.href + "?daily=11" };
    savePracticeResume(scope, bookmark);
    savePracticeResume(daily, { ...bookmark, index: 0 });
    expect(readPracticeResume("jlpt")?.href).toBe(daily.href);
    expect(restorePractice(scope, questions)?.index).toBe(1);
    expect(restorePractice(daily, questions)?.index).toBe(0);
    clearPracticeResume(daily);
    for (const suffix of ["?daily=0", "?daily=99", "?daily=11&other=1", "?daily=11#test"]) {
      savePracticeResume({ ...scope, href: scope.href + suffix }, bookmark);
      expect(readPracticeResume("jlpt")).toBeNull();
    }
    expect(restorePractice(scope, questions)?.index).toBe(1);
  });

  it("expires daily practice at midnight in Japan", () => {
    const daily = { ...scope, href: scope.href + "?daily=11" };
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-21T14:59:59Z"));
      savePracticeResume(daily, bookmark);
      expect(readPracticeResume("jlpt")?.index).toBe(1);
      vi.setSystemTime(new Date("2026-12-21T15:00:00Z"));
      expect(readPracticeResume("jlpt")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back safely without usable storage", () => {
    vi.stubGlobal("window", { get localStorage() { throw new Error("storage blocked"); } });
    savePracticeResume(scope, bookmark);
    expect(readPracticeResume("jlpt")).toBeNull();
    expect(restorePractice(scope, questions)).toBeNull();
    clearPracticeResume(scope);
  });
});

describe("practice filter protection", () => {
  const current = { activeType: "all", shuffled: false, checking: false, hasProgress: true };
  it("keeps the current round for a repeated click or an in-flight answer", () => {
    expect(practiceFilterAction(current, "all", false)).toBe("keep");
    expect(practiceFilterAction({ ...current, checking: true }, "quick_response", false)).toBe("keep");
  });
  it("confirms destructive changes only after progress", () => {
    expect(practiceFilterAction(current, "all", true)).toBe("confirm");
    expect(practiceFilterAction(current, "quick_response", false)).toBe("confirm");
    expect(practiceFilterAction({ ...current, hasProgress: false }, "quick_response", false)).toBe("change");
  });
});
