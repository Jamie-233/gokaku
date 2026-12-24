import { isLocalImageId } from "../content/localImages.ts";
import type { AnsweredQuestion } from "./progress.ts";
import type { AnswerResult } from "./session.ts";

type GradedQuestion = {
  id: string;
  level: string;
  section: string;
  questionType?: string | null;
  stem: string;
  choices: string[];
  passage: string | null;
  audioId: string | null;
  imageId?: string | null;
  known?: { transcript?: string | null } | null;
};

export function answeredQuestion(question: GradedQuestion, result: AnswerResult): AnsweredQuestion {
  const imageId = isLocalImageId(question.imageId) ? question.imageId : null;
  return {
    questionId: question.id,
    level: question.level,
    section: question.section,
    questionType: question.questionType ?? null,
    correct: result.correct,
    choice: result.choice,
    snapshot: {
      stem: question.stem,
      choices: result.choices ?? question.choices,
      answer: result.answer,
      explanation: result.explanation,
      explanationLanguage: result.explanationLanguage,
      passage: result.scene ?? question.passage,
      ...(imageId || question.audioId
        ? { audioId: question.audioId, transcript: result.transcript ?? question.known?.transcript ?? null }
        : {}),
      ...(imageId ? { imageId } : {}),
    },
  };
}
