import type { AttemptSource } from "@/domain/attemptSource";
import { createServiceClient } from "./admin";
import { hasAccess } from "./access";
import { contentScope } from "@/domain/access";
import { isFreeExam, parseExamId, type ExamId } from "@/domain/exams";
import { preAnswerImage, withheldChoices } from "@/content/localImages";

export type AttemptRow = {
  question_id: string;
  choice: number;
  is_correct: boolean;
  answered_at: string;
};

export type CloudMistakeSummary = {
  questionId: string;
  misses: number;
  lastAnsweredAt: string;
};

export type CloudMistakeItem = {
  questionId: string;
  exam: ExamId;
  level: string;
  section: string;
  questionType: string | null;
  stem: string;
  choices: string[];
  passage: string | null;
  audioId: string | null;
  imageId: string | null;
  misses: number;
  lastAnsweredAt: string;
};

export type UnavailableMistake = {
  questionId: string;
  reason: "retired" | "locked";
  misses: number;
  lastAnsweredAt: string;
};

export type CloudMistakeBook = { items: CloudMistakeItem[]; unavailable: UnavailableMistake[] };

export type LocalAttemptInput = {
  questionId: string;
  choice: number;
  correct: boolean;
  answeredAt?: string;
  source?: AttemptSource;
};

export function deriveCloudMistakes(rows: readonly AttemptRow[]): CloudMistakeSummary[] {
  const byQuestion = new Map<string, { latestAt: number; latestIso: string; latestCorrect: boolean; misses: number }>();
  for (const row of rows) {
    const timestamp = Date.parse(row.answered_at);
    const ms = Number.isNaN(timestamp) ? 0 : timestamp;
    const current = byQuestion.get(row.question_id);
    if (!current) {
      byQuestion.set(row.question_id, {
        latestAt: ms,
        latestIso: row.answered_at,
        latestCorrect: row.is_correct,
        misses: row.is_correct ? 0 : 1,
      });
      continue;
    }
    const misses = current.misses + (row.is_correct ? 0 : 1);
    if (ms >= current.latestAt) {
      byQuestion.set(row.question_id, {
        latestAt: ms,
        latestIso: row.answered_at,
        latestCorrect: row.is_correct,
        misses,
      });
    } else {
      byQuestion.set(row.question_id, { ...current, misses });
    }
  }
  return [...byQuestion.entries()]
    .filter(([, state]) => !state.latestCorrect)
    .sort((a, b) => b[1].latestAt - a[1].latestAt)
    .map(([questionId, state]) => ({
      questionId,
      misses: state.misses,
      lastAnsweredAt: state.latestIso,
    }));
}

export async function recordAttempt(
  userId: string,
  questionId: string,
  choice: number,
  isCorrect: boolean,
  source: AttemptSource = "practice",
): Promise<boolean> {
  const service = createServiceClient();
  if (!service) return false;
  const { error } = await service.from("attempts").insert({
    user_id: userId,
    question_id: questionId,
    choice,
    is_correct: isCorrect,
    source,
  });
  return !error;
}

const SYNC_BATCH_SIZE = 200;
const SYNC_ENTRY_LIMIT = 5000;
const EARLIEST_ATTEMPT_AT = Date.parse("2026-12-01T00:00:00Z");

export function parseAnsweredAt(value: unknown, nowMs = Date.now()): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return undefined;
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms) || ms < EARLIEST_ATTEMPT_AT || ms > nowMs) return undefined;
  return new Date(ms).toISOString();
}

type SyncOutcome = { synced: number; ok: boolean };

export async function mergeLocalAttempts(userId: string, entries: readonly LocalAttemptInput[]): Promise<SyncOutcome> {
  const service = createServiceClient();
  if (!service) return { synced: 0, ok: false };
  const firstEntries = new Map<string, LocalAttemptInput>();
  for (const entry of entries) {
    if (!firstEntries.has(entry.questionId)) firstEntries.set(entry.questionId, entry);
  }
  if (firstEntries.size > SYNC_ENTRY_LIMIT) return { synced: 0, ok: false };
  const unique = [...firstEntries.values()];

  let synced = 0;
  for (let start = 0; start < unique.length; start += SYNC_BATCH_SIZE) {
    const batch = await mergeAttemptBatch(service, userId, unique.slice(start, start + SYNC_BATCH_SIZE));
    synced += batch.synced;
    if (!batch.ok) return { synced, ok: false };
  }
  return { synced, ok: true };
}

async function mergeAttemptBatch(
  service: NonNullable<ReturnType<typeof createServiceClient>>,
  userId: string,
  entries: readonly LocalAttemptInput[],
): Promise<SyncOutcome> {
  const questionIds = entries.map((entry) => entry.questionId);
  const [questions, attempts] = await Promise.all([
    service.from("questions").select("id").in("id", questionIds),
    service.from("attempts").select("question_id").eq("user_id", userId).in("question_id", questionIds),
  ]);
  if (questions.error || attempts.error) return { synced: 0, ok: false };

  const validIds = new Set(questions.data.map((row) => String(row.id)));
  const alreadyRecorded = new Set(attempts.data.map((row) => String(row.question_id)));
  const nowMs = Date.now();
  const fallbackIso = new Date(nowMs).toISOString();
  const toInsert = entries
    .filter((entry) => validIds.has(entry.questionId) && !alreadyRecorded.has(entry.questionId))
    .map((entry) => ({
      user_id: userId,
      question_id: entry.questionId,
      choice: entry.choice,
      is_correct: entry.correct,
      source: entry.source ?? "practice",
      answered_at: parseAnsweredAt(entry.answeredAt, nowMs) ?? fallbackIso,
    }));

  if (toInsert.length === 0) return { synced: 0, ok: true };
  const { error } = await service.from("attempts").insert(toInsert);
  return error ? { synced: 0, ok: false } : { synced: toInsert.length, ok: true };
}

export type DbQuestionRow = {
  id: string;
  exam: string;
  level: string;
  section: string;
  question_type: string | null;
  group_id: string | null;
  stem: string | null;
  choices: string[];
  audio_id: string | null;
  image_id: string | null;
  is_free: boolean;
  is_active: boolean;
};

export type DbPassageRow = {
  id: string;
  body: string | null;
  audio_id: string | null;
};

export function cloudMistakeItem(
  question: DbQuestionRow,
  exam: ExamId,
  passage: DbPassageRow | undefined,
  summary: CloudMistakeSummary,
): CloudMistakeItem {
  const audioId = question.audio_id ?? passage?.audio_id ?? null;
  const image = preAnswerImage({ questionType: question.question_type, audioId, imageId: question.image_id });
  return {
    questionId: question.id,
    exam,
    level: question.level,
    section: question.section,
    questionType: question.question_type,
    stem: question.stem ?? "",
    choices: image.withholdChoices ? withheldChoices(question.choices) : question.choices,
    passage: image.withholdScene ? null : (passage?.body ?? null),
    audioId,
    imageId: image.imageId,
    misses: summary.misses,
    lastAnsweredAt: summary.lastAnsweredAt,
  };
}

export async function loadCloudMistakes(userId: string, examFilter?: ExamId): Promise<CloudMistakeBook | null> {
  const service = createServiceClient();
  if (!service) return null;

  const { count: questionCount, error: countError } = await service
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("is_active", true);
  if (countError || !questionCount) return null;

  const { data: attempts, error: attemptsError } = await service
    .from("attempts")
    .select("question_id, choice, is_correct, answered_at")
    .eq("user_id", userId)
    .order("answered_at", { ascending: false })
    .limit(5000);
  if (attemptsError) return null;

  const summaries = deriveCloudMistakes((attempts ?? []) as AttemptRow[]);
  if (summaries.length === 0) return { items: [], unavailable: [] };

  const questionIds = summaries.map((item) => item.questionId);
  let questionQuery = service
    .from("questions")
    .select("id, exam, level, section, question_type, group_id, stem, choices, audio_id, image_id, is_free, is_active")
    .in("id", questionIds);
  if (examFilter) questionQuery = questionQuery.eq("exam", examFilter);
  const { data: questionRows, error: questionError } = await questionQuery;
  if (questionError || !questionRows) return null;

  const questions = new Map((questionRows as DbQuestionRow[]).map((row) => [row.id, row]));
  const activeRows = (questionRows as DbQuestionRow[]).filter((row) => row.is_active);
  const groupIds = [...new Set(activeRows.map((row) => row.group_id).filter((id): id is string => Boolean(id)))];

  const passages = new Map<string, DbPassageRow>();
  if (groupIds.length > 0) {
    const { data: passageRows } = await service.from("passages").select("id, body, audio_id").in("id", groupIds);
    for (const passage of (passageRows ?? []) as DbPassageRow[]) {
      passages.set(passage.id, passage);
    }
  }

  const scopeAccess = new Map<string, boolean>();
  const items: CloudMistakeItem[] = [];
  const unavailable: UnavailableMistake[] = [];
  const markUnavailable = (summary: CloudMistakeSummary, reason: UnavailableMistake["reason"]) =>
    unavailable.push({ questionId: summary.questionId, reason, misses: summary.misses, lastAnsweredAt: summary.lastAnsweredAt });
  for (const summary of summaries) {
    const question = questions.get(summary.questionId);
    if (!question) continue;
    const exam = parseExamId(question.exam);
    if (!exam) continue;
    if (!question.is_active) {
      markUnavailable(summary, "retired");
      continue;
    }
    if (!question.is_free && !isFreeExam(exam)) {
      const scope = contentScope({ exam, level: question.level });
      let allowed = scopeAccess.get(scope);
      if (allowed === undefined) {
        allowed = await hasAccess({ id: userId }, scope);
        scopeAccess.set(scope, allowed);
      }
      if (!allowed) {
        markUnavailable(summary, "locked");
        continue;
      }
    }
    const passage = question.group_id ? passages.get(question.group_id) : undefined;
    items.push(cloudMistakeItem(question, exam, passage, summary));
  }
  return { items, unavailable };
}
