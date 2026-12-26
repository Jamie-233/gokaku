import { describe, expect, it } from "vitest";
import { libraryTerms, selectAnswerTerms, type TestedQuestion } from "./answerTerms.ts";
import type { GrammarEntry, VocabEntry } from "./model.ts";

const shared = {
  exam: "jlpt",
  meaning: { en: "meaning", zh: "释义" },
  usageNotes: {},
  examples: [{ ja: "{例|れい}です。", translations: { en: "An example.", zh: "例子。" } }],
  frequencyTier: "high",
  tags: [],
  textbookSlug: null,
  lessonNo: null,
  sortOrder: 1,
  isFree: true,
  isActive: true,
} as const;

const word = (id: string, text: string, reading: string) =>
  ({ ...shared, id, level: id.slice(0, 2).toLowerCase(), word: text, reading, pitchAccent: null, partOfSpeech: "名詞", audioId: id, frequencyRank: null }) as unknown as VocabEntry;
const grammar = (id: string, pattern: string) =>
  ({ ...shared, id, level: id.slice(0, 2).toLowerCase(), pattern, reading: "", connection: "動詞" }) as unknown as GrammarEntry;

const question = (changes: Partial<TestedQuestion>): TestedQuestion => ({
  exam: "jlpt",
  level: "n2",
  section: "GRA",
  questionType: "grammar_form",
  stem: "気温が上がる（　）、売れ行きも伸びる。",
  choices: ["にしては", "とともに", "からには", "ばかりに"],
  answer: 2,
  tags: [],
  ...changes,
});

const library = libraryTerms(
  [word("N5-WORD-0001", "学校", "がっこう"), word("N2-WORD-0001", "占める", "しめる"), word("N3-WORD-0002", "判断", "はんだん"), word("N2-WORD-0002", "判断", "はんだん")],
  [grammar("N2-GRAM-0001", "〜とともに"), grammar("N2-GRAM-0002", "〜からには"), grammar("N5-GRAM-0001", "〜くらい"), grammar("N4-GRAM-0001", "〜そうだ（様態）"), grammar("N4-GRAM-0002", "〜そうだ（伝聞）")],
);

const select = (changes: Partial<TestedQuestion>, text = "", reader: "zh" | "ja" | "vi" = "zh") =>
  selectAnswerTerms(library, question(changes), [{ text, language: "zh" }], reader);

describe("selectAnswerTerms", () => {
  it("puts the tested expression first and adds the others that the notes mention", () => {
    const terms = select({}, "「からには」表示既然");
    expect(terms?.focus).toEqual(["N2-GRAM-0001"]);
    expect(terms?.entries.map((entry) => entry.title)).toEqual(["〜とともに", "〜からには"]);
    expect(terms?.entries[0]).toMatchObject({
      kind: "grammar",
      level: "n2",
      meaning: "释义",
      examples: [{ text: "{例|れい}です。", translation: "例子。", audioId: "N2-GRAM-0001-EX1" }],
    });
  });

  it("follows the point tag when the answer is only a fragment", () => {
    const fragment = { questionType: "sentence_composition", choices: ["とともに", "a", "b", "c"], answer: 1 };
    expect(select(fragment)).toBeNull();
    expect(select({ ...fragment, tags: ["point:N2-GRAM-0002", "point:N2-GRAM-9999"] })?.focus).toEqual(["N2-GRAM-0002"]);
  });

  it("finds the underlined word of a reading question", () => {
    const reading = { level: "n5", section: "VOC", questionType: "kanji_reading", stem: "[[学校]]へ行きます。", choices: ["がっこう", "がくこう"], answer: 1 };
    expect(select(reading)?.focus).toEqual(["N5-WORD-0001"]);
  });

  it("does not take a grammar pattern for a word that sounds the same", () => {
    expect(select({ section: "VOC", questionType: "kanji_reading", stem: "[[暗い]]です。", choices: ["くらい"], answer: 1 })).toBeNull();
  });

  it("does not guess a harder word from its reading", () => {
    const text = "「しめる」是关上";
    expect(select({ level: "n4", choices: ["x"], answer: 1 }, text)).toBeNull();
    expect(select({ level: "n2", choices: ["x"], answer: 1 }, text)?.entries.map((entry) => entry.title)).toEqual(["占める"]);
  });

  it("chooses the entry of the question's level and leaves out ambiguous patterns", () => {
    const terms = select({ choices: ["x"], answer: 1 }, "「判断」「そうだ」");
    expect(terms?.entries.map((entry) => entry.id)).toEqual(["N2-WORD-0002"]);
  });

  it("falls back to English and leaves out the translation for readers of the original", () => {
    expect(select({}, "", "vi")?.entries[0].examples[0].translation).toBe("An example.");
    expect(select({}, "", "ja")?.entries[0].examples[0].translation).toBeNull();
  });
});
