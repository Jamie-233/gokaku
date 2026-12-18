import type { AttemptSource } from "@/domain/attemptSource";
import { examOfQuestion } from "@/domain/exams";
import type { LanguageCode } from "@/i18n/languages";
import { scoreOf, type SessionState } from "@/practice/session";
import { track } from "./client";

type PracticeObservation = {
  state: SessionState;
  locale: LanguageCode;
  source: AttemptSource;
  generation: number;
  available: number;
  locked: number;
};

export function createPracticeTracker(emit = track) {
  let answered = false;
  let completed = false;
  let lastFinished = -1;

  return ({ state, locale, source, generation, available, locked }: PracticeObservation) => {
    const first = state.results[0];
    if (!first) return;
    const context = { exam: examOfQuestion(first.questionId), locale, practice_source: source };
    if (source === "practice" && !answered) {
      answered = true;
      emit("practice_first_answer", context);
    }
    if (state.status !== "finished" || generation === lastFinished) return;
    lastFinished = generation;
    const { total, correct } = scoreOf(state.results);
    const firstFullSet = source === "practice" && !completed && total === available;
    if (firstFullSet) completed = true;
    emit("practice_completed", { ...context, answered: total, correct, locked, available, first_full_set: firstFullSet });
  };
}
