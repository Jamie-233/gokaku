import { describe, expect, it } from "vitest";
import { initialSession, scoreOf, sessionReducer, type AnswerResult, type SessionAction, type SessionState } from "./session";

const right = (questionId: string): AnswerResult => ({ questionId, choice: 1, correct: true, answer: 1, explanation: "", explanationLanguage: "en", transcript: null });
const wrong = (questionId: string): AnswerResult => ({ questionId, choice: 2, correct: false, answer: 1, explanation: "", explanationLanguage: "en", transcript: null });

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

  it("navigates left and right across questions and restores saved answers", () => {
    const ids = ["a", "b", "c"];
    const afterFirst = run([
      { type: "choose", choice: 1 },
      { type: "resolved", result: right("a") },
      { type: "next", total: 3, questionIds: ids },
    ]);
    expect(afterFirst).toMatchObject({ status: "answering", index: 1 });

    const skippedToThird = sessionReducer(afterFirst, { type: "navigate", targetIndex: 2, questionIds: ids });
    expect(skippedToThird).toMatchObject({ status: "answering", index: 2 });

    const backToFirst = sessionReducer(skippedToThird, { type: "navigate", targetIndex: 0, questionIds: ids });
    expect(backToFirst).toMatchObject({ status: "revealed", index: 0, result: right("a") });

    const outOfBounds = sessionReducer(backToFirst, { type: "navigate", targetIndex: -1, questionIds: ids });
    expect(outOfBounds).toBe(backToFirst);
  });

  it("skips an unanswered question without recording a result", () => {
    const ids = ["a", "b"];
    const second = sessionReducer(initialSession, { type: "skip", questionIds: ids });
    expect(second).toEqual({ ...initialSession, index: 1 });
    expect(sessionReducer(second, { type: "skip", questionIds: ids })).toMatchObject({ status: "finished", results: [] });
  });

  it("does not skip a question that is being checked or already answered", () => {
    const checking = run([{ type: "choose", choice: 1 }]);
    expect(sessionReducer(checking, { type: "skip", questionIds: ["a", "b"] })).toBe(checking);
    const revealed = sessionReducer(checking, { type: "resolved", result: right("a") });
    expect(sessionReducer(revealed, { type: "skip", questionIds: ["a", "b"] })).toBe(revealed);
  });
});
