import { describe, expect, it, vi } from "vitest";
import { initialSession, sessionReducer, type AnswerResult } from "@/practice/session";
import { createPracticeTracker } from "./practice";

const answer: AnswerResult = {
  questionId: "TOEIC-REA-0001",
  choice: 3,
  correct: false,
  answer: 2,
  explanation: "private feedback",
  explanationLanguage: "ja",
  transcript: null,
};
const checking = sessionReducer(initialSession, { type: "choose", choice: 3 });
const revealed = sessionReducer(checking, { type: "resolved", result: answer });
const context = { locale: "ja", source: "practice", generation: 0, available: 2, locked: 1, learnerDay: 0 } as const;

describe("practice entry analytics", () => {
  it("waits for feedback, counts wrong first answers, and excludes failures and retries", () => {
    const emit = vi.fn();
    const observe = createPracticeTracker(emit);
    for (const state of [initialSession, checking, sessionReducer(checking, { type: "failed" })]) {
      observe({ ...context, state });
    }
    expect(emit).not.toHaveBeenCalled();
    observe({ ...context, state: revealed });
    observe({ ...context, state: revealed });
    observe({ ...context, state: initialSession, generation: 1 });
    observe({ ...context, state: revealed, generation: 1 });
    expect(emit.mock.calls).toEqual([["practice_first_answer", { exam: "toeic", locale: "ja", practice_source: "practice", learner_day: 0 }]]);
  });

  it("distinguishes skipped items, first full completion and repeats", () => {
    const emit = vi.fn();
    const observe = createPracticeTracker(emit);
    const partial = sessionReducer(revealed, { type: "next", total: 1 });
    const full = { ...partial, results: [answer, { ...answer, correct: true, questionId: "TOEIC-REA-0002" }] };
    observe({ ...context, state: revealed });
    observe({ ...context, state: partial });
    observe({ ...context, state: partial });
    observe({ ...context, state: full, generation: 1 });
    observe({ ...context, state: full, generation: 2 });
    expect(emit.mock.calls.slice(1).map(([event, props]) => [event, props.first_full_set])).toEqual([
      ["practice_completed", false], ["practice_completed", true], ["practice_completed", false],
    ]);
    expect(emit.mock.calls[2][1]).toMatchObject({ exam: "toeic", answered: 2, correct: 1, locked: 1, available: 2 });
  });

  it.each(["mistakes", "omikuji", "trial"] as const)("keeps %s separate from regular practice", (source) => {
    const emit = vi.fn();
    const observe = createPracticeTracker(emit);
    observe({ ...context, source, state: revealed });
    observe({ ...context, source, available: 1, state: sessionReducer(revealed, { type: "next", total: 1 }) });
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith("practice_completed", expect.objectContaining({ practice_source: source, first_full_set: false }));
  });
});
