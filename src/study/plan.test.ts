import { describe, expect, it } from "vitest";
import { addDaysIso, computeDailyStudyPlan, parseIsoDateUtc } from "./plan";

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

    expect(plan.daysRemaining).toBe(60);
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
});
