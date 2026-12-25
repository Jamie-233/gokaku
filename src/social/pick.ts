import { audioObjectKey, parseAudioId } from "../audio/keys.ts";
import { LEVELS, type Level } from "../domain/jlpt.ts";
import type { JlptContent, JlptPassage, JlptQuestion } from "../content/model.ts";
import type { QuestionType } from "../content/questionTypes.ts";
import { VIDEO_COPY } from "./copy.ts";

export const CARD_TYPES = [
  "kanji_reading",
  "orthography",
  "word_formation",
  "contextual_definition",
  "paraphrase",
  "usage",
  "grammar_form",
  "sentence_composition",
] as const satisfies readonly QuestionType[];

export type CardType = (typeof CARD_TYPES)[number];

export const VIDEO_TYPES = ["quick_response", "verbal_expression"] as const satisfies readonly QuestionType[];

export type VideoType = (typeof VIDEO_TYPES)[number];

export type CardQuestion = JlptQuestion & { questionType: CardType };

export type VideoQuestion = JlptQuestion & { questionType: VideoType };

export type DailyListening = { question: VideoQuestion; audioKey: string; spokenPrompt: string | null };

export type DailyPlan = { date: string; cards: CardQuestion[] };

export type VideoPlan = { kind: "ready"; listening: DailyListening } | { kind: "skipped"; reason: string };

const DAY_MS = 24 * 60 * 60 * 1000;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parseIsoDate(value: string): string | null {
  if (!ISO_DATE.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) return null;
  return value;
}

export function todayInTokyo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
}

function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

export function shuffled<T>(items: readonly T[], salt: string, idOf: (item: T) => string): T[] {
  const rank = (item: T) => fnv1a(`${salt}:${idOf(item)}`);
  return [...items].sort((a, b) => rank(a) - rank(b) || idOf(a).localeCompare(idOf(b)));
}

function isOneOf<T extends string>(members: readonly T[], value: string): value is T {
  return (members as readonly string[]).includes(value);
}

const ILLUSTRATION_PLACEHOLDER = /イラスト/;

function dependsOnImage(question: JlptQuestion): boolean {
  return question.imageId !== null || ILLUSTRATION_PLACEHOLDER.test(question.stem);
}

function isPublic(question: JlptQuestion, paidMockQuestions: ReadonlySet<string>): boolean {
  return (
    question.isActive &&
    question.isFree &&
    !dependsOnImage(question) &&
    !paidMockQuestions.has(question.id) &&
    !question.tags.some((tag) => tag.includes("真题"))
  );
}

function paidMockQuestionIds(content: JlptContent): Set<string> {
  return new Set(content.mockEntries.filter((entry) => !entry.mockId.endsWith("-01")).map((entry) => entry.questionId));
}

export function cardCandidates(content: JlptContent, level: Level): CardQuestion[] {
  const paid = paidMockQuestionIds(content);
  return content.questions.filter(
    (question): question is CardQuestion =>
      question.level === level &&
      question.group === null &&
      question.stem !== "" &&
      isOneOf(CARD_TYPES, question.questionType) &&
      isPublic(question, paid),
  );
}

function listeningAudioId(question: JlptQuestion, passage: JlptPassage | undefined): string | null {
  if (question.audioId) return question.audioId;
  if (!passage || !passage.isActive || passage.imageId !== null) return null;
  return passage.audioId ?? (passage.transcript ? passage.id : null);
}

const CHOICE_LINE = /^[1-4][.．、]/;

export function firstSpokenLine(transcript: string): string | null {
  const line = transcript
    .split(/\r?\n/)
    .map((raw) => raw.trim())
    .find((raw) => raw !== "" && !raw.startsWith("（") && !raw.startsWith("(") && !CHOICE_LINE.test(raw) && !/[：:]$/.test(raw));
  return line ?? null;
}

export function listeningCandidates(content: JlptContent, levels: readonly Level[]): DailyListening[] {
  const paid = paidMockQuestionIds(content);
  const passages = new Map(content.passages.map((passage) => [passage.id, passage]));
  return content.questions.flatMap((question) => {
    if (!levels.includes(question.level) || !isOneOf(VIDEO_TYPES, question.questionType) || !isPublic(question, paid)) return [];
    if (question.choices.length < 3 || question.choices.some((choice) => choice === "")) return [];
    const passage = question.group ? passages.get(question.group.id) : undefined;
    const audioId = listeningAudioId(question, passage);
    const ref = audioId ? parseAudioId(audioId) : null;
    if (!ref) return [];
    const video = question as VideoQuestion;
    const spokenPrompt = VIDEO_COPY[video.questionType].showsStem || !passage?.transcript ? null : firstSpokenLine(passage.transcript);
    return [{ question: video, audioKey: audioObjectKey(ref), spokenPrompt }];
  });
}

function rotate<T>(items: readonly T[], step: number): T {
  return items[((step % items.length) + items.length) % items.length];
}

function pickCard(content: JlptContent, level: Level, day: number): CardQuestion | null {
  const candidates = cardCandidates(content, level);
  const types = CARD_TYPES.filter((type) => candidates.some((question) => question.questionType === type));
  if (types.length === 0) return null;
  const type = rotate(types, day + LEVELS.indexOf(level));
  const pool = shuffled(
    candidates.filter((question) => question.questionType === type),
    `${level}:${type}`,
    (question) => question.id,
  );
  return rotate(pool, Math.floor(day / types.length));
}

export function pickListening(candidates: readonly DailyListening[], date: string): DailyListening | null {
  const day = dayNumber(date);
  const levelsWithAudio = LEVELS.filter((level) => candidates.some((item) => item.question.level === level));
  if (levelsWithAudio.length === 0) return null;
  const level = rotate(levelsWithAudio, day);
  const pool = shuffled(
    candidates.filter((item) => item.question.level === level),
    `${level}:listening`,
    (item) => item.question.id,
  );
  return rotate(pool, Math.floor(day / levelsWithAudio.length));
}

export function planDaily(content: JlptContent, date: string, levels: readonly Level[] = LEVELS): DailyPlan {
  const day = dayNumber(date);
  return { date, cards: levels.flatMap((level) => pickCard(content, level, day) ?? []) };
}

export const DAILY_QUESTION_LEVELS = ["n5", "n4", "n3"] as const satisfies readonly Level[];

export function pickDailyQuestion(content: JlptContent, date: string): CardQuestion | null {
  const day = dayNumber(date);
  for (let offset = 0; offset < DAILY_QUESTION_LEVELS.length; offset += 1) {
    const card = pickCard(content, rotate(DAILY_QUESTION_LEVELS, day + offset), day);
    if (card) return card;
  }
  return null;
}
