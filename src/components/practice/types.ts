import type { Level, Section } from "@/domain/jlpt";
import type { LanguageCode } from "@/i18n/languages";

export type SessionQuestion = {
  id: string;
  level: Level;
  section: Section;
  questionType?: string;
  stem: string;
  choices: string[];
  passage: string | null;
  readingAudioId?: string | null;
  audioId: string | null;
  audioScript?: string | null;
  known: { answer: number; explanation: string; explanationLanguage: LanguageCode } | null;
};
