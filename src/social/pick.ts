import { audioObjectKey, parseAudioId } from "../audio/keys.ts";
import type { Content, Passage, Question } from "../content/model.ts";
import { EXAMS, type ExamId } from "../domain/exams.ts";
import { VIDEO_COPY } from "./copy.ts";
import type { VideoType } from "./exams/jlpt.ts";
import { questionSlug, socialProfile } from "./profile.ts";
import { examStep } from "./rotation.ts";

export type CardQuestion = Question;

export type VideoQuestion = Question & { questionType: VideoType };

export type DailyListening = { question: VideoQuestion; audioKey: string; spokenPrompt: string | null };

export type DailyPlan = { date: string; cards: CardQuestion[] };

export type VideoPlan = { kind: "ready"; listening: DailyListening } | { kind: "skipped"; reason: string };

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

function dependsOnImage(question: Question): boolean {
  return question.imageId !== null || ILLUSTRATION_PLACEHOLDER.test(question.stem);
}

function isPublic(question: Question, paidMockQuestions: ReadonlySet<string>): boolean {
  return (
    question.isActive &&
    question.isFree &&
    !dependsOnImage(question) &&
    !paidMockQuestions.has(question.id) &&
    !question.tags.some((tag) => tag.includes("真题"))
  );
}

function paidMockQuestionIds(content: Content): Set<string> {
  return new Set(content.mockEntries.filter((entry) => !entry.mockId.endsWith("-01")).map((entry) => entry.questionId));
}

export function cardCandidates(content: Content, exam: ExamId, level: string): CardQuestion[] {
  const paid = paidMockQuestionIds(content);
  const types = socialProfile(exam).cards.map((card) => card.type);
  return content.questions.filter(
    (question) =>
      question.exam === exam &&
      question.level === level &&
      question.group === null &&
      question.stem !== "" &&
      isOneOf(types, question.questionType) &&
      isPublic(question, paid),
  );
}

function listeningAudioId(question: Question, passage: Passage | undefined): string | null {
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

export function listeningCandidates(content: Content, exam: ExamId, levels: readonly string[] = EXAMS[exam].levels): DailyListening[] {
  const types = socialProfile(exam).listening?.types ?? [];
  const paid = paidMockQuestionIds(content);
  const passages = new Map(content.passages.map((passage) => [passage.id, passage]));
  return content.questions.flatMap((question) => {
    if (question.exam !== exam || !levels.includes(question.level) || !isOneOf(types, question.questionType) || !isPublic(question, paid)) return [];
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

function pickCard(content: Content, exam: ExamId, level: string, step: number): CardQuestion | null {
  const candidates = cardCandidates(content, exam, level);
  const types = socialProfile(exam)
    .cards.map((card) => card.type)
    .filter((type) => candidates.some((question) => question.questionType === type));
  if (types.length === 0) return null;
  const type = rotate(types, step + EXAMS[exam].levels.indexOf(level));
  const pool = shuffled(
    candidates.filter((question) => question.questionType === type),
    `${EXAMS[exam].mockPrefix(level)}:${type}`,
    (question) => question.id,
  );
  return rotate(pool, Math.floor(step / types.length));
}

export function pickListening(candidates: readonly DailyListening[], date: string): DailyListening | null {
  if (candidates.length === 0) return null;
  const { exam } = candidates[0].question;
  const step = examStep(exam, date);
  const levelsWithAudio = EXAMS[exam].levels.filter((level) => candidates.some((item) => item.question.level === level));
  const level = rotate(levelsWithAudio, step);
  const pool = candidates.filter((item) => item.question.level === level);
  const order = shuffled(pool, `${questionSlug(pool[0].question)}:listening`, (item) => item.question.id);
  return rotate(order, Math.floor(step / levelsWithAudio.length));
}

export function planDaily(content: Content, exam: ExamId, date: string, levels: readonly string[] = EXAMS[exam].levels): DailyPlan {
  const step = examStep(exam, date);
  return { date, cards: levels.flatMap((level) => pickCard(content, exam, level, step) ?? []) };
}

export function pickDailyQuestion(content: Content, exam: ExamId, date: string): CardQuestion | null {
  const { draftLevels } = socialProfile(exam);
  const step = examStep(exam, date);
  for (let offset = 0; offset < draftLevels.length; offset += 1) {
    const card = pickCard(content, exam, rotate(draftLevels, step + offset), step);
    if (card) return card;
  }
  return null;
}
