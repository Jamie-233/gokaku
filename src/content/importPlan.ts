import type { Content } from "./model.ts";

export type ImportTable = "passages" | "questions" | "question_explanations" | "mocks" | "mock_questions";

export type ImportStep = {
  table: ImportTable;
  onConflict: string;
  rows: Record<string, string | number | boolean | string[] | null>[];
};

export interface ImportWriter {
  upsert(step: ImportStep): Promise<void>;
}

export function planImport(content: Content): ImportStep[] {
  const mocks = new Map(content.mockEntries.map((entry) => [entry.mockId, entry.level]));
  return [
    {
      table: "passages",
      onConflict: "id",
      rows: content.passages.map((passage) => ({
        id: passage.id,
        exam: "jlpt",
        level: passage.level,
        section: passage.section,
        body: passage.body,
        ...(passage.transcript !== null ? { transcript: passage.transcript } : {}),
        audio_id: passage.audioId,
        image_id: passage.imageId,
        is_active: passage.isActive,
      })),
    },
    {
      table: "questions",
      onConflict: "id",
      rows: content.questions.map((question) => ({
        id: question.id,
        exam: "jlpt",
        level: question.level,
        section: question.section,
        question_type: question.questionType,
        group_id: question.group?.id ?? null,
        group_order: question.group?.order ?? null,
        stem: question.stem,
        choices: question.choices,
        answer: question.answer,
        audio_id: question.audioId,
        image_id: question.imageId,
        is_free: question.isFree,
        is_active: question.isActive,
        tags: question.tags,
      })),
    },
    {
      table: "question_explanations",
      onConflict: "question_id,language",
      rows: content.questions.flatMap((question) =>
        Object.entries(question.explanations).map(([language, body]) => ({ question_id: question.id, language, body })),
      ),
    },
    {
      table: "mocks",
      onConflict: "id",
      rows: [...mocks].map(([id, level]) => ({ id, exam: "jlpt", level, is_active: true })),
    },
    {
      table: "mock_questions",
      onConflict: "mock_id,position",
      rows: content.mockEntries.map((entry) => ({
        mock_id: entry.mockId,
        position: entry.position,
        question_id: entry.questionId,
      })),
    },
  ];
}

export async function runImport(steps: ImportStep[], writer: ImportWriter, batchSize = 500): Promise<void> {
  for (const step of steps) {
    for (let start = 0; start < step.rows.length; start += batchSize) {
      await writer.upsert({ ...step, rows: step.rows.slice(start, start + batchSize) });
    }
  }
}
