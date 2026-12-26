import { describe, expect, it } from "vitest";
import { parseToeicTarget } from "../practice/shortSet";
import { firstSetHref, resolveCurrentExam, savedTarget, targetChoices } from "./currentExam";
import { EXAMS } from "./exams";
import type { ExamId } from "./exams";

const live: ExamId[] = ["jlpt", "toeic"];

describe("resolveCurrentExam", () => {
  it("starts a new visitor on the first open exam at its starting target", () => {
    expect(resolveCurrentExam({ asked: {}, remembered: {}, live })).toEqual({ exam: "jlpt", target: "n2" });
    expect(resolveCurrentExam({ asked: {}, remembered: {}, live: ["toeic", "jlpt"] })).toEqual({ exam: "toeic", target: "700" });
  });

  it("puts the URL before what the visitor used last", () => {
    const remembered = { exam: "jlpt", level: "n1" };
    expect(resolveCurrentExam({ asked: { exam: "toeic", level: "800" }, remembered, live })).toEqual({ exam: "toeic", target: "800" });
    expect(resolveCurrentExam({ asked: { level: "n4" }, remembered, live })).toEqual({ exam: "jlpt", target: "n4" });
    expect(resolveCurrentExam({ asked: {}, remembered, live })).toEqual({ exam: "jlpt", target: "n1" });
  });

  it("uses the saved goal when the URL names only the exam", () => {
    expect(resolveCurrentExam({ asked: { exam: "toeic" }, remembered: { exam: "jlpt", level: "900" }, live })).toEqual({ exam: "toeic", target: "900" });
  });

  it("never carries a level over to an exam that does not have it", () => {
    expect(resolveCurrentExam({ asked: { exam: "toeic" }, remembered: { exam: "jlpt", level: "n1" }, live })).toEqual({ exam: "toeic", target: "700" });
    expect(resolveCurrentExam({ asked: { exam: "toeic", level: "n1" }, remembered: {}, live })).toEqual({ exam: "toeic", target: "700" });
  });

  it("ignores nonsense and exams that are not open", () => {
    for (const exam of ["eiken", "itpassport", "constructor", "../admin", "", null, undefined]) {
      expect(resolveCurrentExam({ asked: { exam, level: "n9" }, remembered: { exam, level: "<b>" }, live })).toEqual({ exam: "jlpt", target: "n2" });
      expect(resolveCurrentExam({ asked: { exam }, remembered: { exam: "toeic" }, live })).toEqual({ exam: "toeic", target: "700" });
    }
  });

  it("accepts levels and exams in any case", () => {
    expect(resolveCurrentExam({ asked: { exam: "JLPT", level: " N3 " }, remembered: {}, live })).toEqual({ exam: "jlpt", target: "n3" });
  });

  it("returns null only when no exam is open", () => {
    expect(resolveCurrentExam({ asked: { exam: "jlpt", level: "n2" }, remembered: { exam: "toeic" }, live: [] })).toBeNull();
    expect(resolveCurrentExam({ asked: {}, remembered: {}, live: ["itpassport"] })).toEqual({ exam: "itpassport", target: "" });
  });
});

describe("savedTarget", () => {
  const toeic = { exam: "toeic", target: "700" } as const;

  it("shows the learner's own goal, also one that has no button on the home page", () => {
    expect(savedTarget(toeic, {}, "850")).toEqual({ exam: "toeic", target: "850" });
    expect(savedTarget(toeic, { exam: "toeic" }, "900")).toEqual({ exam: "toeic", target: "900" });
  });

  it("lets a level in the URL or the picker win over the saved goal", () => {
    expect(savedTarget({ exam: "toeic", target: "500" }, { exam: "toeic", level: "500" }, "850")).toEqual({ exam: "toeic", target: "500" });
  });

  it("keeps the starting target when nothing is saved or the asked level is nonsense", () => {
    expect(savedTarget(toeic, {}, null)).toEqual(toeic);
    expect(savedTarget(toeic, { level: "n9" }, "600")).toEqual({ exam: "toeic", target: "600" });
  });
});

describe("targetChoices", () => {
  it("offers the registered targets and slots in a saved goal of the learner", () => {
    expect(targetChoices({ exam: "jlpt", target: "n3" })).toEqual(["n5", "n4", "n3", "n2", "n1"]);
    expect(targetChoices({ exam: "toeic", target: "850" })).toEqual(["500", "600", "700", "800", "850", "900"]);
    expect(targetChoices({ exam: "itpassport", target: "" })).toEqual([]);
  });
});

describe("firstSetHref", () => {
  it("asks for questions that fit every TOEIC target on offer", () => {
    for (const target of EXAMS.toeic.targets) {
      const wanted = new URL(firstSetHref({ exam: "toeic", target }), "https://gokaku.me").searchParams.get("target");
      expect(parseToeicTarget(wanted)).toBe(target);
    }
  });

  it("opens the first ten questions of the current exam and level", () => {
    expect(firstSetHref({ exam: "jlpt", target: "n3" })).toBe("/jlpt/n3/practice/gra?set=10");
    expect(firstSetHref({ exam: "toeic", target: "800" })).toBe("/toeic/practice/part-5?set=10&target=800");
  });

  it("falls back to the exam page while an exam has no first set", () => {
    expect(firstSetHref({ exam: "itpassport", target: "" })).toBe("/itpassport");
  });
});
