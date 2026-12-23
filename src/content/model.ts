import { EXAMS, exampleContentId, isExamLevel, parseContentId, parseExamId, parseMockId, type ExamId } from "../domain/exams.ts";
import { parseLevel, type Level, type Section } from "../domain/jlpt.ts";
import { LANGUAGES, LANGUAGE_CODES, type Explanations, type LanguageCode } from "../i18n/languages.ts";
import { parseCsv } from "./csv.ts";
import { parseMarkup } from "./markup.ts";
import {
  QUESTION_TYPES,
  parseQuestionType,
  questionTypeBelongs,
  questionTypeInComposition,
  type JlptQuestionType,
  type QuestionType,
} from "./questionTypes.ts";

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
  | "mock_composition"
  | "audio_script"
  | "missing_asset"
  | "local_image_scope"
  | "asset_check_unavailable"
  | "option_notes"
  | "evidence";

export type ContentError = {
  file: string;
  row: number | null;
  column: string | null;
  code: ContentErrorCode;
  message: string;
};

export type Group = { id: string; order: number };

type OtherExamId = Exclude<ExamId, "jlpt">;

type QuestionPlacement =
  | { exam: "jlpt"; level: Level; section: Section; questionType: JlptQuestionType }
  | { exam: OtherExamId; level: string; section: string; questionType: QuestionType };

type PassagePlacement = { exam: "jlpt"; level: Level; section: Section } | { exam: OtherExamId; level: string; section: string };

type MockPlacement = { exam: "jlpt"; level: Level } | { exam: OtherExamId; level: string };

export type Question = QuestionPlacement & {
  id: string;
  group: Group | null;
  stem: string;
  choices: string[];
  answer: number;
  explanations: Explanations;
  optionNotes: OptionNotes;
  evidence: string[];
  audioId: string | null;
  imageId: string | null;
  isFree: boolean;
  isActive: boolean;
  tags: string[];
  source: SourceLocation;
};

export type Passage = PassagePlacement & {
  id: string;
  body: string | null;
  transcript: string | null;
  audioId: string | null;
  imageId: string | null;
  isActive: boolean;
  source: SourceLocation;
};

export type MockEntry = MockPlacement & {
  mockId: string;
  position: number;
  questionId: string;
  source: SourceLocation;
};

export type JlptQuestion = Extract<Question, { exam: "jlpt" }>;
export type JlptPassage = Extract<Passage, { exam: "jlpt" }>;
export type JlptMockEntry = Extract<MockEntry, { exam: "jlpt" }>;

export function isJlpt<T extends { exam: ExamId }>(item: T): item is Extract<T, { exam: "jlpt" }> {
  return item.exam === "jlpt";
}

function placeQuestion(exam: ExamId, level: string, section: string, questionType: QuestionType): QuestionPlacement {
  if (exam !== "jlpt") return { exam, level, section, questionType };
  return { exam, level: parseLevel(level)!, section: section as Section, questionType: questionType as JlptQuestionType };
}

function placePassage(exam: ExamId, level: string, section: string): PassagePlacement {
  return exam === "jlpt" ? { exam, level: parseLevel(level)!, section: section as Section } : { exam, level, section };
}

function placeMock(exam: ExamId, level: string): MockPlacement {
  return exam === "jlpt" ? { exam, level: parseLevel(level)! } : { exam, level };
}

export type Content = {
  questions: Question[];
  passages: Passage[];
  mockEntries: MockEntry[];
};

export type JlptContent = {
  questions: JlptQuestion[];
  passages: JlptPassage[];
  mockEntries: JlptMockEntry[];
};

export function jlptContent(content: Content): JlptContent {
  return {
    questions: content.questions.filter(isJlpt),
    passages: content.passages.filter(isJlpt),
    mockEntries: content.mockEntries.filter(isJlpt),
  };
}

export type ExplanationColumn = `explanation_${LanguageCode}`;

export type OptionNotesColumn = `option_notes_${LanguageCode}`;

export type OptionNotes = Partial<Record<LanguageCode, Record<string, string>>>;

export function optionNotesColumn(language: LanguageCode): OptionNotesColumn {
  return `option_notes_${language}`;
}

const optionNoteLine = /^([1-4])\s*[:：]\s*(\S.*)$/;

export function parseOptionNotes(text: string): { ok: true; notes: Record<string, string> } | { ok: false; message: string } {
  const notes: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "") continue;
    const match = optionNoteLine.exec(line);
    if (!match) return { ok: false, message: `"${line}" must look like "2: reason"` };
    if (notes[match[1]]) return { ok: false, message: `choice ${match[1]} is explained twice` };
    notes[match[1]] = match[2].trim();
  }
  return Object.keys(notes).length > 0 ? { ok: true, notes } : { ok: false, message: "no notes found" };
}

export function parseEvidence(text: string | null): string[] {
  return text ? [...new Set(text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))] : [];
}

export function explanationColumn(language: LanguageCode): ExplanationColumn {
  return `explanation_${language}`;
}

const QUESTION_BASE_COLUMNS = [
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
  "audio_id",
  "image_id",
  "is_free",
  "is_active",
] as const;

type QuestionColumn = (typeof QUESTION_BASE_COLUMNS)[number] | ExplanationColumn | OptionNotesColumn | "tags" | "evidence";

const QUESTION_COLUMNS: Columns<QuestionColumn> = {
  required: [
    ...QUESTION_BASE_COLUMNS,
    ...LANGUAGE_CODES.filter((code) => LANGUAGES[code].explanationRequired).map(explanationColumn),
  ],
  optional: [
    ...LANGUAGE_CODES.filter((code) => !LANGUAGES[code].explanationRequired).map(explanationColumn),
    ...LANGUAGE_CODES.map(optionNotesColumn),
    "tags",
    "evidence",
  ],
};

type Columns<Column extends string> = { required: readonly Column[]; optional: readonly Column[] };

type PassageColumn = "id" | "body" | "audio_id" | "image_id" | "is_active" | "transcript";

const PASSAGE_COLUMNS: Columns<PassageColumn> = {
  required: ["id", "body", "audio_id", "image_id", "is_active"],
  optional: ["transcript"],
};

const MOCK_COLUMNS: Columns<"mock_id" | "position" | "question_id"> = {
  required: ["mock_id", "position", "question_id"],
  optional: [],
};

const UNDERLINED_TYPES: ReadonlySet<QuestionType> = new Set(["kanji_reading", "orthography", "paraphrase", "usage"]);

type Place = { exam: ExamId; level: string };

type FileKind =
  | (Place & { kind: "questions"; section: string })
  | (Place & { kind: "passages" })
  | (Place & { kind: "mocks" });

const contentPathPattern = /^content\/([a-z]+)\/([a-z0-9]+)\/([a-z]+)\.csv$/;

function classifyFile(file: string): FileKind | null {
  const match = contentPathPattern.exec(file);
  if (!match) return null;
  const exam = parseExamId(match[1]);
  if (!exam || !isExamLevel(exam, match[2])) return null;
  const place = { exam, level: match[2] };
  const name = match[3];
  if (name === "passages") return { ...place, kind: "passages" };
  if (name === "mocks") return { ...place, kind: "mocks" };
  const section = name.toUpperCase();
  return EXAMS[exam].sections.includes(section) ? { ...place, kind: "questions", section } : null;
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

function headerProblem(header: string[], columns: Columns<string>): string | null {
  const known = new Set([...columns.required, ...columns.optional]);
  const duplicate = header.find((column, index) => header.indexOf(column) !== index);
  if (duplicate) return `duplicate column ${duplicate}`;
  const unknown = header.filter((column) => !known.has(column));
  if (unknown.length > 0) return `unknown column ${unknown.join(", ")}`;
  const missing = columns.required.filter((column) => !header.includes(column));
  if (missing.length > 0) return `missing column ${missing.join(", ")}`;
  return null;
}

function readTable<Column extends string>(
  file: string,
  text: string,
  columns: Columns<Column>,
  errors: ContentError[],
): Row<Column>[] {
  const parsed = parseCsv(text);
  if (!parsed.ok) {
    errors.push({ file, row: parsed.line, column: null, code: "csv_syntax", message: parsed.message });
    return [];
  }
  const [header, ...body] = parsed.rows;
  const problem = header ? headerProblem(header, columns) : "missing header";
  if (problem !== null || !header) {
    errors.push({ file, row: 1, column: null, code: "header_mismatch", message: problem ?? "missing header" });
    return [];
  }
  const rows: Row<Column>[] = [];
  body.forEach((cells, index) => {
    const source = { file, row: index + 2 };
    if (cells.length !== header.length) {
      errors.push({
        ...source,
        column: null,
        code: "column_count",
        message: `expected ${header.length} columns, found ${cells.length}`,
      });
      return;
    }
    const values = Object.fromEntries([...columns.required, ...columns.optional].map((column) => [column, ""])) as Record<Column, string>;
    header.forEach((column, at) => {
      values[column as Column] = cells[at];
    });
    rows.push({ values, source });
  });
  return rows;
}

function readQuestion(row: Row<QuestionColumn>, place: Place & { section: string }, errors: ContentError[]): Question | null {
  const { exam, level, section } = place;
  const before = errors.length;
  const reader = new RowReader(row, errors);
  const id = reader.required("id");
  if (id !== null) {
    const parsed = parseContentId(id);
    const expected = exampleContentId(exam, level, section);
    if (reader.check("id", parsed !== null && parsed.kind === "question", "id_format", `id must look like ${expected}`) && parsed) {
      reader.check(
        "id",
        parsed.exam === exam && parsed.level === level && parsed.section === section,
        "id_location",
        `id must start with ${expected.slice(0, -"0001".length)}`,
      );
    }
  }

  const rawType = reader.required("question_type");
  let questionType: QuestionType | null = null;
  if (rawType !== null) {
    questionType = parseQuestionType(rawType);
    if (reader.check("question_type", questionType !== null, "unknown_question_type", `unknown question_type ${rawType}`) && questionType) {
      reader.check(
        "question_type",
        questionTypeBelongs(questionType, exam, section),
        "question_type_not_allowed",
        `${questionType} is not a ${exam} ${section} question type`,
      );
    }
  }

  const groupId = reader.optional("group_id");
  const groupOrder = reader.positiveInteger("group_order", groupId !== null);
  if (groupId === null) {
    reader.check("group_order", reader.optional("group_order") === null, "invalid_value", "group_order needs group_id");
  }
  if (questionType !== null && QUESTION_TYPES[questionType].grouped) {
    reader.check("group_id", groupId !== null, "required", `${questionType} questions need group_id`);
  }

  const stem = reader.text("stem", section !== "LIS") ?? "";
  if (questionType !== null && UNDERLINED_TYPES.has(questionType)) {
    reader.check("stem", stem.includes("[["), "markup", `${questionType} stems must mark the tested word with [[ ]]`);
  }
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

  const explanations: Explanations = {};
  for (const language of LANGUAGE_CODES) {
    const text = reader.text(explanationColumn(language), LANGUAGES[language].explanationRequired);
    if (text !== null) explanations[language] = text;
  }
  const optionNotes: OptionNotes = {};
  for (const language of LANGUAGE_CODES) {
    const column = optionNotesColumn(language);
    const raw = reader.text(column, false);
    if (raw === null) continue;
    const parsed = parseOptionNotes(raw);
    if (!parsed.ok) {
      reader.check(column, false, "option_notes", parsed.message);
      continue;
    }
    reader.check(column, explanations[language] !== undefined, "option_notes", `${column} needs ${explanationColumn(language)}`);
    for (const choice of Object.keys(parsed.notes)) {
      const number = Number(choice);
      reader.check(column, choices[number - 1] !== null && choices[number - 1] !== undefined, "option_notes", `choice ${choice} is empty`);
      reader.check(column, number !== answer, "option_notes", `choice ${choice} is the answer; explain it in ${explanationColumn(language)}`);
    }
    optionNotes[language] = parsed.notes;
  }
  const evidence = parseEvidence(reader.text("evidence", false));
  reader.check("evidence", evidence.length === 0 || groupId !== null, "evidence", "evidence needs group_id");
  const isFree = reader.boolean("is_free");
  const isActive = reader.boolean("is_active");
  if (questionType !== null && isActive === true) {
    reader.check(
      "question_type",
      questionTypeInComposition(questionType, exam, level),
      "question_type_not_allowed",
      `${questionType} is not part of the official ${EXAMS[exam].idPrefix(level)} ${section} composition; set is_active to false to keep it`,
    );
  }
  const rawTags = reader.optional("tags");
  const tags = rawTags
    ? [...new Set(rawTags.split(/[,，、|;；]/).map((item) => item.trim()).filter(Boolean))]
    : [];

  if (errors.length > before) return null;
  return {
    ...placeQuestion(exam, level, section, questionType!),
    id: id!,
    group: groupId === null ? null : { id: groupId, order: groupOrder! },
    stem,
    choices: filledChoices,
    answer: answer!,
    explanations,
    optionNotes,
    evidence,
    audioId: reader.optional("audio_id"),
    imageId: reader.optional("image_id"),
    isFree: isFree!,
    isActive: isActive!,
    tags,
    source: row.source,
  };
}

function readPassage(row: Row<PassageColumn>, place: Place, errors: ContentError[]): Passage | null {
  const { exam, level } = place;
  const before = errors.length;
  const reader = new RowReader(row, errors);
  const id = reader.required("id");
  let section: string | null = null;
  if (id !== null) {
    const parsed = parseContentId(id);
    const expected = exampleContentId(exam, level, EXAMS[exam].sections[0], "G001");
    if (reader.check("id", parsed !== null && parsed.kind === "passage", "id_format", `id must look like ${expected}`) && parsed) {
      section = parsed.section;
      reader.check("id", parsed.exam === exam && parsed.level === level, "id_location", `id must start with ${EXAMS[exam].idPrefix(level)}-`);
    }
  }
  const body = reader.text("body", section !== null && section !== "LIS");
  const transcript = reader.text("transcript", false);
  const audioId = section === "LIS" ? reader.required("audio_id") : reader.optional("audio_id");
  const isActive = reader.boolean("is_active");

  if (errors.length > before) return null;
  return {
    ...placePassage(exam, level, section!),
    id: id!,
    body,
    transcript,
    audioId,
    imageId: reader.optional("image_id"),
    isActive: isActive!,
    source: row.source,
  };
}

function readMockEntry(row: Row<(typeof MOCK_COLUMNS)["required"][number]>, place: Place, errors: ContentError[]): MockEntry | null {
  const { exam, level } = place;
  const before = errors.length;
  const reader = new RowReader(row, errors);
  const mockId = reader.required("mock_id");
  if (mockId !== null) {
    const owner = parseMockId(mockId);
    const prefix = EXAMS[exam].mockPrefix(level);
    if (reader.check("mock_id", owner !== null, "id_format", `mock_id must look like ${prefix}-01`) && owner) {
      reader.check("mock_id", owner.exam === exam && owner.level === level, "id_location", `mock_id must start with ${prefix}-`);
    }
  }
  const position = reader.positiveInteger("position", true);
  const questionId = reader.required("question_id");

  if (errors.length > before) return null;
  return { ...placeMock(exam, level), mockId: mockId!, position: position!, questionId: questionId!, source: row.source };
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
        message: "expected content/{exam}/{level}/{section,passages,mocks}.csv with an exam, level and section from src/domain/exams.ts",
      });
      continue;
    }
    if (kind.kind === "questions") {
      for (const row of readTable(file, text, QUESTION_COLUMNS, errors)) {
        const question = readQuestion(row, kind, errors);
        if (question) content.questions.push(question);
      }
    } else if (kind.kind === "passages") {
      for (const row of readTable(file, text, PASSAGE_COLUMNS, errors)) {
        const passage = readPassage(row, kind, errors);
        if (passage) content.passages.push(passage);
      }
    } else {
      for (const row of readTable(file, text, MOCK_COLUMNS, errors)) {
        const entry = readMockEntry(row, kind, errors);
        if (entry) content.mockEntries.push(entry);
      }
    }
  }

  return { content, errors };
}
