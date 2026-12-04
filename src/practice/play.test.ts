import { describe, expect, it } from "vitest";
import {
  REVIVAL_XP,
  XP_PER_CORRECT,
  emptyProgress,
  parseProgress,
  recordAnswer,
  xpFor,
  type AnsweredQuestion,
  type Progress,
} from "./progress";
import { darumaStage, dailyFortune, pickDaily, setGoal, solvedCount, stampOmikuji } from "./play";

const NOW = Date.parse("2026-12-04T03:00:00Z");

function answer(questionId: string, correct: boolean): AnsweredQuestion {
  return {
    questionId,
    level: "n5",
    section: "GRA",
    correct,
    snapshot: { stem: "", choices: ["a", "b", "c"], answer: 1, explanation: "", passage: null },
  };
}

describe("xpFor", () => {
  it("gives nothing for a wrong answer", () => {
    expect(xpFor(emptyProgress, answer("N5-GRA-0001", false))).toBe(0);
  });

  it("gives the base amount for a fresh correct answer", () => {
    expect(xpFor(emptyProgress, answer("N5-GRA-0001", true))).toBe(XP_PER_CORRECT);
  });

  it("doubles it when a question in the review list is answered correctly", () => {
    const missed = recordAnswer(emptyProgress, answer("N5-GRA-0001", false), NOW);
    expect(xpFor(missed, answer("N5-GRA-0001", true))).toBe(REVIVAL_XP);
    expect(REVIVAL_XP).toBe(XP_PER_CORRECT * 2);
  });
});

describe("recordAnswer with play data", () => {
  it("adds the earned XP and remembers solved questions per level", () => {
    let progress = recordAnswer(emptyProgress, answer("N5-GRA-0001", false), NOW);
    expect(progress.xp).toBe(0);
    progress = recordAnswer(progress, answer("N5-GRA-0001", true), NOW + 1000);
    progress = recordAnswer(progress, answer("N5-GRA-0002", true), NOW + 2000);
    expect(progress.xp).toBe(REVIVAL_XP + XP_PER_CORRECT);
    expect(solvedCount(progress, "n5")).toBe(2);
    expect(solvedCount(progress, "n4")).toBe(0);
  });

  it("counts a question once however often it is solved", () => {
    let progress = recordAnswer(emptyProgress, answer("N5-GRA-0001", true), NOW);
    progress = recordAnswer(progress, answer("N5-GRA-0001", true), NOW + 1000);
    expect(solvedCount(progress, "n5")).toBe(1);
  });
});

describe("goal and stamps", () => {
  it("keeps the goal and today's omikuji stamp", () => {
    const progress = stampOmikuji(setGoal(emptyProgress, "n4"), NOW);
    expect(progress.goal).toBe("n4");
    expect(progress.stamps["2026-12-04"]).toBe(true);
  });

  it("survives a round trip through storage and ignores malformed play fields", () => {
    const progress: Progress = stampOmikuji(setGoal(recordAnswer(emptyProgress, answer("N5-GRA-0001", true), NOW), "n5"), NOW);
    expect(parseProgress(JSON.parse(JSON.stringify(progress)))).toEqual(progress);
    const broken = parseProgress({ version: 1, reviews: {}, days: {}, xp: "lots", goal: "n9", solved: 3, stamps: null });
    expect(broken.xp).toBe(0);
    expect(broken.goal).toBeNull();
    expect(broken.solved).toEqual({});
    expect(broken.stamps).toEqual({});
  });

  it("reads progress saved before play data existed", () => {
    const old = parseProgress({ version: 1, reviews: {}, days: { "2026-12-01": 3 } });
    expect(old.xp).toBe(0);
    expect(old.goal).toBeNull();
  });
});

describe("darumaStage", () => {
  it("has no eyes without a goal", () => {
    expect(darumaStage(null, 0, 10)).toEqual({ leftEye: false, rightEye: false, glow: 0 });
  });

  it("paints the left eye for a goal and lights the trim in thirds", () => {
    expect(darumaStage("n5", 0, 9)).toEqual({ leftEye: true, rightEye: false, glow: 0 });
    expect(darumaStage("n5", 3, 9)).toEqual({ leftEye: true, rightEye: false, glow: 1 });
    expect(darumaStage("n5", 6, 9)).toEqual({ leftEye: true, rightEye: false, glow: 2 });
  });

  it("paints the right eye once every question is solved", () => {
    expect(darumaStage("n5", 9, 9)).toEqual({ leftEye: true, rightEye: true, glow: 3 });
  });

  it("never paints the right eye for a level without questions", () => {
    expect(darumaStage("n1", 0, 0)).toEqual({ leftEye: true, rightEye: false, glow: 0 });
  });
});

describe("daily omikuji", () => {
  const ids = Array.from({ length: 12 }, (_, index) => `N5-GRA-${String(index + 1).padStart(4, "0")}`);

  it("picks the same questions all day and different ones the next day", () => {
    const today = pickDaily(ids, "2026-12-04", 5);
    expect(today).toHaveLength(5);
    expect(new Set(today).size).toBe(5);
    expect(pickDaily(ids, "2026-12-04", 5)).toEqual(today);
    expect(pickDaily(ids, "2026-12-05", 5)).not.toEqual(today);
  });

  it("returns what exists when there are fewer questions than asked", () => {
    expect(pickDaily(ids.slice(0, 3), "2026-12-04", 5)).toHaveLength(3);
  });

  it("draws one fortune per day", () => {
    expect(dailyFortune("2026-12-04")).toBe(dailyFortune("2026-12-04"));
    expect(["daikichi", "chukichi", "shokichi", "kichi"]).toContain(dailyFortune("2026-12-04"));
  });
});
