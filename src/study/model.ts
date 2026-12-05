import type { Level } from "@/domain/jlpt";
import { EXPLANATION_FALLBACK, LANGUAGE_CODES, type LanguageCode } from "@/i18n/languages";

export type FrequencyTier = "high" | "medium" | "low";

export type StudyStatus = "learning" | "mastered";

export type LocalizedText = Partial<Record<LanguageCode, string>>;

export type StudyExample = {
  ja: string;
  translations: LocalizedText;
};

export type TextbookEntry = {
  slug: string;
  exam: string;
  levelRange: string;
  title: LocalizedText;
  description: LocalizedText;
  lessonCount: number;
  sortOrder: number;
  isActive: boolean;
};

export type VocabEntry = {
  id: string;
  exam: string;
  level: Level;
  word: string;
  reading: string;
  pitchAccent: string | null;
  partOfSpeech: string;
  meaning: LocalizedText;
  usageNotes: LocalizedText;
  examples: StudyExample[];
  audioId: string | null;
  frequencyTier: FrequencyTier;
  frequencyRank: number | null;
  tags: string[];
  textbookSlug: string | null;
  lessonNo: number | null;
  sortOrder: number;
  isFree: boolean;
  isActive: boolean;
};

export type GrammarEntry = {
  id: string;
  exam: string;
  level: Level;
  pattern: string;
  reading: string;
  connection: string;
  meaning: LocalizedText;
  usageNotes: LocalizedText;
  examples: StudyExample[];
  frequencyTier: FrequencyTier;
  tags: string[];
  textbookSlug: string | null;
  lessonNo: number | null;
  sortOrder: number;
  isFree: boolean;
  isActive: boolean;
};

export type StudyBundle = {
  textbooks: TextbookEntry[];
  vocab: VocabEntry[];
  grammar: GrammarEntry[];
};

export function pickLocalizedText(map: LocalizedText, wanted: LanguageCode): string {
  for (const code of [wanted, EXPLANATION_FALLBACK, ...LANGUAGE_CODES]) {
    const value = map[code];
    if (value && value.trim()) return value;
  }
  return "";
}
