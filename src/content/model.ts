import { LEVELS, SECTIONS, type Level, type Section } from "../domain/jlpt.ts";
import { parseCsv } from "./csv.ts";
import { parseMarkup } from "./markup.ts";
import { parseQuestionType, questionTypeAllows, type QuestionType } from "./questionTypes.ts";

export type ContentSnapshot = ReadonlyMap<string, string>;

export type SourceLocation = { file: string; row: number };

export type ContentErrorCode =
  | "unknown_file"
  | "csv_syntax"
  | "header_mismatch"
  | "column_count"
  | "required"
  | "invalid_value"
  | "id_format"
  | "id_location"
  | "duplicate_id"
  | "unknown_question_type"
  | "question_type_not_allowed"
  | "answer_out_of_range"
  | "markup"
  | "missing_group"
  | "group_mismatch"
  | "duplicate_group_order"
  | "missing_audio"
  | "mock_level_mismatch"
  | "mock_position"
  | "mock_duplicate_question"
  | "missing_question"
  | "removed_id"
  | "removed_mock_position"
  | "missing_asset"
  | "asset_check_unavailable";

export type ContentError = {
  file: string;
  row: number | null;
  column: string | null;
  code: ContentErrorCode;
  message: string;
};

export type Group = { id: string; order: number };

export type Question = {
  id: string;
  level: Level;
  section: Section;
  questionType: QuestionType;
  group: Group | null;
  stem: string;
  choices: string[];
  answer: number;
  explanations: { vi: string; zh: string; en: string };
  audioId: string | null;
  imageId: string | null;
  isFree: boolean;
  isActive: boolean;
  source: SourceLocation;
};

export type Passage = {
  id: string;
  level: Level;
  section: Section;
  body: string | null;
  audioId: string | null;
  imageId: string | null;
  isActive: boolean;
  source: SourceLocation;
};

export type MockEntry = {
  mockId: string;
  level: Level;
  position: number;
  questionId: string;
  source: SourceLocation;
};

export type Content = {
  questions: Question[];
  passages: Passage[];
  mockEntries: MockEntry[];
};

export const QUESTION_COLUMNS = [
  "id",
  "question_type",
  "group_id",
  "group_order",
  "stem",
  "choice_1",
  "choice_2",
  "choice_3",
  "choice_4",
  "answer",
  "explanation_vi",
  "explanation_zh",
  "explanation_en",
  "audio_id",
  "image_id",
  "is_free",
  "is_active",
] as const;

export const PASSAGE_COLUMNS = ["id", "body", "audio_id", "image_id", "is_active"] as const;

export const MOCK_COLUMNS = ["mock_id", "position", "question_id"] as const;

const SECTION_FILES = { voc: "VOC", gra: "GRA", rea: "REA", lis: "LIS" } as const satisfies Record<string, Section>;

type FileKind =
  | { kind: "questions"; level: Level; section: Section }
  | { kind: "passages"; level: Level }
  | { kind: "mocks"; level: Level };

const contentPathPattern = /^content\/jlpt\/(n[1-5])\/([a-z]+)\.csv$/;

function classifyFile(file: string): FileKind | null {
  const match = contentPathPattern.exec(file);
  if (!match) return null;
  const level = LEVELS.find((candidate) => candidate === match[1]);
  if (!level) return null;
  const name = match[2];
  if (name === "passages") return { kind: "passages", level };
  if (name === "mocks") return { kind: "mocks", level };
  if (Object.hasOwn(SECTION_FILES, name)) {
    return { kind: "questions", level, section: SECTION_FILES[name as keyof typeof SECTION_FILES] };
  }
  return null;
}

type Row<Column extends string> = { values: Record<Column, string>; source: SourceLocation };

class RowReader<Column extends string> {
  private readonly row: Row<Column>;
  private readonly errors: ContentError[];

  constructor(row: Row<Column>, errors: ContentError[]) {
    this.row = row;
    this.errors = errors;
  }

  private fail(column: Column, code: ContentErrorCode, message: string) {
    this.errors.push({ file: this.row.source.file, row: this.row.source.row, column, code, message });
  }

  optional(column: Column): string | null {
    const value = this.row.values[column].trim();
    return value === "" ? null : value;
  }

  required(column: Column): string | null {
    const value = this.optional(column);
    if (value === null) this.fail(column, "required", `${column} is required`);
    return value;
  }

  text(column: Column, required: boolean): string | null {
    const value = required ? this.required(column) : this.optional(column);
    if (value === null) return null;
    const parsed = parseMarkup(value);
    if (!parsed.ok) {
      this.fail(column, "markup", parsed.message);
      return null;
    }
    return value;
  }

  boolean(column: Column): boolean | null {
    const value = this.required(column);
    if (value === null) return null;
    if (value === "true") return true;
    if (value === "false") return false;
    this.fail(column, "invalid_value", `${column} must be true or false`);
    return null;
  }

  positiveInteger(column: Column, required: boolean): number | null {
    const value = required ? this.required(column) : this.optional(column);
    if (value === null) return null;
    if (!/^[1-9][0-9]*$/.test(value)) {
      this.fail(column, "invalid_value", `${column} must be a positive integer`);
      return null;
    }
    return Number(value);
  }

  check(column: Column, condition: boolean, code: ContentErrorCode, message: string): boolean {
    if (!condition) this.fail(column, code, message);
    return condition;
  }
}

function readTable<Column extends string>(
  file: string,
  text: string,
  columns: readonly Column[],
  errors: ContentError[],
): Row<Column>[] {
  const parsed = parseCsv(text);
  if (!parsed.ok) {
    errors.push({ file, row: parsed.line, column: null, code: "csv_syntax", message: parsed.message });
    return [];
  }
  const [header, ...body] = parsed.rows;
  if (!header || header.join(",") !== columns.join(",")) {
    errors.push({
      file,
      row: 1,
      column: null,
      code: "header_mismatch",
      message: `header must be: ${columns.join(",")}`,
    });
    return [];
  }
  const rows: Row<Column>[] = [];
  body.forEach((cells, index) => {
    const source = { file, row: index + 2 };
    if (cells.length !== columns.length) {
      errors.push({
        ...source,
        column: null,
        code: "column_count",
        message: `expected ${columns.length} columns, found ${cells.length}`,
      });
      return;
    }
    const values = Object.fromEntries(columns.map((column, at) => [column, cells[at]])) as Record<Column, string>;
    rows.push({ values, source });
  });
  return rows;
}

function readQuestion(
  row: Row<(typeof QUESTION_COLUMNS)[number]>,
  level: Level,
  section: Section,
  errors: ContentError[],
): Question | null {
  const before = errors.length;
  const reader = new RowReader(row, errors);
  const id = reader.required("id");
  if (id !== null && reader.check("id", /^N[1-5]-(VOC|GRA|REA|LIS)-[0-9]{4}$/.test(id), "id_format", "id must look like N3-VOC-0001")) {
    reader.check("id", id.startsWith(`${level.toUpperCase()}-${section}-`), "id_location", `id must start with ${level.toUpperCase()}-${section}-`);
  }

  const rawType = reader.required("question_type");
  let questionType: QuestionType | null = null;
  if (rawType !== null) {
    questionType = parseQuestionType(rawType);
    if (reader.check("question_type", questionType !== null, "unknown_question_type", `unknown question_type ${rawType}`) && questionType) {
      reader.check(
        "question_type",
        questionTypeAllows(questionType, level, section),
        "question_type_not_allowed",
        `${rawType} is not used in ${level.toUpperCase()} ${section}`,
      );
    }
  }

  const groupId = reader.optional("group_id");
  const groupOrder = reader.positiveInteger("group_order", groupId !== null);
  if (groupId === null) {
    reader.check("group_order", reader.optional("group_order") === null, "invalid_value", "group_order needs group_id");
  }
  if (section === "REA") reader.check("group_id", groupId !== null, "required", "reading questions need group_id");

  const stem = reader.text("stem", section !== "LIS") ?? "";
  const choiceColumns = ["choice_1", "choice_2", "choice_3", "choice_4"] as const;
  const choices = choiceColumns.map((column, index) => reader.text(column, index < 3));
  const filledChoices = choices.filter((choice): choice is string => choice !== null);

  const answer = reader.positiveInteger("answer", true);
  if (answer !== null) {
    reader.check(
      "answer",
      answer <= 4 && choices[answer - 1] !== null,
      "answer_out_of_range",
      "answer must be 1-4 and point to a filled choice",
    );
  }

  const explanationVi = reader.text("explanation_vi", true);
  const explanationZh = reader.text("explanation_zh", true);
  const explanationEn = reader.text("explanation_en", true);
  const isFree = reader.boolean("is_free");
  const isActive = reader.boolean("is_active");

  if (errors.length > before) return null;
  return {
    id: id!,
    level,
    section,
    questionType: questionType!,
    group: groupId === null ? null : { id: groupId, order: groupOrder! },
    stem,
    choices: filledChoices,
    answer: answer!,
    explanations: { vi: explanationVi!, zh: explanationZh!, en: explanationEn! },
    audioId: reader.optional("audio_id"),
    imageId: reader.optional("image_id"),
    isFree: isFree!,
    isActive: isActive!,
    source: row.source,
  };
}

function readPassage(row: Row<(typeof PASSAGE_COLUMNS)[number]>, level: Level, errors: ContentError[]): Passage | null {
  const before = errors.length;
  const reader = new RowReader(row, errors);
  const id = reader.required("id");
  let section: Section | null = null;
  if (id !== null) {
    const match = /^N[1-5]-(VOC|GRA|REA|LIS)-G[0-9]{3}$/.exec(id);
    if (reader.check("id", match !== null, "id_format", "id must look like N3-REA-G001") && match) {
      section = SECTIONS.find((candidate) => candidate === match[1]) ?? null;
      reader.check("id", id.startsWith(`${level.toUpperCase()}-`), "id_location", `id must start with ${level.toUpperCase()}-`);
    }
  }
  const body = reader.text("body", section !== null && section !== "LIS");
  const audioId = section === "LIS" ? reader.required("audio_id") : reader.optional("audio_id");
  const isActive = reader.boolean("is_active");

  if (errors.length > before) return null;
  return {
    id: id!,
    level,
    section: section!,
    body,
    audioId,
    imageId: reader.optional("image_id"),
    isActive: isActive!,
    source: row.source,
  };
}

function readMockEntry(row: Row<(typeof MOCK_COLUMNS)[number]>, level: Level, errors: ContentError[]): MockEntry | null {
  const before = errors.length;
  const reader = new RowReader(row, errors);
  const mockId = reader.required("mock_id");
  if (mockId !== null && reader.check("mock_id", /^n[1-5]-[0-9]{2}$/.test(mockId), "id_format", "mock_id must look like n3-01")) {
    reader.check("mock_id", mockId.startsWith(`${level}-`), "id_location", `mock_id must start with ${level}-`);
  }
  const position = reader.positiveInteger("position", true);
  const questionId = reader.required("question_id");

  if (errors.length > before) return null;
  return { mockId: mockId!, level, position: position!, questionId: questionId!, source: row.source };
}

export function loadContent(snapshot: ContentSnapshot): { content: Content; errors: ContentError[] } {
  const errors: ContentError[] = [];
  const content: Content = { questions: [], passages: [], mockEntries: [] };

  for (const [file, text] of [...snapshot.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const kind = classifyFile(file);
    if (kind === null) {
      errors.push({
        file,
        row: null,
        column: null,
        code: "unknown_file",
        message: "expected content/jlpt/{n5..n1}/{voc,gra,rea,lis,passages,mocks}.csv",
      });
      continue;
    }
    if (kind.kind === "questions") {
      for (const row of readTable(file, text, QUESTION_COLUMNS, errors)) {
        const question = readQuestion(row, kind.level, kind.section, errors);
        if (question) content.questions.push(question);
      }
    } else if (kind.kind === "passages") {
      for (const row of readTable(file, text, PASSAGE_COLUMNS, errors)) {
        const passage = readPassage(row, kind.level, errors);
        if (passage) content.passages.push(passage);
      }
    } else {
      for (const row of readTable(file, text, MOCK_COLUMNS, errors)) {
        const entry = readMockEntry(row, kind.level, errors);
        if (entry) content.mockEntries.push(entry);
      }
    }
  }

  return { content, errors };
}
