import { EXAMS, examOfQuestion, type ExamDefinition, type ExamId } from "../domain/exams.ts";
import { parseToeicPartSlug, toeicPartOfQuestionType, type ToeicPartNumber } from "../domain/toeic.ts";

type FilterExamSpec = Pick<ExamDefinition, "levels" | "sections">;

export type MistakeFilter =
  | { exam: "toeic"; part: ToeicPartNumber }
  | { exam: Exclude<ExamId, "toeic">; level: string; section: string };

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
  exams: Readonly<Record<string, FilterExamSpec>> = EXAMS,
): MistakeFilter | null {
  if (exam === "toeic") {
    const part = parseToeicPartParam(params.part);
    return part ? { exam: "toeic", part } : null;
  }
  const definition = exams[exam];
  if (!definition) return null;
  const level = params.level
    ? definition.levels.includes(params.level)
      ? params.level
      : null
    : definition.levels.length === 1
      ? definition.levels[0]
      : null;
  const section = params.section && definition.sections.includes(params.section) ? params.section : null;
  return level && section ? { exam, level, section } : null;
}

export function mistakeFilterKey(filter: MistakeFilter): string {
  return filter.exam === "toeic" ? `toeic:part-${filter.part}` : `${filter.exam}:${filter.level}:${filter.section}`;
}

export function filterEquals(a: MistakeFilter | null, b: MistakeFilter | null): boolean {
  if (a === null || b === null) return a === b;
  return mistakeFilterKey(a) === mistakeFilterKey(b);
}

export function mistakeFiltersForExam(
  exam: ExamId,
  items: readonly FilterableMistake[],
  exams: Readonly<Record<string, FilterExamSpec>> = EXAMS,
): MistakeFilter[] {
  const seen = new Map<string, MistakeFilter>();
  const definition = exams[exam];
  for (const item of items) {
    if (examOfQuestion(item.questionId) !== exam) continue;
    if (exam === "toeic") {
      const part = item.questionType ? toeicPartOfQuestionType(item.questionType) : null;
      if (!part) continue;
      const filter: MistakeFilter = { exam: "toeic", part };
      seen.set(mistakeFilterKey(filter), filter);
    } else if (definition && definition.levels.includes(item.level) && definition.sections.includes(item.section)) {
      const filter: MistakeFilter = { exam, level: item.level, section: item.section };
      seen.set(mistakeFilterKey(filter), filter);
    }
  }
  return [...seen.values()].sort((a, b) => {
    if (a.exam === "toeic" && b.exam === "toeic") return a.part - b.part;
    if (a.exam !== "toeic" && b.exam !== "toeic" && a.exam === b.exam && definition) {
      return (
        definition.levels.indexOf(a.level) - definition.levels.indexOf(b.level) ||
        definition.sections.indexOf(a.section) - definition.sections.indexOf(b.section)
      );
    }
    return mistakeFilterKey(a).localeCompare(mistakeFilterKey(b));
  });
}

export function matchesMistakeFilter(exam: ExamId, item: FilterableMistake, filter: MistakeFilter | null): boolean {
  if (examOfQuestion(item.questionId) !== exam) return false;
  if (!filter) return true;
  if (filter.exam !== exam) return false;
  if (filter.exam === "toeic") {
    return Boolean(item.questionType && toeicPartOfQuestionType(item.questionType) === filter.part);
  }
  return item.level === filter.level && item.section === filter.section;
}

function queryFor(filter: MistakeFilter | null): string {
  if (!filter) return "";
  if (filter.exam === "toeic") return `?part=${filter.part}`;
  return `?level=${filter.level}&section=${filter.section}`;
}

export function mistakesHref(exam: ExamId, filter: MistakeFilter | null = null): string {
  return `/${exam}/mistakes${queryFor(filter)}`;
}

export function reviewHref(exam: ExamId, filter: MistakeFilter | null = null): string {
  return `/${exam}/mistakes/review${queryFor(filter)}`;
}
