import type { LanguageCode } from "../i18n/languages.ts";
import type { AnswerTerms } from "../study/answerTerms.ts";

export type AnswerResult = {
  questionId: string;
  choice: number;
  correct: boolean;
  answer: number;
  explanation: string;
  explanationLanguage: LanguageCode;
  transcript: string | null;
  choices?: string[];
  scene?: string | null;
  optionNotes?: Record<string, string> | null;
  evidence?: string[];
  terms?: AnswerTerms | null;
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
  | { type: "next"; total: number; questionIds?: readonly string[] }
  | { type: "skip"; questionIds: readonly string[] }
  | { type: "navigate"; targetIndex: number; questionIds: readonly string[] }
  | { type: "restart" };

export const initialSession: SessionState = { status: "answering", index: 0, streak: 0, bestStreak: 0, results: [] };

function stateAtIndex(
  targetIndex: number,
  questionIds: readonly string[] | undefined,
  streak: number,
  bestStreak: number,
  results: AnswerResult[],
): SessionState {
  const questionId = questionIds?.[targetIndex];
  const saved = questionId ? results.find((item) => item.questionId === questionId) : undefined;
  if (saved) {
    return { status: "revealed", index: targetIndex, result: saved, streak, bestStreak, results };
  }
  return { status: "answering", index: targetIndex, streak, bestStreak, results };
}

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
      const deduped = state.results.filter((item) => item.questionId !== action.result.questionId);
      return {
        status: "revealed",
        index: state.index,
        result: action.result,
        streak,
        bestStreak: Math.max(state.bestStreak, streak),
        results: [...deduped, action.result],
      };
    }
    case "next": {
      if (state.status !== "revealed") return state;
      const index = state.index + 1;
      if (index >= action.total) {
        return { status: "finished", streak: state.streak, bestStreak: state.bestStreak, results: state.results };
      }
      return stateAtIndex(index, action.questionIds, state.streak, state.bestStreak, state.results);
    }
    case "skip": {
      if (state.status !== "answering") return state;
      const index = state.index + 1;
      if (index >= action.questionIds.length) {
        return { status: "finished", streak: state.streak, bestStreak: state.bestStreak, results: state.results };
      }
      return stateAtIndex(index, action.questionIds, state.streak, state.bestStreak, state.results);
    }
    case "navigate": {
      if (state.status === "checking" || state.status === "finished") return state;
      if (action.targetIndex < 0 || action.targetIndex >= action.questionIds.length) return state;
      if (action.targetIndex === state.index) return state;
      return stateAtIndex(action.targetIndex, action.questionIds, state.streak, state.bestStreak, state.results);
    }
    case "restart":
      return initialSession;
  }
}

export function scoreOf(results: readonly AnswerResult[]): { correct: number; total: number; ratio: number } {
  const correct = results.filter((result) => result.correct).length;
  return { correct, total: results.length, ratio: results.length === 0 ? 0 : correct / results.length };
}
