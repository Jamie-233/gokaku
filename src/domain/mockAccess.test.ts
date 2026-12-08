import { describe, expect, it } from "vitest";
import { canStartMode, freeMockId, isFreeMock, mockAccess } from "./mockAccess";
import { breakdownView } from "./questionTypeBreakdown";

describe("isFreeMock", () => {
  it("makes set 01 of every level free and every other set paid", () => {
    expect(["n5-01", "n4-01", "n3-01", "n2-01", "n1-01"].every(isFreeMock)).toBe(true);
    expect(["n3-02", "n3-03", "n1-10"].some(isFreeMock)).toBe(false);
  });

  it("points a paid set at the free set of its level", () => {
    expect(freeMockId("n2-03")).toBe("n2-01");
  });
});

describe("mockAccess", () => {
  it("gives a pass holder every mode and the breakdown on any set", () => {
    for (const mockId of ["n3-01", "n3-02"]) {
      const access = mockAccess(mockId, { kind: "passHolder" });
      expect(access).toEqual({ study: true, exam: { kind: "unlimited" }, breakdown: true });
      expect(canStartMode(access, "study")).toBe(true);
      expect(canStartMode(access, "exam")).toBe(true);
    }
  });

  it("gives a free user set 01 in study mode and one exam-mode session per level", () => {
    const fresh = mockAccess("n3-01", { kind: "free", freeExamRunUsed: false });
    expect(fresh.exam).toEqual({ kind: "free", remaining: 1, total: 1 });
    expect(canStartMode(fresh, "study")).toBe(true);
    expect(canStartMode(fresh, "exam")).toBe(true);
    expect(fresh.breakdown).toBe(false);

    const used = mockAccess("n3-01", { kind: "free", freeExamRunUsed: true });
    expect(used.exam).toEqual({ kind: "usedUp", total: 1 });
    expect(canStartMode(used, "study")).toBe(true);
    expect(canStartMode(used, "exam")).toBe(false);
    expect(used.breakdown).toBe(false);
  });

  it("locks sets 02 and later for a free user whatever attempts remain", () => {
    const access = mockAccess("n3-02", { kind: "free", freeExamRunUsed: false });
    expect(access).toEqual({ study: false, exam: { kind: "locked" }, breakdown: false });
    expect(canStartMode(access, "study")).toBe(false);
    expect(canStartMode(access, "exam")).toBe(false);
  });

  it("lets a guest study set 01 and asks them to sign in for exam mode", () => {
    const access = mockAccess("n5-01", { kind: "guest" });
    expect(access.exam).toEqual({ kind: "signIn", total: 1 });
    expect(canStartMode(access, "study")).toBe(true);
    expect(canStartMode(access, "exam")).toBe(false);
    expect(mockAccess("n5-02", { kind: "guest" }).study).toBe(false);
  });
});

describe("breakdownView", () => {
  const items = [
    { questionType: "kanji_reading" as const, correct: false },
    { questionType: "kanji_reading" as const, correct: true },
    { questionType: "grammar_form" as const, correct: true },
    { questionType: null, correct: false },
  ];

  it("shows the per-type scores when visible", () => {
    expect(breakdownView(true, items)).toEqual({
      kind: "full",
      rows: [
        { type: "kanji_reading", name: "漢字読み", section: "VOC", correct: 1, total: 2 },
        { type: "grammar_form", name: "文法形式の判断", section: "GRA", correct: 1, total: 1 },
      ],
    });
  });

  it("only reports how many types were measured when hidden", () => {
    expect(breakdownView(false, items)).toEqual({ kind: "teaser", typeCount: 2 });
  });
});
