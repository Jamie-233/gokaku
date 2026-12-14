import { describe, expect, it } from "vitest";
import type { GrammarEntry, VocabEntry } from "./model";
import { buildGrammarQuiz, buildVocabQuiz } from "./quiz";

function makeVocab(index: number): VocabEntry {
  return {
    id: `N5-WORD-000${index}`,
    exam: "jlpt",
    level: "n5",
    word: `語${index}`,
    reading: `ご${index}`,
    pitchAccent: "①",
    partOfSpeech: "名詞",
    meaning: { en: `meaning ${index}`, zh: `释义${index}` },
    usageNotes: {},
    examples: [{ ja: `例文${index}です。`, translations: { en: `Example ${index}.` } }],
    audioId: `N5-WORD-000${index}`,
    frequencyTier: "high",
    frequencyRank: index,
    tags: [],
    textbookSlug: null,
    lessonNo: null,
    sortOrder: index,
    isFree: true,
    isActive: true,
  };
}

function makeGrammar(index: number): GrammarEntry {
  return {
    id: `N4-GRAM-000${index}`,
    exam: "jlpt",
    level: "n4",
    pattern: `〜文型${index}`,
    reading: `ぶんけい${index}`,
    connection: `動詞＋文型${index}`,
    meaning: { en: `grammar ${index}`, ja: `文法${index}` },
    usageNotes: {},
    examples: [{ ja: `文法例文${index}。`, translations: { en: `Grammar ex ${index}.` } }],
    frequencyTier: "high",
    tags: [],
    textbookSlug: null,
    lessonNo: null,
    sortOrder: index,
    isFree: true,
    isActive: true,
  };
}

describe("study interactive quiz generator", () => {
  it("builds mixed vocab quiz with 4 unique choices and valid answer indices", () => {
    const entries = [1, 2, 3, 4, 5, 6].map(makeVocab);
    const items = buildVocabQuiz(entries, "en", { count: 6, mode: "mixed", seed: 42 });
    expect(items).toHaveLength(6);
    expect(items.some((item) => item.promptType === "wordToMeaning")).toBe(true);
    expect(items.some((item) => item.promptType === "audioToWord")).toBe(true);
    expect(items.some((item) => item.promptType === "meaningToWord")).toBe(true);
    for (const item of items) {
      expect(item.choices).toHaveLength(4);
      expect(new Set(item.choices).size).toBe(4);
      expect(item.answerIndex).toBeGreaterThanOrEqual(0);
      expect(item.answerIndex).toBeLessThan(4);
    }
  });

  it("prioritizes due/learning entries first", () => {
    const entries = [1, 2, 3, 4, 5, 6].map(makeVocab);
    const items = buildVocabQuiz(entries, "en", {
      count: 2,
      mode: "listening",
      seed: 7,
      priorityIds: ["N5-WORD-0005", "N5-WORD-0006"],
    });
    expect(items.map((item) => item.entryId).sort()).toEqual(["N5-WORD-0005", "N5-WORD-0006"]);
    expect(items.every((item) => item.promptType === "audioToWord")).toBe(true);
  });

  it("builds grammar quiz across pattern, meaning, and connection modes", () => {
    const entries = [1, 2, 3, 4, 5, 6].map(makeGrammar);
    const items = buildGrammarQuiz(entries, "en", { count: 6, mode: "mixed", seed: 11 });
    expect(items).toHaveLength(6);
    expect(items.some((item) => item.promptType === "patternToMeaning")).toBe(true);
    expect(items.some((item) => item.promptType === "meaningToPattern")).toBe(true);
    expect(items.some((item) => item.promptType === "connectionToPattern")).toBe(true);
    for (const item of items) {
      expect(new Set(item.choices).size).toBe(4);
    }
  });

  it("returns empty quiz when fewer than 4 entries are available", () => {
    expect(buildVocabQuiz([1, 2, 3].map(makeVocab), "en")).toEqual([]);
    expect(buildGrammarQuiz([1, 2, 3].map(makeGrammar), "en")).toEqual([]);
  });
});
