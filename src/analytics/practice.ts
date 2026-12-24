import type { AttemptSource } from "@/domain/attemptSource";
import { examOfQuestion } from "@/domain/exams";
import type { LanguageCode } from "@/i18n/languages";
import { scoreOf, type SessionState } from "@/practice/session";
import { track } from "./client";
import { takeScoringPracticeContext, type ScoringPracticeContext } from "./scoring";

type PracticeObservation = {
  state: SessionState;
  locale: LanguageCode;
  source: AttemptSource;
  generation: number;
  available: number;
  locked: number;
  learnerDay: number;
};

export function createPracticeTracker(emit = track, takeScoringContext = takeScoringPracticeContext) {
  let answered = false;
  let completed = false;
  let lastFinished = -1;
  let scoringContext: ScoringPracticeContext | null = null;

  return ({ state, locale, source, generation, available, locked, learnerDay }: PracticeObservation) => {
    const first = state.results[0];
    if (!first) return;
    const context = { exam: examOfQuestion(first.questionId), locale, practice_source: source };
    if (source === "practice" && !answered) {
      answered = true;
      if (generation === 0) scoringContext = takeScoringContext();
      emit("practice_first_answer", { ...context, ...scoringContext, learner_day: learnerDay });
    }
    if (state.status !== "finished" || generation === lastFinished) return;
    lastFinished = generation;
    const { total, correct } = scoreOf(state.results);
    const firstFullSet = source === "practice" && !completed && total === available;
    if (firstFullSet) completed = true;
    const entryContext = generation === 0 ? scoringContext : null;
    emit("practice_completed", { ...context, ...entryContext, answered: total, correct, locked, available, first_full_set: firstFullSet });
  };
}
