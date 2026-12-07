import type { Section } from "../domain/jlpt.ts";
import type { CardType, VideoType } from "./pick.ts";

type Lines = { en: string; ja: string; zh: string; vi: string };

export type CardCopy = { promptJa: string; hook: Lines; tip: Pick<Lines, "en" | "zh"> };

export const CARD_COPY: Readonly<Record<CardType, CardCopy>> = {
  kanji_reading: {
    promptJa: "下線のことばの読み方は？",
    hook: {
      en: "How do you read this kanji?",
      ja: "この漢字、読めますか？",
      zh: "这个汉字怎么读？",
      vi: "Chữ Hán này đọc thế nào?",
    },
    tip: {
      en: "Reading questions often turn on long vowels, a small っ or a voiced sound. Say each choice out loud before you pick.",
      zh: "读音题常在长音、促音、浊音上设陷阱。把每个选项小声读一遍再选。",
    },
  },
  orthography: {
    promptJa: "下線のことばを漢字で書くと？",
    hook: {
      en: "Which kanji spelling is right?",
      ja: "正しい漢字はどれ？",
      zh: "假名写成汉字是哪个？",
      vi: "Viết bằng chữ Hán thế nào?",
    },
    tip: {
      en: "Pin down the meaning first, then choose among kanji with the same sound. Watch for look-alike characters.",
      zh: "先确定词义，再在同音汉字里挑。小心长得很像的字。",
    },
  },
  word_formation: {
    promptJa: "（　）に入るものは？",
    hook: {
      en: "Which prefix or suffix fits?",
      ja: "（　）に入るのはどれ？",
      zh: "括号里填哪个词缀？",
      vi: "Tiền tố hay hậu tố nào phù hợp?",
    },
    tip: {
      en: "Learn prefixes and suffixes as sets with two or three example words each, such as 無責任 and 未完成.",
      zh: "前缀、后缀成套记，每个配两三个例词，比如無責任、未完成。",
    },
  },
  contextual_definition: {
    promptJa: "（　）に入れるのに最もよいものは？",
    hook: {
      en: "Which word fills the blank?",
      ja: "（　）に入ることばは？",
      zh: "括号里该填哪个词？",
      vi: "Từ nào điền vào chỗ trống?",
    },
    tip: {
      en: "Read the whole sentence with each choice in place. The right word also fits the words around the blank.",
      zh: "把每个选项放回句子里读一遍，正确的词和前后搭配最自然。",
    },
  },
  paraphrase: {
    promptJa: "下線のことばに意味が最も近いものは？",
    hook: {
      en: "Which one means the same?",
      ja: "意味が近いのはどれ？",
      zh: "意思最接近的是哪个？",
      vi: "Câu nào gần nghĩa nhất?",
    },
    tip: {
      en: "Look for the closest meaning, not the same kanji. A choice that shares a character can be a trap.",
      zh: "找意思最接近的，而不是字面相同的。和原词共用汉字的选项常常是陷阱。",
    },
  },
  usage: {
    promptJa: "このことばの使い方として最もよいものは？",
    hook: {
      en: "Which sentence uses the word correctly?",
      ja: "正しい使い方はどれ？",
      zh: "哪一句用对了这个词？",
      vi: "Câu nào dùng từ này đúng?",
    },
    tip: {
      en: "Check what the word combines with in each sentence, not only its dictionary meaning.",
      zh: "看这个词在句子里和谁搭配，而不只是看词典意思。",
    },
  },
  grammar_form: {
    promptJa: "（　）に入れるのに最もよいものは？",
    hook: {
      en: "Which grammar form fits?",
      ja: "（　）に入る文法は？",
      zh: "这个语法空，你选哪个？",
      vi: "Ngữ pháp nào phù hợp?",
    },
    tip: {
      en: "Check what the blank connects to first (verb form, noun, の), then the meaning.",
      zh: "先看空格前后的接续（动词变形、名词、の），再看意思。",
    },
  },
  sentence_composition: {
    promptJa: "★に入るものは？",
    hook: {
      en: "Which piece goes in the ★?",
      ja: "★に入るのはどれ？",
      zh: "★ 处应该放哪个？",
      vi: "Mảnh nào nằm ở ★?",
    },
    tip: {
      en: "Join the two pieces that clearly belong together, order the rest, then count to the ★.",
      zh: "先把明显能连在一起的两块拼好，再排整句，最后数到 ★ 的位置。",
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

export const SECTION_TAGS: Readonly<Record<Section, { zh: string; en: string; vi: string }>> = {
  VOC: { zh: "#日语单词", en: "#japanesevocabulary", vi: "#tuvungtiengnhat" },
  GRA: { zh: "#日语语法", en: "#japanesegrammar", vi: "#nguphaptiengnhat" },
  REA: { zh: "#日语阅读", en: "#japanesereading", vi: "#doctiengnhat" },
  LIS: { zh: "#日语听力", en: "#japaneselistening", vi: "#nghetiengnhat" },
};
