import type { LanguageCode } from "../i18n/languages.ts";

export type AnswerResult = {
  questionId: string;
  choice: number;
  correct: boolean;
  answer: number;
  explanation: string;
  explanationLanguage: LanguageCode;
};

export type SessionState =
  | { status: "answering"; index: number; streak: number; bestStreak: number; results: AnswerResult[] }
  | { status: "checking"; index: number; choice: number; streak: number; bestStreak: number; results: AnswerResult[] }
  | { status: "revealed"; index: number; result: AnswerResult; streak: number; bestStreak: number; results: AnswerResult[] }
  | { status: "finished"; streak: number; bestStreak: number; results: AnswerResult[] };

export type SessionAction =
  | { type: "choose"; choice: number }
  | { type: "resolved"; result: AnswerResult }
  | { type: "failed" }
  | { type: "next"; total: number }
  | { type: "restart" };

export const initialSession: SessionState = { status: "answering", index: 0, streak: 0, bestStreak: 0, results: [] };

export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case "choose":
      if (state.status !== "answering") return state;
      return { ...state, status: "checking", choice: action.choice };
    case "failed":
      if (state.status !== "checking") return state;
      return { status: "answering", index: state.index, streak: state.streak, bestStreak: state.bestStreak, results: state.results };
    case "resolved": {
      if (state.status !== "checking") return state;
      const streak = action.result.correct ? state.streak + 1 : 0;
      return {
        status: "revealed",
        index: state.index,
        result: action.result,
        streak,
        bestStreak: Math.max(state.bestStreak, streak),
        results: [...state.results, action.result],
      };
    }
    case "next": {
      if (state.status !== "revealed") return state;
      const index = state.index + 1;
      if (index >= action.total) {
        return { status: "finished", streak: state.streak, bestStreak: state.bestStreak, results: state.results };
      }
      return { status: "answering", index, streak: state.streak, bestStreak: state.bestStreak, results: state.results };
    }
    case "restart":
      return initialSession;
  }
}

export function scoreOf(results: readonly AnswerResult[]): { correct: number; total: number; ratio: number } {
  const correct = results.filter((result) => result.correct).length;
  return { correct, total: results.length, ratio: results.length === 0 ? 0 : correct / results.length };
}
