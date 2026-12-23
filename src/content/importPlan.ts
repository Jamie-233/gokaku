import type { Content, MockEntry } from "./model.ts";

export type ImportTable = "passages" | "questions" | "question_explanations" | "mocks";

export type UpsertStep = {
  kind: "upsert";
  table: ImportTable;
  onConflict: string;
  rows: Record<string, string | number | boolean | string[] | Record<string, string> | null>[];
};

export type ReplaceMockStep = { kind: "replaceMock"; mockId: string; questionIds: string[] };

export type ImportStep = UpsertStep | ReplaceMockStep;

export interface ImportWriter {
  upsert(step: UpsertStep): Promise<void>;
  replaceMock(step: ReplaceMockStep): Promise<void>;
}

export function planImport(content: Content): ImportStep[] {
  const mocks = new Map(content.mockEntries.map((entry) => [entry.mockId, { exam: entry.exam, level: entry.level }]));
  const mockQuestions = new Map<string, MockEntry[]>();
  for (const entry of content.mockEntries) mockQuestions.set(entry.mockId, [...(mockQuestions.get(entry.mockId) ?? []), entry]);
  return [
    {
      kind: "upsert",
      table: "passages",
      onConflict: "id",
      rows: content.passages.map((passage) => ({
        id: passage.id,
        exam: passage.exam,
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
      kind: "upsert",
      table: "questions",
      onConflict: "id",
      rows: content.questions.map((question) => ({
        id: question.id,
        exam: question.exam,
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
        evidence: question.evidence,
      })),
    },
    {
      kind: "upsert",
      table: "question_explanations",
      onConflict: "question_id,language",
      rows: content.questions.flatMap((question) =>
        Object.entries(question.explanations).map(([language, body]) => ({
          question_id: question.id,
          language,
          body,
          option_notes: question.optionNotes[language as keyof typeof question.optionNotes] ?? null,
        })),
      ),
    },
    {
      kind: "upsert",
      table: "mocks",
      onConflict: "id",
      rows: [...mocks].map(([id, { exam, level }]) => ({ id, exam, level, is_active: true })),
    },
    ...[...mockQuestions].map(
      ([mockId, entries]): ReplaceMockStep => ({
        kind: "replaceMock",
        mockId,
        questionIds: [...entries].sort((a, b) => a.position - b.position).map((entry) => entry.questionId),
      }),
    ),
  ];
}

export async function runImport(steps: ImportStep[], writer: ImportWriter, batchSize = 500): Promise<void> {
  for (const step of steps) {
    if (step.kind === "replaceMock") {
      await writer.replaceMock(step);
      continue;
    }
    for (let start = 0; start < step.rows.length; start += batchSize) {
      await writer.upsert({ ...step, rows: step.rows.slice(start, start + batchSize) });
    }
  }
}

type ImportClient = {
  from(table: ImportTable): { upsert(rows: UpsertStep["rows"], options: { onConflict: string }): PromiseLike<{ error: { message: string } | null }> };
  rpc(fn: "replace_mock_questions", args: { p_mock_id: string; p_question_ids: string[] }): PromiseLike<{ error: { message: string } | null }>;
};

export function supabaseImportWriter(client: ImportClient): ImportWriter {
  return {
    async upsert({ table, onConflict, rows }) {
      const { error } = await client.from(table).upsert(rows, { onConflict });
      if (error) throw new Error(`upsert into ${table} failed: ${error.message}`);
    },
    async replaceMock({ mockId, questionIds }) {
      const { error } = await client.rpc("replace_mock_questions", { p_mock_id: mockId, p_question_ids: questionIds });
      if (error) throw new Error(`replacing ${mockId} failed: ${error.message}`);
    },
  };
}
