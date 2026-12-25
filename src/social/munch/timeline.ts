import { LANGUAGE_CODES, type LanguageCode } from "../../i18n/languages.ts";
import { plainText } from "../captions.ts";
import { reasonText, textWidth, type MunchQuestion } from "./pick.ts";

export const MUNCH_FPS = 30;

export const MAX_MUNCH_SECONDS = 20;

export const BITE_SECONDS = 0.95;

export const CHOMP_AT = 0.42;

const COUNTDOWN_SECONDS = 3;

const REFUSE_SECONDS = 1.3;

const END_SECONDS = 3.2;

export type MunchTimeline = { count: number; eat: number; refuse: number; stamp: number; end: number; total: number };

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

export function munchTimeline(question: MunchQuestion, language: LanguageCode): MunchTimeline {
  const stemWidth = textWidth(plainText(question.stem));
  const reasonWidth = textWidth(reasonText(question, language) ?? "");
  const eat = clamp(1.8 + stemWidth / 10, 4.4, 6);
  const refuse = eat + (question.choices.length - 1) * BITE_SECONDS;
  const stamp = refuse + REFUSE_SECONDS;
  const end = stamp + clamp(1 + reasonWidth / 12, 3.6, 5.6);
  return { count: eat - COUNTDOWN_SECONDS, eat, refuse, stamp, end, total: end + END_SECONDS };
}

export function longestMunchSeconds(questions: readonly MunchQuestion[]): number {
  return Math.max(0, ...questions.flatMap((question) => LANGUAGE_CODES.map((language) => munchTimeline(question, language).total)));
}
