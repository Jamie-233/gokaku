import type { PGlite } from "@electric-sql/pglite";

export type QuestionSeed = {
  id: string;
  exam?: string;
  level: string;
  section: string;
  questionType: string;
  answer?: number;
  stem?: string;
  groupId?: string | null;
  audioId?: string | null;
  explanation?: string;
};

export async function seedUsers(db: PGlite, ...userIds: string[]): Promise<void> {
  for (const id of userIds) await db.query("insert into auth.users (id) values ($1) on conflict do nothing", [id]);
}

export async function seedQuestions(db: PGlite, questions: readonly QuestionSeed[]): Promise<void> {
  for (const question of questions) {
    await db.query(
      `insert into public.questions (id, exam, level, section, question_type, group_id, group_order, stem, choices, answer, audio_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8, array['ア', 'イ', 'ウ', 'エ'], $9, $10)`,
      [
        question.id,
        question.exam ?? "jlpt",
        question.level,
        question.section,
        question.questionType,
        question.groupId ?? null,
        question.groupId ? 1 : null,
        question.stem ?? `stem ${question.id}`,
        question.answer ?? 2,
        question.audioId ?? null,
      ],
    );
    await db.query("insert into public.question_explanations (question_id, language, body) values ($1, 'en', $2)", [
      question.id,
      question.explanation ?? `explanation ${question.id}`,
    ]);
  }
}

export async function seedMock(db: PGlite, mockId: string, exam: string, level: string, questionIds: readonly string[]): Promise<void> {
  await db.query("insert into public.mocks (id, exam, level) values ($1, $2, $3) on conflict (id) do nothing", [mockId, exam, level]);
  await swapMock(db, mockId, questionIds);
}

export async function swapMock(db: PGlite, mockId: string, questionIds: readonly string[]): Promise<void> {
  await db.query("select public.replace_mock_questions($1, $2)", [mockId, [...questionIds]]);
}

export async function grant(db: PGlite, userId: string, scope: string, expiresAt: string | null = null): Promise<void> {
  await db.query("insert into public.entitlements (user_id, scope, expires_at) values ($1, $2, $3)", [userId, scope, expiresAt]);
}

export async function resetLearnerData(db: PGlite): Promise<void> {
  await db.exec(`
    truncate public.attempts, public.mock_session_items, public.mock_sessions, public.free_exam_runs, public.entitlements;
  `);
}

export function questionIds(prefix: string, from: number, count: number): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}-${String(from + index).padStart(4, "0")}`);
}
