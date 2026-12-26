import { exampleAudioId } from "../audio/keys.ts";
import { parseMarkup } from "../content/markup.ts";
import { EXAMS, type ExamId } from "../domain/exams.ts";
import type { LanguageCode } from "../i18n/languages.ts";
import { pickLocalizedText, type GrammarEntry, type StudyExample, type VocabEntry } from "./model.ts";
import { patternKeys, plainText, pointsOf, termIdsIn, type TermKey } from "./terms.ts";

export type TermKind = "word" | "grammar";

export type LibraryTerm = {
  kind: TermKind;
  title: string;
  form: string;
  audioId: string | null;
  spellings: string[];
  reading: string;
  entry: VocabEntry | GrammarEntry;
};

export type TermExample = { text: string; translation: string | null; audioId: string };

export type TermDetail = {
  id: string;
  kind: TermKind;
  level: string;
  title: string;
  reading: string | null;
  form: string;
  meaning: string;
  usage: string;
  examples: TermExample[];
  audioId: string | null;
  keys: string[];
};

export type AnswerTerms = { focus: string[]; entries: TermDetail[] };

export type TestedQuestion = {
  exam: ExamId;
  level: string;
  section: string;
  questionType: string;
  stem: string;
  choices: readonly string[];
  answer: number;
  tags: readonly string[];
};

export type ShownText = { text: string; language: LanguageCode };

const FOCUS_KIND: Readonly<Partial<Record<string, TermKind>>> = { VOC: "word", GRA: "grammar" };
const FRAGMENT_TYPES: ReadonlySet<string> = new Set(["sentence_composition"]);

export function libraryTerms(vocab: readonly VocabEntry[], grammar: readonly GrammarEntry[]): LibraryTerm[] {
  return [
    ...grammar.map((entry): LibraryTerm => ({
      kind: "grammar",
      title: entry.pattern,
      form: entry.connection,
      audioId: null,
      spellings: patternKeys(entry.pattern),
      reading: "",
      entry,
    })),
    ...vocab.map((entry): LibraryTerm => ({
      kind: "word",
      title: entry.word,
      form: entry.partOfSpeech,
      audioId: entry.audioId,
      spellings: [entry.word],
      reading: entry.reading,
      entry,
    })),
  ];
}

function difficulty(exam: ExamId, level: string): number {
  return EXAMS[exam].levels.indexOf(level);
}

function byKey(terms: readonly LibraryTerm[], question: TestedQuestion): Map<string, LibraryTerm[]> {
  const owners = new Map<string, LibraryTerm[]>();
  const own = (key: string, term: LibraryTerm) => {
    if (key.length < 2) return;
    const known = owners.get(key) ?? [];
    if (!known.includes(term)) owners.set(key, [...known, term]);
  };
  for (const term of terms) {
    for (const spelling of term.spellings) own(spelling, term);
    if (difficulty(question.exam, term.entry.level) <= difficulty(question.exam, question.level)) own(term.reading, term);
  }
  return owners;
}

function onlyOwner(terms: readonly LibraryTerm[], level: string, focus: readonly string[]): LibraryTerm | null {
  const narrowed = [
    terms,
    terms.filter((term) => focus.includes(term.entry.id)),
    terms.filter((term) => term.entry.level === level),
  ].find((candidates) => candidates.length === 1);
  if (narrowed) return narrowed[0];
  return terms.every((term) => term.title === terms[0].title && term.kind === terms[0].kind && term.kind === "word") ? terms[0] : null;
}

function plain(text: string): string {
  const parsed = parseMarkup(text);
  return (parsed.ok ? plainText(parsed.nodes) : text).trim();
}

function underlined(stem: string): string[] {
  const parsed = parseMarkup(stem);
  if (!parsed.ok) return [];
  return parsed.nodes.flatMap((node) => (node.kind === "underline" ? [plainText(node.children).trim()] : []));
}

function focusOf(terms: readonly LibraryTerm[], question: TestedQuestion, owners: ReadonlyMap<string, LibraryTerm[]>): string[] {
  const known = new Set(terms.map((term) => term.entry.id));
  const tagged = pointsOf(question.tags).filter((id) => known.has(id));
  if (tagged.length > 0) return tagged;
  if (FRAGMENT_TYPES.has(question.questionType)) return [];
  const wanted = FOCUS_KIND[question.section];
  for (const text of [...underlined(question.stem), plain(question.choices[question.answer - 1] ?? ""), plain(question.stem)]) {
    const matching = (owners.get(text) ?? []).filter((term) => !wanted || term.kind === wanted);
    const term = matching.length > 0 ? onlyOwner(matching, question.level, []) : null;
    if (term) return [term.entry.id];
  }
  return [];
}

export function entryExamples(entryId: string, examples: readonly StudyExample[], reader: LanguageCode): TermExample[] {
  return examples.map((example, index) => ({
    text: example.ja,
    translation: pickLocalizedText(example.translations, reader) || null,
    audioId: exampleAudioId(entryId, index),
  }));
}

function detailOf(term: LibraryTerm, question: TestedQuestion, reader: LanguageCode, keys: string[]): TermDetail {
  const { entry } = term;
  const readsOriginal = reader === EXAMS[question.exam].questionLanguage;
  return {
    id: entry.id,
    kind: term.kind,
    level: entry.level,
    title: term.title,
    reading: term.reading && term.reading !== term.title ? term.reading : null,
    form: term.form,
    meaning: pickLocalizedText(entry.meaning, reader),
    usage: pickLocalizedText(entry.usageNotes, reader),
    examples: entryExamples(entry.id, entry.examples, reader).map((example) => (readsOriginal ? { ...example, translation: null } : example)),
    audioId: term.audioId,
    keys,
  };
}

export function selectAnswerTerms(
  terms: readonly LibraryTerm[],
  question: TestedQuestion,
  shown: readonly ShownText[],
  reader: LanguageCode,
): AnswerTerms | null {
  const owners = byKey(terms, question);
  const focus = focusOf(terms, question, owners);
  const keys = [...owners].flatMap(([key, candidates]): TermKey[] => {
    const owner = onlyOwner(candidates, question.level, focus);
    return owner ? [{ key, id: owner.entry.id }] : [];
  });
  const ids = new Set([...focus, ...shown.flatMap(({ text, language }) => termIdsIn(plain(text), language, keys))]);
  if (ids.size === 0) return null;
  const byId = new Map(terms.map((term) => [term.entry.id, term]));
  return {
    focus,
    entries: [...ids].flatMap((id) => {
      const term = byId.get(id);
      return term ? [detailOf(term, question, reader, keys.filter((item) => item.id === id).map((item) => item.key))] : [];
    }),
  };
}
