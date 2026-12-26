import type { JlptQuestion, Question } from "../../content/model.ts";
import { QUESTION_TYPES, type JlptQuestionType, type QuestionType } from "../../content/questionTypes.ts";
import type { Section } from "../../domain/jlpt.ts";
import { CARD_COPY, SECTION_TAGS } from "../copy.ts";
import type { LevelRef, SocialProfile } from "../profile.ts";
import { tipFor } from "../tips.ts";
import { TYPE_LABELS } from "../typeLabels.ts";

export const JLPT_CARD_TYPES = [
  "kanji_reading",
  "orthography",
  "word_formation",
  "contextual_definition",
  "paraphrase",
  "usage",
  "grammar_form",
  "sentence_composition",
] as const satisfies readonly JlptQuestionType[];

export type JlptCardType = (typeof JLPT_CARD_TYPES)[number];

export type JlptCardQuestion = JlptQuestion & { questionType: JlptCardType };

export const JLPT_MUNCH_TYPES = [
  "kanji_reading",
  "orthography",
  "word_formation",
  "contextual_definition",
  "paraphrase",
  "grammar_form",
] as const satisfies readonly JlptCardType[];

export const VIDEO_TYPES = ["quick_response", "verbal_expression"] as const satisfies readonly QuestionType[];

export type VideoType = (typeof VIDEO_TYPES)[number];

const STAMP = { text: "正解", lang: "ja" } as const;

const MAX_STEM_CHARS = 42;

const MAX_CHOICE_CHARS = 10;

function isJlptCard(question: Question): question is JlptCardQuestion {
  return (JLPT_CARD_TYPES as readonly string[]).includes(question.questionType);
}

function level(question: LevelRef): string {
  return question.level.toUpperCase();
}

function sectionTags(question: Question): { zh: string; en: string } {
  return SECTION_TAGS[question.section as Section];
}

function munchTags(...tags: string[]): (question: LevelRef) => string[] {
  return (question) => ["JLPT", `JLPT${level(question)}`, ...tags];
}

export const JLPT_PROFILE: SocialProfile = {
  name: "JLPT",
  countsEveryDay: true,
  draftLevels: ["n5", "n4", "n3"],
  snack: "onigiri",
  label: (question) => `JLPT ${level(question)}`,
  badge: level,
  officialTypeName: (question) => QUESTION_TYPES[question.questionType].name,
  typeLabel: (question, language) => TYPE_LABELS[language][question.questionType],
  practicePath: (question) => `/jlpt/${question.level}/practice/${question.section.toLowerCase()}`,
  xiaohongshuLabel: level,
  tags: {
    xiaohongshu: (question) => ["日语学习", "JLPT", `日语${level(question)}`, "日语能力考", "每日一题", sectionTags(question).zh, "日语打卡"],
    instagram: (question) => ["JLPT", `JLPT${level(question)}`, "LearnJapanese", "Japanese", "JapaneseLanguage", sectionTags(question).en, "StudyJapanese"],
    x: {
      en: (question) => ["JLPT", `JLPT${level(question)}`, "LearnJapanese"],
      ja: (question) => ["JLPT", "日本語能力試験", `JLPT${level(question)}`],
    },
  },
  cards: JLPT_CARD_TYPES.map((type) => ({
    type,
    ...CARD_COPY[type],
    tip: (question) => {
      if (!isJlptCard(question)) throw new Error(`${question.id} has no tip`);
      return tipFor(question);
    },
  })),
  munch: {
    types: JLPT_MUNCH_TYPES,
    maxStemChars: MAX_STEM_CHARS,
    maxChoiceChars: MAX_CHOICE_CHARS,
    path: (question) => `/jlpt/${question.level}/diagnostic`,
    cta: {
      en: (question) => `Free ${level(question)} check`,
      ja: (question) => `${level(question)}の弱点を無料チェック`,
      zh: (question) => `免费测 ${level(question)} 弱点`,
      vi: (question) => `Kiểm tra ${level(question)} miễn phí`,
    },
    stamp: { en: STAMP, ja: STAMP, zh: STAMP, vi: STAMP },
    tags: {
      en: munchTags("LearnJapanese", "StudyJapanese"),
      ja: munchTags("日本語能力試験", "日本語勉強"),
      zh: munchTags("日语学习", "日语能力考"),
      vi: munchTags("HocTiengNhat", "LuyenThiJLPT"),
    },
  },
  listening: {
    types: VIDEO_TYPES,
    tags: {
      en: (question) => ["JLPT", `JLPT${level(question)}`, "LearnJapanese", "JapaneseListening", "Japanese"],
      zh: (question) => ["日语听力", "JLPT", `日语${level(question)}`, "日语学习", "每日一题"],
      vi: (question) => ["JLPT", `JLPT${level(question)}`, "HocTiengNhat", "TiengNhat", "NgheTiengNhat"],
    },
  },
};
