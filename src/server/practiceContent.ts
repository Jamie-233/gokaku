import path from "node:path";
import { cache } from "react";
import type { Locale } from "next-intl";
import { readWorkingSnapshot } from "@/content/snapshotFs";
import type { Content, Passage, Question } from "@/content/model";
import { validateContent } from "@/content/validate";
import { grants } from "@/domain/access";
import { pickExplanation, type LanguageCode } from "@/i18n/languages";
import { LEVELS, SECTIONS, type Level, type Section } from "@/domain/jlpt";
import { OMIKUJI_SIZE, pickDaily } from "@/practice/play";
import { jstDay } from "@/practice/progress";

export type PracticeQuestion = {
  id: string;
  questionType: string;
  stem: string;
  choices: string[];
  passage: { id: string; body: string | null } | null;
  audioId: string | null;
};

export type PracticeSet = {
  source: "sample";
  questions: PracticeQuestion[];
  lockedCount: number;
};

const loadSampleContent = cache(async (): Promise<Content> => {
  const { content, errors } = validateContent(await readWorkingSnapshot(path.join(process.cwd(), "samples")));
  if (errors.length > 0) throw new Error(`sample content is invalid: ${errors.length} errors`);
  return content;
});

function canAccess(question: Question, level: Level): boolean {
  return question.isFree || grants([], `level:${level}`, new Date());
}

function toPracticeQuestion(question: Question, passages: Map<string, Passage>): PracticeQuestion {
  const passage = question.group ? passages.get(question.group.id) : undefined;
  return {
    id: question.id,
    questionType: question.questionType,
    stem: question.stem,
    choices: question.choices,
    passage: passage ? { id: passage.id, body: passage.body } : null,
    audioId: question.audioId ?? passage?.audioId ?? null,
  };
}

export async function countQuestions(level: Level): Promise<Record<Section, number>> {
  const content = await loadSampleContent();
  const counts = Object.fromEntries(SECTIONS.map((section) => [section, 0])) as Record<Section, number>;
  for (const question of content.questions) {
    if (question.isActive && question.level === level) counts[question.section] += 1;
  }
  return counts;
}

export async function loadPracticeSet(level: Level, section: Section): Promise<PracticeSet> {
  const content = await loadSampleContent();
  const passages = new Map(content.passages.map((passage) => [passage.id, passage]));
  const candidates = content.questions
    .filter((question) => question.isActive && question.level === level && question.section === section)
    .sort((a, b) => a.id.localeCompare(b.id));
  const open = candidates.filter((question) => canAccess(question, level));
  return {
    source: "sample",
    questions: open.map((question) => toPracticeQuestion(question, passages)),
    lockedCount: candidates.length - open.length,
  };
}

export type DailyQuestion = PracticeQuestion & { level: Level; section: Section };

async function openQuestions(level: Level): Promise<DailyQuestion[]> {
  const content = await loadSampleContent();
  const passages = new Map(content.passages.map((passage) => [passage.id, passage]));
  return content.questions
    .filter((question) => question.isActive && question.level === level && canAccess(question, level))
    .map((question) => ({ ...toPracticeQuestion(question, passages), level, section: question.section }));
}

export async function countAllQuestions(): Promise<Record<Level, number>> {
  const counts = await Promise.all(
    LEVELS.map(async (level) => Object.values(await countQuestions(level)).reduce((sum, count) => sum + count, 0)),
  );
  return Object.fromEntries(LEVELS.map((level, index) => [level, counts[index]])) as Record<Level, number>;
}

export async function loadTodaySet(level: Level): Promise<DailyQuestion[]> {
  const open = await openQuestions(level);
  const picked = pickDaily(open.map((question) => question.id), jstDay(Date.now()), OMIKUJI_SIZE);
  return picked.flatMap((id) => open.filter((question) => question.id === id));
}

export async function loadTrialQuestion(): Promise<DailyQuestion | null> {
  const plain = (await openQuestions("n5")).filter((question) => !question.passage && !question.audioId);
  return plain[0] ?? null;
}

export type GradedAnswer = {
  questionId: string;
  choice: number;
  correct: boolean;
  answer: number;
  explanation: string;
  explanationLanguage: LanguageCode;
};

export async function gradeAnswer(questionId: string, choice: number, locale: Locale): Promise<GradedAnswer | null> {
  const content = await loadSampleContent();
  const question = content.questions.find((candidate) => candidate.id === questionId && candidate.isActive);
  if (!question || !canAccess(question, question.level) || choice > question.choices.length) return null;
  const explanation = pickExplanation(question.explanations, locale);
  if (!explanation) return null;
  return {
    questionId,
    choice,
    correct: choice === question.answer,
    answer: question.answer,
    explanation: explanation.text,
    explanationLanguage: explanation.language,
  };
}
