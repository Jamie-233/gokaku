import type { Question } from "../../content/model.ts";
import type { LanguageCode } from "../../i18n/languages.ts";
import type { SocialProfile, TipText } from "../profile.ts";
import { TYPE_LABELS } from "../typeLabels.ts";

const PART = "Part 5";

const PART_PREFIX = /^Part \d\s*/;

const PRACTICE_PATH = "/toeic/practice/part-5?set=10";

const MAX_STEM_CHARS = 120;

const MAX_CHOICE_CHARS = 13;

function typeLabel(question: Question, language: LanguageCode): string {
  return TYPE_LABELS[language][question.questionType].replace(PART_PREFIX, "");
}

const WORD_FORM_TIP: TipText = {
  en: "The choices are forms of one word. Look at the words around the blank and decide which part of speech fits.",
  zh: "选项是同一个词的不同词形。先看空格前后，判断这里需要什么词性。",
  ja: "選択肢は同じ語の形違い。空所の前後を見て、必要な品詞を先に決めよう。",
};

const MEANING_TIP: TipText = {
  en: "Read the whole sentence first. The right word fits both the meaning and the words next to the blank.",
  zh: "先把整句读完。正确的词既要意思通顺，也要和前后的词搭配得上。",
  ja: "まず文全体を読もう。正解は意味だけでなく、前後の語とのつながりにも合う。",
};

const CONNECTOR_TIP: TipText = {
  en: "Check what follows the blank. A preposition takes a noun; a conjunction takes a subject and a verb.",
  zh: "看空格后面接什么：介词后接名词，连词后接主语和谓语。",
  ja: "空所の後ろを見よう。前置詞の後は名詞、接続詞の後は主語と動詞が続く。",
};

const TENSE_TIP: TipText = {
  en: "Look for words that show the time or a condition, then choose the verb form that agrees with them.",
  zh: "先找句中表示时间或条件的词，再选和它一致的动词形式。",
  ja: "時や条件を表す語を探し、それに合う動詞の形を選ぼう。",
};

const SHARED_LETTERS = 4;

function sharesOneRoot(choices: readonly string[]): boolean {
  const roots = new Set(choices.map((choice) => choice.toLowerCase().slice(0, SHARED_LETTERS)));
  return roots.size === 1;
}

function tip(question: Question): TipText {
  const has = (topic: string) => question.tags.includes(topic);
  if (has("tense")) return TENSE_TIP;
  if (has("preposition") && has("conjunction")) return CONNECTOR_TIP;
  return sharesOneRoot(question.choices) ? WORD_FORM_TIP : MEANING_TIP;
}

function tags(...values: string[]): () => string[] {
  return () => values;
}

export const TOEIC_PROFILE: SocialProfile = {
  name: "TOEIC",
  countsEveryDay: false,
  draftLevels: ["all"],
  snack: "donut",
  label: () => `TOEIC ${PART}`,
  badge: () => PART,
  officialTypeName: () => null,
  typeLabel,
  practicePath: () => PRACTICE_PATH,
  xiaohongshuLabel: () => `托业 ${PART}`,
  tags: {
    xiaohongshu: tags("英语学习", "TOEIC", "托业", "托业备考", "每日一题", "英语语法", "英语打卡"),
    instagram: tags("TOEIC", "TOEICPart5", "LearnEnglish", "EnglishGrammar", "BusinessEnglish", "StudyEnglish"),
    x: {
      en: tags("TOEIC", "TOEICPart5", "LearnEnglish"),
      ja: tags("TOEIC", "TOEIC対策", "英語学習"),
    },
  },
  cards: [
    {
      type: "toeic_incomplete_sentences",
      prompt: "Choose the best answer to complete the sentence.",
      hook: {
        en: "Which one fits the blank?",
        ja: "空所に入るのはどれ？",
        zh: "空格里该填哪个？",
        vi: "Từ nào điền vào chỗ trống?",
      },
      tip,
    },
  ],
  munch: {
    types: ["toeic_incomplete_sentences"],
    maxStemChars: MAX_STEM_CHARS,
    maxChoiceChars: MAX_CHOICE_CHARS,
    path: () => PRACTICE_PATH,
    cta: {
      en: () => "10 questions, free",
      ja: () => "無料で10問解く",
      zh: () => "免费做 10 题",
      vi: () => "Làm 10 câu miễn phí",
    },
    stamp: {
      en: { text: "Correct", lang: "en" },
      ja: { text: "正解", lang: "ja" },
      zh: { text: "正确", lang: "zh" },
      vi: { text: "Đúng", lang: "vi" },
    },
    tags: {
      en: tags("TOEIC", "TOEICPart5", "LearnEnglish", "EnglishGrammar"),
      ja: tags("TOEIC", "TOEICPart5", "TOEIC対策", "英語学習"),
      zh: tags("TOEIC", "TOEICPart5", "托业", "英语学习"),
      vi: tags("TOEIC", "TOEICPart5", "HocTiengAnh", "LuyenThiTOEIC"),
    },
  },
  listening: null,
};
