import { parseAudioId } from "@/audio/keys";
import { isLocalImageId } from "@/content/localImages";
import type { LanguageCode } from "@/i18n/languages";
import type { ReviewItem } from "@/practice/progress";
import type { SessionQuestion } from "./types";

export function localReviewQuestion(item: ReviewItem, fallbackLocale: LanguageCode): SessionQuestion {
  const imageId = isLocalImageId(item.snapshot.imageId) ? item.snapshot.imageId : null;
  const audioId =
    imageId && typeof item.snapshot.audioId === "string" && parseAudioId(item.snapshot.audioId) !== null
      ? item.snapshot.audioId
      : null;
  return {
    id: item.questionId,
    level: item.level,
    section: item.section,
    questionType: item.questionType ?? undefined,
    stem: item.snapshot.stem,
    choices: item.snapshot.choices,
    passage: item.snapshot.passage,
    audioId,
    imageId,
    known: {
      answer: item.snapshot.answer,
      explanation: item.snapshot.explanation,
      explanationLanguage: item.snapshot.explanationLanguage ?? fallbackLocale,
      transcript: item.snapshot.transcript ?? null,
    },
  };
}
