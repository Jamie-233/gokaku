import type { LanguageCode } from "@/i18n/languages";

export type SessionQuestion = {
  id: string;
  level: string;
  section: string;
  questionType?: string;
  stem: string;
  choices: string[];
  passage: string | null;
  readingAudioId?: string | null;
  audioId: string | null;
  imageId?: string | null;
  known: { answer: number; explanation: string; explanationLanguage: LanguageCode; transcript?: string | null } | null;
};
