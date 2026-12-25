import type { Question } from "../content/model.ts";
import type { QuestionType } from "../content/questionTypes.ts";
import { EXAMS, EXAM_IDS, type ExamId } from "../domain/exams.ts";
import type { LanguageCode } from "../i18n/languages.ts";
import { JLPT_PROFILE } from "./exams/jlpt.ts";
import type { VideoType } from "./exams/jlpt.ts";
import { TOEIC_PROFILE } from "./exams/toeic.ts";
import type { CardLanguage } from "./files.ts";
import type { SnackName } from "./snacks.ts";

export type TipText = Record<CardLanguage, string>;

export type CardCopy = {
  type: QuestionType;
  prompt: string;
  hook: Record<LanguageCode, string>;
  tip: (question: Question) => TipText;
};

export type MunchProfile = {
  types: readonly QuestionType[];
  maxStemChars: number;
  maxChoiceChars: number;
  path: (question: Question) => string;
  cta: Record<LanguageCode, (question: Question) => string>;
  stamp: Record<LanguageCode, { text: string; lang: LanguageCode }>;
  tags: Record<LanguageCode, (question: LevelRef) => readonly string[]>;
};

export type VideoLanguage = "en" | "zh" | "vi";

export type LevelRef = Pick<Question, "level">;

export type SocialProfile = {
  name: string;
  countsEveryDay: boolean;
  draftLevels: readonly string[];
  snack: SnackName;
  label: (question: LevelRef) => string;
  badge: (question: LevelRef) => string;
  officialTypeName: (question: Question) => string | null;
  typeLabel: (question: Question, language: LanguageCode) => string;
  practicePath: (question: Question) => string;
  xiaohongshuLabel: (question: Question) => string;
  tags: {
    xiaohongshu: (question: Question) => readonly string[];
    instagram: (question: Question) => readonly string[];
    x: Record<"en" | "ja", (question: Question) => readonly string[]>;
  };
  cards: readonly CardCopy[];
  munch: MunchProfile;
  listening: { types: readonly VideoType[]; tags: Record<VideoLanguage, (question: Question) => readonly string[]> } | null;
};

export const SOCIAL_PROFILES: Record<ExamId, SocialProfile | null> = {
  jlpt: JLPT_PROFILE,
  toeic: TOEIC_PROFILE,
  itpassport: null,
  eiken: null,
};

export const SOCIAL_EXAMS: readonly ExamId[] = EXAM_IDS.filter((exam) => EXAMS[exam].status === "live" && SOCIAL_PROFILES[exam] !== null);

export function socialProfile(exam: ExamId): SocialProfile {
  const profile = SOCIAL_EXAMS.includes(exam) ? SOCIAL_PROFILES[exam] : null;
  if (!profile) throw new Error(`${exam} is not open and must not be promoted`);
  return profile;
}

export function profileOf(question: Question): SocialProfile {
  return socialProfile(question.exam);
}

export function parseSocialExam(value: string): ExamId | null {
  return SOCIAL_EXAMS.find((exam) => exam === value) ?? null;
}

export function cardCopy(question: Question): CardCopy {
  const copy = profileOf(question).cards.find((card) => card.type === question.questionType);
  if (!copy) throw new Error(`${question.questionType} has no card copy`);
  return copy;
}

export function questionSlug(question: Question): string {
  return EXAMS[question.exam].mockPrefix(question.level);
}
