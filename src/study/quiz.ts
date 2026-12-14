import type { LanguageCode } from "@/i18n/languages";
import { pickLocalizedText, type GrammarEntry, type VocabEntry } from "./model";

export type StudyQuizMode = "mixed" | "meaning" | "listening" | "reverse";

export type StudyQuizItem = {
  id: string;
  entryId: string;
  kind: "vocab" | "grammar";
  promptType: "wordToMeaning" | "audioToWord" | "meaningToWord" | "patternToMeaning" | "meaningToPattern" | "connectionToPattern";
  prompt: string;
  promptLang: "ja" | LanguageCode;
  subPrompt: string | null;
  audioId: string | null;
  fallbackAudioText: string | null;
  choices: string[];
  choicesLang: "ja" | LanguageCode;
  answerIndex: number;
  revealPrimary: string;
  revealSecondary: string | null;
  revealMeaning: string;
  revealExampleJa: string | null;
  revealExampleTranslation: string | null;
  revealExampleAudioId: string | null;
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRandom(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWith<T>(items: readonly T[], rand: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function pickChoices(
  correct: string,
  pool: readonly string[],
  rand: () => number,
): { choices: string[]; answerIndex: number } | null {
  const distractors: string[] = [];
  const seen = new Set<string>([correct.trim().toLowerCase()]);
  for (const candidate of shuffleWith(pool, rand)) {
    const key = candidate.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    distractors.push(candidate);
    if (distractors.length === 3) break;
  }
  if (distractors.length < 3) return null;
  const choices = shuffleWith([correct, ...distractors], rand);
  return { choices, answerIndex: choices.indexOf(correct) };
}

export function buildVocabQuiz(
  entries: readonly VocabEntry[],
  locale: LanguageCode,
  options: { count?: number; mode?: StudyQuizMode; seed?: number; priorityIds?: readonly string[] } = {},
): StudyQuizItem[] {
  if (entries.length < 4) return [];
  const count = Math.min(options.count ?? 10, entries.length);
  const mode = options.mode ?? "mixed";
  const rand = seededRandom(options.seed ?? hashSeed(entries.map((e) => e.id).join(",")));

  const prioritySet = new Set(options.priorityIds ?? []);
  const prioritized = entries.filter((e) => prioritySet.has(e.id));
  const rest = entries.filter((e) => !prioritySet.has(e.id));
  const selected = [...shuffleWith(prioritized, rand), ...shuffleWith(rest, rand)].slice(0, count);

  const allMeanings = entries.map((e) => pickLocalizedText(e.meaning, locale)).filter(Boolean);
  const allWords = entries.map((e) => (e.reading && e.reading !== e.word ? `${e.word}（${e.reading}）` : e.word));

  const items: StudyQuizItem[] = [];
  const mixedTypes = ["wordToMeaning", "audioToWord", "meaningToWord"] as const;

  selected.forEach((entry, index) => {
    const meaning = pickLocalizedText(entry.meaning, locale);
    const wordLabel = entry.reading && entry.reading !== entry.word ? `${entry.word}（${entry.reading}）` : entry.word;
    const promptType =
      mode === "meaning"
        ? "wordToMeaning"
        : mode === "listening"
          ? "audioToWord"
          : mode === "reverse"
            ? "meaningToWord"
            : mixedTypes[index % mixedTypes.length];

    const example = entry.examples[0];
    const exampleTranslation = example ? pickLocalizedText(example.translations, locale) : null;

    if (promptType === "wordToMeaning") {
      const built = pickChoices(meaning, allMeanings, rand);
      if (!built) return;
      items.push({
        id: `${entry.id}:w2m`,
        entryId: entry.id,
        kind: "vocab",
        promptType,
        prompt: entry.word,
        promptLang: "ja",
        subPrompt: entry.reading || null,
        audioId: entry.id,
        fallbackAudioText: entry.reading || entry.word,
        choices: built.choices,
        choicesLang: locale,
        answerIndex: built.answerIndex,
        revealPrimary: entry.word,
        revealSecondary: entry.reading || null,
        revealMeaning: meaning,
        revealExampleJa: example?.ja ?? null,
        revealExampleTranslation: exampleTranslation,
        revealExampleAudioId: example ? `${entry.id}-EX1` : null,
      });
      return;
    }

    const built = pickChoices(wordLabel, allWords, rand);
    if (!built) return;
    items.push({
      id: `${entry.id}:${promptType === "audioToWord" ? "a2w" : "m2w"}`,
      entryId: entry.id,
      kind: "vocab",
      promptType,
      prompt: promptType === "audioToWord" ? "" : meaning,
      promptLang: promptType === "audioToWord" ? "ja" : locale,
      subPrompt: promptType === "meaningToWord" ? entry.partOfSpeech || null : null,
      audioId: entry.id,
      fallbackAudioText: entry.reading || entry.word,
      choices: built.choices,
      choicesLang: "ja",
      answerIndex: built.answerIndex,
      revealPrimary: entry.word,
      revealSecondary: entry.reading || null,
      revealMeaning: meaning,
      revealExampleJa: example?.ja ?? null,
      revealExampleTranslation: exampleTranslation,
      revealExampleAudioId: example ? `${entry.id}-EX1` : null,
    });
  });

  return items;
}

export function buildGrammarQuiz(
  entries: readonly GrammarEntry[],
  locale: LanguageCode,
  options: { count?: number; mode?: "mixed" | "meaning" | "reverse"; seed?: number; priorityIds?: readonly string[] } = {},
): StudyQuizItem[] {
  if (entries.length < 4) return [];
  const count = Math.min(options.count ?? 10, entries.length);
  const mode = options.mode ?? "mixed";
  const rand = seededRandom(options.seed ?? hashSeed(entries.map((e) => e.id).join(",")));

  const prioritySet = new Set(options.priorityIds ?? []);
  const prioritized = entries.filter((e) => prioritySet.has(e.id));
  const rest = entries.filter((e) => !prioritySet.has(e.id));
  const selected = [...shuffleWith(prioritized, rand), ...shuffleWith(rest, rand)].slice(0, count);

  const allMeanings = entries.map((e) => pickLocalizedText(e.meaning, locale)).filter(Boolean);
  const allPatterns = entries.map((e) => e.pattern);

  const items: StudyQuizItem[] = [];
  const mixedTypes = ["patternToMeaning", "meaningToPattern", "connectionToPattern"] as const;

  selected.forEach((entry, index) => {
    const meaning = pickLocalizedText(entry.meaning, locale);
    const example = entry.examples[0];
    const exampleTranslation = example ? pickLocalizedText(example.translations, locale) : null;
    const rawType =
      mode === "meaning"
        ? "patternToMeaning"
        : mode === "reverse"
          ? "meaningToPattern"
          : mixedTypes[index % mixedTypes.length];
    const promptType = rawType === "connectionToPattern" && !entry.connection ? "meaningToPattern" : rawType;

    if (promptType === "patternToMeaning") {
      const built = pickChoices(meaning, allMeanings, rand);
      if (!built) return;
      items.push({
        id: `${entry.id}:p2m`,
        entryId: entry.id,
        kind: "grammar",
        promptType,
        prompt: entry.pattern,
        promptLang: "ja",
        subPrompt: entry.connection || null,
        audioId: example ? `${entry.id}-EX1` : null,
        fallbackAudioText: example?.ja ?? null,
        choices: built.choices,
        choicesLang: locale,
        answerIndex: built.answerIndex,
        revealPrimary: entry.pattern,
        revealSecondary: entry.connection || null,
        revealMeaning: meaning,
        revealExampleJa: example?.ja ?? null,
        revealExampleTranslation: exampleTranslation,
        revealExampleAudioId: example ? `${entry.id}-EX1` : null,
      });
      return;
    }

    const built = pickChoices(entry.pattern, allPatterns, rand);
    if (!built) return;
    items.push({
      id: `${entry.id}:${promptType === "connectionToPattern" ? "c2p" : "m2p"}`,
      entryId: entry.id,
      kind: "grammar",
      promptType,
      prompt: meaning,
      promptLang: locale,
      subPrompt: promptType === "connectionToPattern" ? entry.connection : null,
      audioId: null,
      fallbackAudioText: null,
      choices: built.choices,
      choicesLang: "ja",
      answerIndex: built.answerIndex,
      revealPrimary: entry.pattern,
      revealSecondary: entry.connection || null,
      revealMeaning: meaning,
      revealExampleJa: example?.ja ?? null,
      revealExampleTranslation: exampleTranslation,
      revealExampleAudioId: example ? `${entry.id}-EX1` : null,
    });
  });

  return items;
}
