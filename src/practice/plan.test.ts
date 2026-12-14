import { describe, expect, it } from "vitest";
import { dailyTarget, daysUntil, isValidPlanDate, mergePlan, parsePlan, planStatus, solvedForPlan, type StudyPlan } from "./plan";
import { emptyProgress, parseProgress } from "./progress";

const now = Date.parse("2026-12-14T03:00:00Z");
const plan = (examDate: string): StudyPlan => ({ exam: "jlpt", level: "n3", examDate, createdAt: now });

describe("dailyTarget", () => {
  it("spreads remaining questions over the days before the review buffer", () => {
    expect(dailyTarget(300, 30)).toBe(14);
  });

  it("stays within the minimum and maximum", () => {
    expect(dailyTarget(10, 60)).toBe(5);
    expect(dailyTarget(5000, 30)).toBe(40);
  });

  it("uses one study day inside the review buffer and on exam day", () => {
    expect(dailyTarget(20, 7)).toBe(20);
    expect(dailyTarget(20, 0)).toBe(20);
  });

  it("keeps the minimum when everything is solved", () => {
    expect(dailyTarget(0, 30)).toBe(5);
  });
});

describe("planStatus", () => {
  it("counts days in JST", () => {
    expect(daysUntil("2027-01-13", now)).toBe(30);
    expect(daysUntil("2026-12-14", Date.parse("2026-12-13T16:00:00Z"))).toBe(0);
  });

  it("derives the target from total and solved questions", () => {
    expect(planStatus(plan("2027-01-13"), 400, 100, now)).toEqual({ kind: "active", daysLeft: 30, target: 14, remaining: 300 });
  });

  it("is active on exam day and ended after it", () => {
    expect(planStatus(plan("2026-12-14"), 100, 0, now)).toMatchObject({ kind: "active", daysLeft: 0 });
    expect(planStatus(plan("2026-12-13"), 100, 0, now)).toEqual({ kind: "ended" });
  });

  it("never counts more solved than total", () => {
    expect(planStatus(plan("2027-01-13"), 50, 80, now)).toMatchObject({ remaining: 0, target: 5 });
  });
});

describe("solvedForPlan", () => {
  it("counts only the plan level", () => {
    expect(solvedForPlan({ "N3-VOC-0001": true, "N3-GRA-0002": true, "N2-VOC-0001": true }, plan("2027-01-13"))).toBe(2);
  });
});

describe("isValidPlanDate", () => {
  it("accepts today through two years ahead", () => {
    expect(isValidPlanDate("2026-12-14", now)).toBe(true);
    expect(isValidPlanDate("2028-12-14", now)).toBe(true);
    expect(isValidPlanDate("2028-12-15", now)).toBe(false);
    expect(isValidPlanDate("2026-12-13", now)).toBe(false);
    expect(isValidPlanDate("", now)).toBe(false);
  });
});

describe("parsePlan", () => {
  it("rejects unknown exams, levels and dates", () => {
    expect(parsePlan(plan("2027-01-13"))).toEqual(plan("2027-01-13"));
    expect(parsePlan({ ...plan("2027-01-13"), level: "n9" })).toBeNull();
    expect(parsePlan({ ...plan("2027-01-13"), exam: "sat" })).toBeNull();
    expect(parsePlan({ ...plan("2027-01-13"), examDate: "soon" })).toBeNull();
    expect(parsePlan(null)).toBeNull();
  });

  it("keeps old progress without a plan readable", () => {
    expect(parseProgress({ version: 1, reviews: {}, days: {} }).plan).toBeNull();
    expect(parseProgress({ ...emptyProgress, plan: plan("2027-01-13") }).plan).toEqual(plan("2027-01-13"));
  });
});

describe("mergePlan", () => {
  const local = plan("2027-07-05");

  it("pushes unsynced local changes, including a deletion", () => {
    expect(mergePlan(local, true, { plan: null })).toBe("push");
    expect(mergePlan(null, true, { plan: local })).toBe("push");
  });

  it("follows the cloud once it holds a plan or a deletion", () => {
    expect(mergePlan(local, false, { plan: null })).toBe("pull");
    expect(mergePlan(null, false, { plan: local })).toBe("pull");
  });

  it("uploads a local plan only when the account never had one", () => {
    expect(mergePlan(local, false, null)).toBe("push");
    expect(mergePlan(null, false, null)).toBe("keep");
  });
});
