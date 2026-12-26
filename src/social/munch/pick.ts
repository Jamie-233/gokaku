import type { Content, Question } from "../../content/model.ts";
import { EXAMS, type ExamId } from "../../domain/exams.ts";
import { LANGUAGE_CODES, type LanguageCode } from "../../i18n/languages.ts";
import { oneLine, plainText } from "../captions.ts";
import { cardCandidates, shuffled } from "../pick.ts";
import { SOCIAL_EXAMS, profileOf } from "../profile.ts";
import { examOfDay, examStep } from "../rotation.ts";

export type MunchQuestion = Question;

export const MUNCH_FIRST_DATE = "2026-12-26";

export const MAX_REASON_WIDTH = 60;

const LATIN_WIDTH = 0.55;

export const BLANK = /（[\s　]*）|_{3,}/g;

const BLANK_SEPARATOR = /[/／・]/;

export function textWidth(text: string): number {
  return [...text].reduce((sum, char) => sum + ((char.codePointAt(0) ?? 0) < 0x2000 ? LATIN_WIDTH : 1), 0);
}

export function reasonText(question: Question, language: LanguageCode): string | null {
  const explanation = question.explanations[language];
  return explanation ? oneLine(explanation, Number.MAX_SAFE_INTEGER) : null;
}

export function blankCount(question: Question): number {
  return question.stem.match(BLANK)?.length ?? 0;
}

export function choiceParts(question: Question, choice: string): string[] | null {
  const blanks = blankCount(question);
  if (blanks <= 1) return blanks === 0 ? [] : [choice];
  const parts = choice.split(BLANK_SEPARATOR).map((part) => part.trim());
  return parts.length === blanks && parts.every((part) => part !== "") ? parts : null;
}

function fitsScreen(question: Question): boolean {
  const { maxStemChars, maxChoiceChars } = profileOf(question).munch;
  return (
    question.choices.length === 4 &&
    question.choices.every((choice) => {
      const length = [...plainText(choice)].length;
      return length > 0 && length <= maxChoiceChars && choiceParts(question, choice) !== null;
    }) &&
    [...plainText(question.stem)].length <= maxStemChars &&
    LANGUAGE_CODES.every((language) => {
      const reason = reasonText(question, language);
      return reason !== null && textWidth(reason) <= MAX_REASON_WIDTH;
    })
  );
}

export function isMunchQuestion(question: Question): question is MunchQuestion {
  return profileOf(question).munch.types.includes(question.questionType) && fitsScreen(question);
}

export function munchSequence(content: Content, exam: ExamId, levels: readonly string[] = EXAMS[exam].levels): MunchQuestion[] {
  return levels
    .flatMap((level) => {
      const pool = shuffled(cardCandidates(content, exam, level).filter(isMunchQuestion), `${EXAMS[exam].mockPrefix(level)}:munch`, (question) => question.id);
      return pool.map((question, index) => ({ question, position: (index + 0.5) / pool.length }));
    })
    .sort((a, b) => a.position - b.position || a.question.id.localeCompare(b.question.id))
    .map((item) => item.question);
}

export function allMunchQuestions(content: Content): Map<string, MunchQuestion> {
  return new Map(SOCIAL_EXAMS.flatMap((exam) => munchSequence(content, exam)).map((question) => [question.id, question]));
}

export type MunchHistory = ReadonlyMap<string, string>;

export function nextMunch(sequence: readonly MunchQuestion[], history: MunchHistory, date: string): MunchQuestion | null {
  const today = sequence.find((question) => history.get(question.id) === date);
  if (today) return today;
  const lastDate = (question: MunchQuestion) => history.get(question.id) ?? "";
  return sequence.reduce<MunchQuestion | null>((oldest, question) => (oldest && lastDate(oldest) <= lastDate(question) ? oldest : question), null);
}

export function nextMunchOfDay(content: Content, history: MunchHistory, date: string): MunchQuestion | null {
  const stored = [...history].find(([, usedOn]) => usedOn === date)?.[0];
  const kept = stored === undefined ? undefined : allMunchQuestions(content).get(stored);
  return kept ?? nextMunch(munchSequence(content, examOfDay(date)), history, date);
}

export function pickMunch(sequence: readonly MunchQuestion[], date: string): MunchQuestion | null {
  if (sequence.length === 0) return null;
  const { exam } = sequence[0];
  const step = examStep(exam, date) - examStep(exam, MUNCH_FIRST_DATE);
  return sequence[((step % sequence.length) + sequence.length) % sequence.length];
}
