import { describe, expect, it } from "vitest";
import { initialSession, scoreOf, sessionReducer, type AnswerResult, type SessionAction, type SessionState } from "./session";

const right = (questionId: string): AnswerResult => ({ questionId, choice: 1, correct: true, answer: 1, explanation: "", explanationLanguage: "en" });
const wrong = (questionId: string): AnswerResult => ({ questionId, choice: 2, correct: false, answer: 1, explanation: "", explanationLanguage: "en" });

function run(actions: SessionAction[], state: SessionState = initialSession): SessionState {
  return actions.reduce(sessionReducer, state);
}

describe("sessionReducer", () => {
  it("walks through a session and finishes after the last question", () => {
    const state = run([
      { type: "choose", choice: 1 },
      { type: "resolved", result: right("a") },
      { type: "next", total: 2 },
      { type: "choose", choice: 2 },
      { type: "resolved", result: wrong("b") },
      { type: "next", total: 2 },
    ]);
    expect(state.status).toBe("finished");
    expect(scoreOf(state.results)).toEqual({ correct: 1, total: 2, ratio: 0.5 });
  });

  it("counts streaks and keeps the best one after a miss", () => {
    const state = run([
      { type: "choose", choice: 1 },
      { type: "resolved", result: right("a") },
      { type: "next", total: 4 },
      { type: "choose", choice: 1 },
      { type: "resolved", result: right("b") },
      { type: "next", total: 4 },
      { type: "choose", choice: 2 },
      { type: "resolved", result: wrong("c") },
    ]);
    expect(state).toMatchObject({ status: "revealed", streak: 0, bestStreak: 2 });
  });

  it("ignores a second choice while the first is being checked", () => {
    const checking = run([{ type: "choose", choice: 1 }]);
    expect(sessionReducer(checking, { type: "choose", choice: 3 })).toBe(checking);
  });

  it("ignores next before the answer is revealed", () => {
    expect(sessionReducer(initialSession, { type: "next", total: 3 })).toBe(initialSession);
  });

  it("lets the learner choose again when checking fails", () => {
    const state = run([{ type: "choose", choice: 1 }, { type: "failed" }]);
    expect(state).toEqual(initialSession);
  });

  it("restarts from scratch", () => {
    const state = run([{ type: "choose", choice: 1 }, { type: "resolved", result: right("a") }, { type: "restart" }]);
    expect(state).toEqual(initialSession);
  });
});
