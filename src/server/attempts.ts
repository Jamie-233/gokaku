import { cache } from "react";
import type { AttemptSource } from "@/domain/attemptSource";
import { createServiceClient } from "./admin";
import { hasAccess } from "./access";
import { contentScope } from "@/domain/access";
import { isFreeExam, parseExamId, type ExamId } from "@/domain/exams";
import { preAnswerImage, withheldChoices } from "@/content/localImages";
import { nextReviewState, type ReviewState } from "@/practice/progress";

export type AttemptRow = {
  question_id: string;
  choice: number;
  is_correct: boolean;
  answered_at: string;
};

export type CloudMistakeSummary = {
  questionId: string;
  misses: number;
  stage: number;
  dueAt: number;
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
  stage: number;
  dueAt: number;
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

type ReplayedMistake = ReviewState & { misses: number };

function attemptTime(row: AttemptRow): number {
  const timestamp = Date.parse(row.answered_at);
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function replayAttempts(rows: readonly AttemptRow[]): ReplayedMistake | null {
  return rows.reduce<ReplayedMistake | null>((current, row) => {
    const next = nextReviewState(current, row.is_correct, attemptTime(row));
    return next && { stage: next.stage, dueAt: next.dueAt, misses: (current?.misses ?? 0) + (row.is_correct ? 0 : 1) };
  }, null);
}

export function deriveCloudMistakes(rows: readonly AttemptRow[]): CloudMistakeSummary[] {
  const byQuestion = new Map<string, AttemptRow[]>();
  const inOrder = [...rows].sort((a, b) => attemptTime(a) - attemptTime(b) || Number(b.is_correct) - Number(a.is_correct));
  for (const row of inOrder) {
    const history = byQuestion.get(row.question_id);
    if (history) history.push(row);
    else byQuestion.set(row.question_id, [row]);
  }
  return [...byQuestion.entries()]
    .flatMap(([questionId, history]) => {
      const mistake = replayAttempts(history);
      return mistake ? [{ questionId, ...mistake, lastAnsweredAt: history[history.length - 1].answered_at }] : [];
    })
    .sort((a, b) => a.dueAt - b.dueAt || a.questionId.localeCompare(b.questionId));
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
  service: Service,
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
    stage: summary.stage,
    dueAt: summary.dueAt,
    lastAnsweredAt: summary.lastAnsweredAt,
  };
}

type Service = NonNullable<ReturnType<typeof createServiceClient>>;

const ATTEMPT_PAGE_SIZE = 1000;
const LOOKUP_BATCH_SIZE = 200;

export const loadAttempts = cache(async (userId: string): Promise<AttemptRow[] | null> => {
  const service = createServiceClient();
  if (!service) return null;
  const rows: AttemptRow[] = [];
  for (let from = 0; ; from += ATTEMPT_PAGE_SIZE) {
    const { data, error } = await service
      .from("attempts")
      .select("question_id, choice, is_correct, answered_at")
      .eq("user_id", userId)
      .order("id", { ascending: true })
      .range(from, from + ATTEMPT_PAGE_SIZE - 1);
    if (error || !data) return null;
    rows.push(...(data as AttemptRow[]));
    if (data.length < ATTEMPT_PAGE_SIZE) return rows;
  }
});

function batches(ids: readonly string[]): string[][] {
  return Array.from({ length: Math.ceil(ids.length / LOOKUP_BATCH_SIZE) }, (_, index) =>
    ids.slice(index * LOOKUP_BATCH_SIZE, (index + 1) * LOOKUP_BATCH_SIZE),
  );
}

async function loadMistakeQuestions(service: Service, ids: readonly string[], exam?: ExamId): Promise<DbQuestionRow[] | null> {
  const results = await Promise.all(
    batches(ids).map((batch) => {
      const query = service
        .from("questions")
        .select("id, exam, level, section, question_type, group_id, stem, choices, audio_id, image_id, is_free, is_active")
        .in("id", batch);
      return exam ? query.eq("exam", exam) : query;
    }),
  );
  return results.some(({ data, error }) => error || !data) ? null : results.flatMap(({ data }) => data as DbQuestionRow[]);
}

async function loadMistakePassages(service: Service, ids: readonly string[]): Promise<Map<string, DbPassageRow>> {
  const results = await Promise.all(batches(ids).map((batch) => service.from("passages").select("id, body, audio_id").in("id", batch)));
  return new Map(results.flatMap(({ data }) => (data ?? []) as DbPassageRow[]).map((passage) => [passage.id, passage]));
}

export async function loadCloudMistakes(userId: string, examFilter?: ExamId): Promise<CloudMistakeBook | null> {
  const service = createServiceClient();
  if (!service) return null;

  const { count: questionCount, error: countError } = await service
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("is_active", true);
  if (countError || !questionCount) return null;

  const attempts = await loadAttempts(userId);
  if (!attempts) return null;

  const summaries = deriveCloudMistakes(attempts);
  if (summaries.length === 0) return { items: [], unavailable: [] };

  const questionRows = await loadMistakeQuestions(service, summaries.map((item) => item.questionId), examFilter);
  if (!questionRows) return null;

  const questions = new Map(questionRows.map((row) => [row.id, row]));
  const groupIds = [...new Set(questionRows.filter((row) => row.is_active).map((row) => row.group_id).filter((id): id is string => Boolean(id)))];
  const passages = await loadMistakePassages(service, groupIds);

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
