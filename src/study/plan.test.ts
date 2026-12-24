import { describe, expect, it } from "vitest";
import {
  addDaysIso,
  advanceToJstDay,
  computeDailyStudyPlan,
  DEFAULT_PLAN_SETTINGS,
  parseIsoDateUtc,
  parsePlanSettings,
  resolvePlanDate,
} from "./plan";

describe("daily study plan calculator", () => {
  it("validates ISO calendar dates accurately", () => {
    expect(parseIsoDateUtc("2026-12-14")).not.toBeNull();
    expect(parseIsoDateUtc("2026-02-30")).toBeNull();
    expect(addDaysIso("2026-12-14", 30)).toBe("2027-01-13");
  });

  it("allocates reviews, new vocab, new grammar, and practice questions", () => {
    const plan = computeDailyStudyPlan({
      targetDate: "2027-02-12",
      dailyMinutes: 30,
      todayIso: "2026-12-14",
      vocabTotal: 50,
      vocabMastered: 10,
      vocabDue: 6,
      grammarTotal: 30,
      grammarMastered: 5,
      grammarDue: 4,
    });

    expect(plan.pacingDays).toBe(60);
    expect(plan.reviewTarget).toBe(10);
    expect(plan.newVocabTarget).toBeGreaterThanOrEqual(5);
    expect(plan.newGrammarTarget).toBeGreaterThanOrEqual(2);
    expect(plan.practiceQuestionsTarget).toBeGreaterThanOrEqual(10);
    expect(plan.estimatedDaysToFinishDecks).toBeGreaterThan(0);
  });

  it("returns zero new deck targets when all entries are mastered", () => {
    const plan = computeDailyStudyPlan({
      targetDate: "2027-01-14",
      dailyMinutes: 20,
      todayIso: "2026-12-14",
      vocabTotal: 50,
      vocabMastered: 50,
      vocabDue: 0,
      grammarTotal: 30,
      grammarMastered: 30,
      grammarDue: 0,
    });

    expect(plan.reviewTarget).toBe(0);
    expect(plan.newVocabTarget).toBe(0);
    expect(plan.newGrammarTarget).toBe(0);
    expect(plan.estimatedDaysToFinishDecks).toBe(0);
    expect(plan.practiceQuestionsTarget).toBeGreaterThanOrEqual(5);
  });

  it("keeps the 90-day pace when no exam date is set", () => {
    const progress = {
      dailyMinutes: 10 as const,
      todayIso: "2026-12-25",
      vocabTotal: 1800,
      vocabMastered: 0,
      vocabDue: 0,
      grammarTotal: 540,
      grammarMastered: 0,
      grammarDue: 0,
    };
    const undated = computeDailyStudyPlan({ ...progress, targetDate: null });
    expect(undated.pacingDays).toBe(90);
    expect(undated.newVocabTarget).toBe(20);
    expect(undated.newGrammarTarget).toBe(6);
    expect(undated).toEqual(computeDailyStudyPlan({ ...progress, targetDate: "2027-03-25" }));
  });
});

describe("saved plan settings", () => {
  it("starts without an exam date", () => {
    expect(DEFAULT_PLAN_SETTINGS).toEqual({ targetDate: null, targetDateConfirmed: false, dailyMinutes: 20 });
  });

  it("reads records written before dates were marked as chosen", () => {
    expect(parsePlanSettings({ targetDate: "2027-03-25", dailyMinutes: 30 })).toEqual({
      targetDate: "2027-03-25",
      targetDateConfirmed: false,
      dailyMinutes: 30,
    });
  });

  it("keeps a chosen date and drops malformed fields", () => {
    expect(parsePlanSettings({ targetDate: "2027-07-10", targetDateConfirmed: true, dailyMinutes: 45 })).toEqual({
      targetDate: "2027-07-10",
      targetDateConfirmed: true,
      dailyMinutes: 45,
    });
    expect(parsePlanSettings({ targetDate: "2027-02-30", targetDateConfirmed: true, dailyMinutes: 7 })).toEqual(
      DEFAULT_PLAN_SETTINGS,
    );
    expect(parsePlanSettings("2027-07-10")).toBeNull();
  });
});

describe("plan exam date", () => {
  const todayIso = "2026-12-25";
  const settings = (targetDate: string | null, targetDateConfirmed = false) => ({
    targetDate,
    targetDateConfirmed,
    dailyMinutes: 20 as const,
  });

  it("has no exam date until the learner sets one", () => {
    expect(resolvePlanDate({ sharedDate: null, settings: DEFAULT_PLAN_SETTINGS, todayIso })).toEqual({ kind: "none" });
  });

  it("counts down to a chosen date", () => {
    expect(resolvePlanDate({ sharedDate: null, settings: settings("2027-03-25", true), todayIso })).toEqual({
      kind: "set",
      date: "2027-03-25",
      daysLeft: 90,
    });
    expect(resolvePlanDate({ sharedDate: null, settings: settings(todayIso, true), todayIso })).toMatchObject({ daysLeft: 0 });
  });

  it("prefers the date saved in the shared study plan", () => {
    expect(resolvePlanDate({ sharedDate: "2027-07-10", settings: settings("2027-03-25"), todayIso })).toMatchObject({
      kind: "set",
      date: "2027-07-10",
    });
  });

  it("asks about an unmarked date the old 90-day default could have written", () => {
    for (const date of ["2027-03-14", "2027-03-24", "2027-03-25"]) {
      expect(resolvePlanDate({ sharedDate: null, settings: settings(date), todayIso })).toEqual({ kind: "unconfirmed", date });
    }
  });

  it("keeps an unmarked date the old default could never have written", () => {
    for (const date of ["2027-03-13", "2027-03-26", "2027-07-10"]) {
      expect(resolvePlanDate({ sharedDate: null, settings: settings(date), todayIso })).toMatchObject({ kind: "set", date });
    }
  });

  it("reports a passed date instead of counting down to it", () => {
    expect(resolvePlanDate({ sharedDate: "2026-12-06", settings: DEFAULT_PLAN_SETTINGS, todayIso })).toEqual({
      kind: "ended",
      date: "2026-12-06",
    });
    expect(resolvePlanDate({ sharedDate: null, settings: settings("2027-03-20"), todayIso: "2027-03-21" })).toEqual({ kind: "none" });
  });
});

describe("advanceToJstDay", () => {
  const opened = Date.parse("2026-12-25T14:58:00Z");

  it("holds the opening time within one JST day and moves on after midnight", () => {
    expect(advanceToJstDay(opened, Date.parse("2026-12-25T14:59:59Z"))).toBe(opened);
    const afterMidnight = Date.parse("2026-12-25T15:00:00Z");
    expect(advanceToJstDay(opened, afterMidnight)).toBe(afterMidnight);
  });
});
