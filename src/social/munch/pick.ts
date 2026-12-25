import type { JlptContent, JlptQuestion } from "../../content/model.ts";
import type { QuestionType } from "../../content/questionTypes.ts";
import { LEVELS, type Level } from "../../domain/jlpt.ts";
import { LANGUAGE_CODES, type LanguageCode } from "../../i18n/languages.ts";
import { oneLine, plainText } from "../captions.ts";
import { cardCandidates, dayNumber, shuffled, type CardQuestion } from "../pick.ts";

export const MUNCH_TYPES = [
  "kanji_reading",
  "orthography",
  "word_formation",
  "contextual_definition",
  "paraphrase",
  "grammar_form",
] as const satisfies readonly QuestionType[];

export type MunchType = (typeof MUNCH_TYPES)[number];

export type MunchQuestion = CardQuestion & { questionType: MunchType };

export const MUNCH_FIRST_DATE = "2026-12-26";

export const MAX_CHOICE_CHARS = 10;

export const MAX_STEM_CHARS = 42;

export const MAX_REASON_WIDTH = 60;

const LATIN_WIDTH = 0.55;

export const BLANK = /（[\s　]*）/g;

const BLANK_SEPARATOR = /[/／・]/;

export function textWidth(text: string): number {
  return [...text].reduce((sum, char) => sum + ((char.codePointAt(0) ?? 0) < 0x2000 ? LATIN_WIDTH : 1), 0);
}

export function reasonText(question: JlptQuestion, language: LanguageCode): string | null {
  const explanation = question.explanations[language];
  return explanation ? oneLine(explanation, Number.MAX_SAFE_INTEGER) : null;
}

export function blankCount(question: JlptQuestion): number {
  return question.stem.match(BLANK)?.length ?? 0;
}

export function choiceParts(question: JlptQuestion, choice: string): string[] | null {
  const blanks = blankCount(question);
  if (blanks <= 1) return blanks === 0 ? [] : [choice];
  const parts = choice.split(BLANK_SEPARATOR).map((part) => part.trim());
  return parts.length === blanks && parts.every((part) => part !== "") ? parts : null;
}

function fitsScreen(question: JlptQuestion): boolean {
  return (
    question.choices.length === 4 &&
    question.choices.every((choice) => {
      const length = [...plainText(choice)].length;
      return length > 0 && length <= MAX_CHOICE_CHARS && choiceParts(question, choice) !== null;
    }) &&
    [...plainText(question.stem)].length <= MAX_STEM_CHARS &&
    LANGUAGE_CODES.every((language) => {
      const reason = reasonText(question, language);
      return reason !== null && textWidth(reason) <= MAX_REASON_WIDTH;
    })
  );
}

export function isMunchQuestion(question: CardQuestion): question is MunchQuestion {
  return (MUNCH_TYPES as readonly string[]).includes(question.questionType) && fitsScreen(question);
}

export function munchSequence(content: JlptContent, levels: readonly Level[] = LEVELS): MunchQuestion[] {
  return levels
    .flatMap((level) => {
      const pool = shuffled(cardCandidates(content, level).filter(isMunchQuestion), `${level}:munch`, (question) => question.id);
      return pool.map((question, index) => ({ question, position: (index + 0.5) / pool.length }));
    })
    .sort((a, b) => a.position - b.position || a.question.id.localeCompare(b.question.id))
    .map((item) => item.question);
}

export type MunchHistory = ReadonlyMap<string, string>;

export function nextMunch(sequence: readonly MunchQuestion[], history: MunchHistory, date: string): MunchQuestion | null {
  const today = sequence.find((question) => history.get(question.id) === date);
  if (today) return today;
  const lastDate = (question: MunchQuestion) => history.get(question.id) ?? "";
  return sequence.reduce<MunchQuestion | null>((oldest, question) => (oldest && lastDate(oldest) <= lastDate(question) ? oldest : question), null);
}

export function pickMunch(sequence: readonly MunchQuestion[], date: string): MunchQuestion | null {
  if (sequence.length === 0) return null;
  const step = dayNumber(date) - dayNumber(MUNCH_FIRST_DATE);
  return sequence[((step % sequence.length) + sequence.length) % sequence.length];
}
