import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearPracticeResume,
  practiceFilterAction,
  practicePlace,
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

  it("resumes ?set=10 and ?set=10&target=700 without overwriting ordinary practice, expires next JST day, and rejects invalid queries", () => {
    const toeicQuestions = [
      { id: "TOEIC-REA-0001", questionType: "toeic_incomplete_sentences" },
      { id: "TOEIC-REA-0002", questionType: "toeic_incomplete_sentences" },
    ];
    const toeicBookmark = {
      ids: ["TOEIC-REA-0001", "TOEIC-REA-0002"],
      index: 1,
      activeType: "all",
      shuffled: false,
      flags: ["TOEIC-REA-0002"],
    };
    const toeicFull: PracticeScope = { exam: "toeic", href: "/toeic/practice/part-5", userId: null };
    const toeicShort: PracticeScope = { exam: "toeic", href: "/toeic/practice/part-5?set=10", userId: null };
    const toeicTargeted: PracticeScope = { exam: "toeic", href: "/toeic/practice/part-5?set=10&target=700", userId: null };
    const jlptShort: PracticeScope = { ...scope, href: "/jlpt/n2/practice/lis?set=10" };

    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-21T14:59:59Z"));
      savePracticeResume(scope, bookmark);
      savePracticeResume(jlptShort, { ...bookmark, index: 0 });
      expect(readPracticeResume("jlpt")).toEqual({ href: jlptShort.href, index: 0, total: 2 });
      expect(restorePractice(jlptShort, questions)?.index).toBe(0);
      expect(restorePractice(scope, questions)?.index).toBe(1);

      savePracticeResume(toeicFull, toeicBookmark);
      savePracticeResume(toeicShort, { ...toeicBookmark, index: 0 });
      expect(readPracticeResume("toeic")).toEqual({ href: toeicShort.href, index: 0, total: 2 });
      expect(restorePractice(toeicShort, toeicQuestions)?.index).toBe(0);

      savePracticeResume(toeicTargeted, { ...toeicBookmark, index: 0, flags: [] });
      expect(readPracticeResume("toeic")).toEqual({ href: toeicTargeted.href, index: 0, total: 2 });
      expect(restorePractice(toeicTargeted, toeicQuestions)).toEqual({
        questions: toeicQuestions,
        index: 0,
        activeType: "all",
        shuffled: false,
        flagged: {},
      });
      expect(restorePractice(toeicFull, toeicQuestions)?.index).toBe(1);

      for (const badJlpt of ["?set=0", "?set=5", "?set=20", "?set=10&target=700", "?daily=10&set=10", "?target=n2"]) {
        savePracticeResume({ ...scope, href: scope.href + badJlpt }, bookmark);
      }
      expect(readPracticeResume("jlpt")?.href).toBe(jlptShort.href);

      for (const badToeic of ["?set=5", "?set=10&target=650", "?set=10&target=999", "?target=700", "?daily=10", "?set=10&target=700&extra=1"]) {
        savePracticeResume({ ...toeicFull, href: toeicFull.href + badToeic }, toeicBookmark);
      }
      expect(readPracticeResume("toeic")?.href).toBe(toeicTargeted.href);

      const jlptRound: PracticeScope = { ...scope, href: "/jlpt/n2/practice/lis?set=10&round=2" };
      const toeicRound: PracticeScope = { exam: "toeic", href: "/toeic/practice/part-5?set=10&target=700&round=20", userId: null };
      savePracticeResume(jlptRound, { ...bookmark, index: 0 });
      savePracticeResume(toeicRound, { ...toeicBookmark, index: 0 });
      expect(readPracticeResume("jlpt")?.href).toBe(jlptRound.href);
      expect(readPracticeResume("toeic")?.href).toBe(toeicRound.href);

      vi.setSystemTime(new Date("2026-12-21T15:00:00Z"));
      expect(readPracticeResume("jlpt")).toBeNull();
      expect(restorePractice(jlptShort, questions)).toBeNull();
      expect(restorePractice(jlptRound, questions)).toBeNull();
      expect(readPracticeResume("toeic")).toBeNull();
      expect(restorePractice(toeicShort, toeicQuestions)).toBeNull();
      expect(restorePractice(toeicTargeted, toeicQuestions)).toBeNull();
      expect(restorePractice(toeicRound, toeicQuestions)).toBeNull();
      expect(restorePractice(scope, questions)?.index).toBe(1);
      expect(restorePractice(toeicFull, toeicQuestions)?.index).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects short-set bookmarks with an invalid round parameter", () => {
    const toeicQuestions = [
      { id: "TOEIC-REA-0001", questionType: "toeic_incomplete_sentences" },
      { id: "TOEIC-REA-0002", questionType: "toeic_incomplete_sentences" },
    ];
    const toeicBookmark = {
      ids: ["TOEIC-REA-0001", "TOEIC-REA-0002"],
      index: 0,
      activeType: "all",
      shuffled: false,
      flags: [],
    };

    for (const badJlpt of [
      "?set=10&round=0",
      "?set=10&round=01",
      "?set=10&round=21",
      "?set=10&round=-1",
      "?set=10&round=abc",
      "?daily=11&round=1",
      "?round=1",
    ]) {
      const candidate: PracticeScope = { ...scope, href: scope.href + badJlpt };
      savePracticeResume(candidate, bookmark);
      expect(readPracticeResume("jlpt")).toBeNull();
      expect(restorePractice(candidate, questions)).toBeNull();
    }

    for (const badToeic of [
      "?set=10&round=0",
      "?set=10&round=01",
      "?set=10&round=21",
      "?set=10&target=700&round=0",
      "?set=10&target=700&round=21",
      "?set=10&round=1&target=700",
      "?round=1",
    ]) {
      const candidate: PracticeScope = { exam: "toeic", href: "/toeic/practice/part-5" + badToeic, userId: null };
      savePracticeResume(candidate, toeicBookmark);
      expect(readPracticeResume("toeic")).toBeNull();
      expect(restorePractice(candidate, toeicQuestions)).toBeNull();
    }
  });

  it("supports non-JLPT exams driven by EXAMS levels and sections", () => {
    const itScope: PracticeScope = { exam: "itpassport", href: "/itpassport/practice/str?set=10", userId: null };
    const itQuestions = [{ id: "ITPASS-STR-0001", questionType: "itpassport_strategy" }];
    savePracticeResume(itScope, { ids: ["ITPASS-STR-0001"], index: 0, activeType: "all", shuffled: false, flags: [] });
    expect(readPracticeResume("itpassport")).toEqual({ href: itScope.href, index: 0, total: 1 });
    expect(restorePractice(itScope, itQuestions)?.index).toBe(0);

    const eikenScope: PracticeScope = { exam: "eiken", href: "/eiken/pre2/practice/rea?set=10&round=2", userId: null };
    const eikenQuestions = [{ id: "EIKEN-PRE2-REA-0001" }];
    savePracticeResume(eikenScope, { ids: ["EIKEN-PRE2-REA-0001"], index: 0, activeType: "all", shuffled: false, flags: [] });
    expect(readPracticeResume("eiken")).toEqual({ href: eikenScope.href, index: 0, total: 1 });
    expect(restorePractice(eikenScope, eikenQuestions)?.index).toBe(0);

    savePracticeResume({ exam: "itpassport", href: "/itpassport/practice/voc?set=10", userId: null }, { ids: ["ITPASS-STR-0001"], index: 0, activeType: "all", shuffled: false, flags: [] });
    expect(readPracticeResume("itpassport")?.href).toBe(itScope.href);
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

describe("practicePlace", () => {
  it("names the level and section of registered practice routes and the part of TOEIC practice", () => {
    expect(practicePlace("/jlpt/n2/practice/gra?set=10")).toEqual({ level: "n2", section: "GRA" });
    expect(practicePlace("/jlpt/n5/practice/lis")).toEqual({ level: "n5", section: "LIS" });
    expect(practicePlace("/toeic/practice/part-5?set=10&target=700")).toEqual({ part: 5 });
    expect(practicePlace("/itpassport/practice/str?set=10")).toEqual({ level: "all", section: "STR" });
    expect(practicePlace("/itpassport/all/practice/tec")).toEqual({ level: "all", section: "TEC" });
    expect(practicePlace("/eiken/pre2/practice/wri?set=10")).toEqual({ level: "pre2", section: "WRI" });
  });

  it("knows no place outside practice", () => {
    for (const href of ["/", "/jlpt/n2", "/toeic/practice/part-9", "/jlpt/n9/practice/gra", "/itpassport/practice/voc", "/eiken/n2/practice/rea", ""]) {
      expect(practicePlace(href)).toBeNull();
    }
  });
});
