import { describe, expect, it } from "vitest";
import { examPickerEntries, homeExams, type ExamStatuses } from "./examUi";

const JLPT_ONLY: ExamStatuses = { jlpt: "live", toeic: "coming_soon", itpassport: "coming_soon", eiken: "coming_soon" };
const JLPT_AND_TOEIC: ExamStatuses = { ...JLPT_ONLY, toeic: "live" };

const order = (locale: string, statuses: ExamStatuses) => examPickerEntries(locale, {}, statuses).map((entry) => entry.exam);

describe("examPickerEntries order", () => {
  it("puts the live exam first, then Japanese revenue order", () => {
    expect(order("ja", JLPT_ONLY)).toEqual(["jlpt", "toeic", "itpassport", "eiken"]);
  });

  it("puts TOEIC ahead of JLPT for Japanese visitors once both are live", () => {
    expect(order("ja", JLPT_AND_TOEIC)).toEqual(["toeic", "jlpt", "itpassport", "eiken"]);
  });

  it("keeps JLPT first for en, zh and vi", () => {
    for (const locale of ["en", "zh", "vi"]) {
      expect(order(locale, JLPT_ONLY)).toEqual(["jlpt", "toeic", "itpassport", "eiken"]);
      expect(order(locale, JLPT_AND_TOEIC)).toEqual(["jlpt", "toeic", "itpassport", "eiken"]);
    }
  });
});

describe("examPickerEntries cards", () => {
  it("hides question counts below 100 and shows them from 100", () => {
    const [jlptSmall] = examPickerEntries("en", { jlpt: 99 }, JLPT_ONLY);
    const [jlptLarge] = examPickerEntries("en", { jlpt: 100 }, JLPT_ONLY);
    const [jlptUnknown] = examPickerEntries("en", {}, JLPT_ONLY);
    expect(jlptSmall).toEqual({ exam: "jlpt", kind: "live", href: "/jlpt", questionCount: null });
    expect(jlptLarge).toEqual({ exam: "jlpt", kind: "live", href: "/jlpt", questionCount: 100 });
    expect(jlptUnknown).toMatchObject({ kind: "live", questionCount: null });
  });

  it("links coming-soon TOEIC to its preview and leaves exams without a page unlinked", () => {
    const entries = examPickerEntries("ja", { toeic: 500 }, JLPT_ONLY);
    expect(entries.find((entry) => entry.exam === "toeic")).toEqual({ exam: "toeic", kind: "preview", href: "/toeic" });
    expect(entries.find((entry) => entry.exam === "itpassport")).toEqual({ exam: "itpassport", kind: "soon" });
    expect(entries.find((entry) => entry.exam === "eiken")).toEqual({ exam: "eiken", kind: "soon" });
  });

  it("links TOEIC as a live exam once it launches", () => {
    const entries = examPickerEntries("ja", { toeic: 54 }, JLPT_AND_TOEIC);
    expect(entries[0]).toEqual({ exam: "toeic", kind: "live", href: "/toeic", questionCount: null });
  });
});

describe("homeExams", () => {
  it("leads with TOEIC on Japanese home, marks IT Passport and Eiken not live, and moves live JLPT to aside", () => {
    expect(homeExams("ja", JLPT_AND_TOEIC)).toEqual({
      choices: [
        { exam: "toeic", live: true },
        { exam: "itpassport", live: false },
        { exam: "eiken", live: false },
      ],
      aside: "jlpt",
    });
  });

  it("treats preview exams as not live in homeExams and omits aside when JLPT is not live", () => {
    expect(homeExams("ja", JLPT_ONLY)).toEqual({
      choices: [
        { exam: "toeic", live: false },
        { exam: "itpassport", live: false },
        { exam: "eiken", live: false },
      ],
      aside: "jlpt",
    });

    const noLiveJlpt: ExamStatuses = { jlpt: "coming_soon", toeic: "live", itpassport: "coming_soon", eiken: "coming_soon" };
    expect(homeExams("ja", noLiveJlpt)).toEqual({
      choices: [
        { exam: "toeic", live: true },
        { exam: "itpassport", live: false },
        { exam: "eiken", live: false },
        { exam: "jlpt", live: false },
      ],
      aside: null,
    });
  });

  it("keeps JLPT and TOEIC side by side as live choices without aside for non-Japanese locales", () => {
    for (const locale of ["en", "zh", "vi"]) {
      expect(homeExams(locale, JLPT_AND_TOEIC)).toEqual({
        choices: [
          { exam: "jlpt", live: true },
          { exam: "toeic", live: true },
          { exam: "itpassport", live: false },
          { exam: "eiken", live: false },
        ],
        aside: null,
      });
    }
  });
});
