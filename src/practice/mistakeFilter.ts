import { examOfQuestion, type ExamId } from "../domain/exams.ts";
import { LEVELS, SECTIONS, parseLevel, parseSection, type Level, type Section } from "../domain/jlpt.ts";
import { parseToeicPartSlug, toeicPartOfQuestionType, type ToeicPartNumber } from "../domain/toeic.ts";

export type MistakeFilter =
  | { exam: "jlpt"; level: Level; section: Section }
  | { exam: "toeic"; part: ToeicPartNumber };

export type FilterableMistake = {
  questionId: string;
  level: string;
  section: string;
  questionType?: string | null;
};

function parseToeicPartParam(raw: string | undefined): ToeicPartNumber | null {
  if (!raw) return null;
  if (/^[1-7]$/.test(raw)) return Number(raw) as ToeicPartNumber;
  return parseToeicPartSlug(raw);
}

export function parseMistakeFilter(
  exam: ExamId,
  params: { level?: string; section?: string; part?: string },
): MistakeFilter | null {
  if (exam === "jlpt") {
    const level = params.level ? parseLevel(params.level) : null;
    const section = params.section ? parseSection(params.section) : null;
    return level && section ? { exam: "jlpt", level, section } : null;
  }
  if (exam === "toeic") {
    const part = parseToeicPartParam(params.part);
    return part ? { exam: "toeic", part } : null;
  }
  return null;
}

export function mistakeFilterKey(filter: MistakeFilter): string {
  return filter.exam === "jlpt" ? `jlpt:${filter.level}:${filter.section}` : `toeic:part-${filter.part}`;
}

export function filterEquals(a: MistakeFilter | null, b: MistakeFilter | null): boolean {
  if (a === null || b === null) return a === b;
  return mistakeFilterKey(a) === mistakeFilterKey(b);
}

export function mistakeFiltersForExam(exam: ExamId, items: readonly FilterableMistake[]): MistakeFilter[] {
  const seen = new Map<string, MistakeFilter>();
  for (const item of items) {
    if (examOfQuestion(item.questionId) !== exam) continue;
    if (exam === "jlpt") {
      const level = parseLevel(item.level);
      const section = parseSection(item.section);
      if (!level || !section) continue;
      const filter: MistakeFilter = { exam: "jlpt", level, section };
      seen.set(mistakeFilterKey(filter), filter);
    } else if (exam === "toeic") {
      const part = item.questionType ? toeicPartOfQuestionType(item.questionType) : null;
      if (!part) continue;
      const filter: MistakeFilter = { exam: "toeic", part };
      seen.set(mistakeFilterKey(filter), filter);
    }
  }
  return [...seen.values()].sort((a, b) => {
    if (a.exam === "jlpt" && b.exam === "jlpt") {
      return LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section);
    }
    if (a.exam === "toeic" && b.exam === "toeic") {
      return a.part - b.part;
    }
    return mistakeFilterKey(a).localeCompare(mistakeFilterKey(b));
  });
}

export function matchesMistakeFilter(exam: ExamId, item: FilterableMistake, filter: MistakeFilter | null): boolean {
  if (examOfQuestion(item.questionId) !== exam) return false;
  if (!filter) return true;
  if (filter.exam === "jlpt") {
    return item.level === filter.level && item.section === filter.section;
  }
  if (filter.exam === "toeic") {
    return Boolean(item.questionType && toeicPartOfQuestionType(item.questionType) === filter.part);
  }
  return true;
}

function queryFor(filter: MistakeFilter | null): string {
  if (!filter) return "";
  if (filter.exam === "jlpt") return `?level=${filter.level}&section=${filter.section}`;
  return `?part=${filter.part}`;
}

export function mistakesHref(exam: ExamId, filter: MistakeFilter | null = null): string {
  return `/${exam}/mistakes${queryFor(filter)}`;
}

export function reviewHref(exam: ExamId, filter: MistakeFilter | null = null): string {
  return `/${exam}/mistakes/review${queryFor(filter)}`;
}
