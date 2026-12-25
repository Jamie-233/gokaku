import type { Section } from "../domain/jlpt.ts";
import type { LanguageCode } from "../i18n/languages.ts";
import type { JlptCardType, VideoType } from "./exams/jlpt.ts";

type Lines = Record<LanguageCode, string>;

export const CLOSING_LINE: Readonly<Record<LanguageCode, readonly [string, string]>> = {
  en: ["10 questions a day.", "Starve Wasure."],
  ja: ["1日10問、", "ワスレを腹ペコに。"],
  zh: ["每天 10 题，", "饿扁忘题怪。"],
  vi: ["Mỗi ngày 10 câu.", "Bỏ đói Wasure."],
};

export const XIAOHONGSHU_FOLLOW = "关注我，每天一题";

export const CARD_COPY: Readonly<Record<JlptCardType, { prompt: string; hook: Lines }>> = {
  kanji_reading: {
    prompt: "下線のことばの読み方は？",
    hook: {
      en: "How do you read this kanji?",
      ja: "この漢字、読めますか？",
      zh: "这个汉字怎么读？",
      vi: "Chữ Hán này đọc thế nào?",
    },
  },
  orthography: {
    prompt: "下線のことばを漢字で書くと？",
    hook: {
      en: "Which kanji spelling is right?",
      ja: "正しい漢字はどれ？",
      zh: "假名写成汉字是哪个？",
      vi: "Viết bằng chữ Hán thế nào?",
    },
  },
  word_formation: {
    prompt: "（　）に入るものは？",
    hook: {
      en: "Which prefix or suffix fits?",
      ja: "（　）に入るのはどれ？",
      zh: "括号里填哪个词缀？",
      vi: "Tiền tố hay hậu tố nào phù hợp?",
    },
  },
  contextual_definition: {
    prompt: "（　）に入れるのに最もよいものは？",
    hook: {
      en: "Which word fills the blank?",
      ja: "（　）に入ることばは？",
      zh: "括号里该填哪个词？",
      vi: "Từ nào điền vào chỗ trống?",
    },
  },
  paraphrase: {
    prompt: "下線のことばに意味が最も近いものは？",
    hook: {
      en: "Which one means the same?",
      ja: "意味が近いのはどれ？",
      zh: "意思最接近的是哪个？",
      vi: "Câu nào gần nghĩa nhất?",
    },
  },
  usage: {
    prompt: "このことばの使い方として最もよいものは？",
    hook: {
      en: "Which sentence uses the word correctly?",
      ja: "正しい使い方はどれ？",
      zh: "哪一句用对了这个词？",
      vi: "Câu nào dùng từ này đúng?",
    },
  },
  grammar_form: {
    prompt: "（　）に入れるのに最もよいものは？",
    hook: {
      en: "Which grammar form fits?",
      ja: "（　）に入る文法は？",
      zh: "这个语法空，你选哪个？",
      vi: "Ngữ pháp nào phù hợp?",
    },
  },
  sentence_composition: {
    prompt: "★に入るものは？",
    hook: {
      en: "Which piece goes in the ★?",
      ja: "★に入るのはどれ？",
      zh: "★ 处应该放哪个？",
      vi: "Mảnh nào nằm ở ★?",
    },
  },
};

export type VideoCopy = { showsStem: boolean; hook: Lines };

export const VIDEO_COPY: Readonly<Record<VideoType, VideoCopy>> = {
  quick_response: {
    showsStem: false,
    hook: {
      en: "Can you pick the right reply?",
      ja: "正しい返事はどれ？",
      zh: "哪个回答最自然？",
      vi: "Câu đáp nào tự nhiên nhất?",
    },
  },
  verbal_expression: {
    showsStem: true,
    hook: {
      en: "What would you say here?",
      ja: "こんなとき、何と言う？",
      zh: "这种场合该说什么？",
      vi: "Trong tình huống này bạn nói gì?",
    },
  },
};

export const SECTION_TAGS: Readonly<Record<Section, { zh: string; en: string }>> = {
  VOC: { zh: "日语单词", en: "JapaneseVocabulary" },
  GRA: { zh: "日语语法", en: "JapaneseGrammar" },
  REA: { zh: "日语阅读", en: "JapaneseReading" },
  LIS: { zh: "日语听力", en: "JapaneseListening" },
};
