import { cache } from "react";
import type { AttemptSource } from "@/domain/attemptSource";
import { createServiceClient } from "./admin";
import { hasAccess } from "./access";
import { contentScope } from "@/domain/access";
import { isFreeExam, parseExamId, type ExamId } from "@/domain/exams";
import { preAnswerImage, withheldChoices } from "@/content/localImages";
import { nextReviewState, REVIEW_INTERVALS, type ReviewState } from "@/practice/progress";

export type AttemptRow = {
  question_id: string;
  choice: number;
  is_correct: boolean;
  answered_at: string;
};

export type ReviewCheckpointRow = {
  question_id: string;
  stage: number;
  due_at: string;
  misses: number;
  progressed_at: string;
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

export type LocalReviewCheckpointInput = {
  stage: number;
  dueAt: string;
  misses: number;
  progressedAt: string;
};

export type LocalAttemptInput = {
  questionId: string;
  choice: number;
  correct: boolean;
  answeredAt?: string;
  checkpoint?: unknown;
  source?: AttemptSource;
};

type ReplayedMistake = ReviewState & { misses: number };

function attemptTime(row: AttemptRow): number {
  const timestamp = Date.parse(row.answered_at);
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function replayAttempts(rows: readonly AttemptRow[], initial: ReplayedMistake | null = null): ReplayedMistake | null {
  return rows.reduce<ReplayedMistake | null>((current, row) => {
    const next = nextReviewState(current, row.is_correct, attemptTime(row));
    return next && { stage: next.stage, dueAt: next.dueAt, misses: (current?.misses ?? 0) + (row.is_correct ? 0 : 1) };
  }, initial);
}

function checkpointState(row: ReviewCheckpointRow | undefined): ReplayedMistake | null {
  if (!row) return null;
  const dueAt = Date.parse(row.due_at);
  const progressedAt = Date.parse(row.progressed_at);
  if (!Number.isInteger(row.stage) || row.stage < 0 || row.stage >= REVIEW_INTERVALS.length) return null;
  if (!Number.isInteger(row.misses) || row.misses < 1 || !Number.isFinite(dueAt) || !Number.isFinite(progressedAt)) return null;
  return { stage: row.stage, dueAt, misses: row.misses };
}

export function deriveCloudMistakes(rows: readonly AttemptRow[], checkpoints: readonly ReviewCheckpointRow[] = []): CloudMistakeSummary[] {
  const byQuestion = new Map<string, AttemptRow[]>();
  const savedCheckpoints = new Map(checkpoints.map((checkpoint) => [checkpoint.question_id, checkpoint]));
  const questionIds = new Set([...rows.map((row) => row.question_id), ...savedCheckpoints.keys()]);
  const inOrder = [...rows].sort((a, b) => attemptTime(a) - attemptTime(b) || Number(b.is_correct) - Number(a.is_correct));
  for (const row of inOrder) {
    const history = byQuestion.get(row.question_id);
    if (history) history.push(row);
    else byQuestion.set(row.question_id, [row]);
  }
  return [...questionIds]
    .flatMap((questionId) => {
      const checkpoint = savedCheckpoints.get(questionId);
      const progressedAt = checkpoint ? Date.parse(checkpoint.progressed_at) : Number.NEGATIVE_INFINITY;
      const history = (byQuestion.get(questionId) ?? []).filter((row) => attemptTime(row) >= progressedAt);
      const mistake = replayAttempts(history, checkpointState(checkpoint));
      const lastAnsweredAt = history[history.length - 1]?.answered_at ?? checkpoint?.progressed_at;
      return mistake && lastAnsweredAt ? [{ questionId, ...mistake, lastAnsweredAt }] : [];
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

function parseReviewCheckpoint(value: unknown, nowMs: number, answeredAt: string | undefined): LocalReviewCheckpointInput | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const candidate = value as { stage?: unknown; dueAt?: unknown; misses?: unknown; progressedAt?: unknown };
  if (typeof candidate.stage !== "number" || !Number.isInteger(candidate.stage) || candidate.stage < 1 || candidate.stage >= REVIEW_INTERVALS.length) return undefined;
  if (typeof candidate.misses !== "number" || !Number.isInteger(candidate.misses) || candidate.misses < 1 || candidate.misses > 1_000_000) return undefined;
  const dueAt = parseAnsweredAt(candidate.dueAt, nowMs + REVIEW_INTERVALS[candidate.stage]);
  const progressedAt = parseAnsweredAt(candidate.progressedAt, nowMs);
  if (!dueAt || !progressedAt) return undefined;
  const progressedMs = Date.parse(progressedAt);
  if (Date.parse(dueAt) - progressedMs !== REVIEW_INTERVALS[candidate.stage]) return undefined;
  const elapsedMinimum = REVIEW_INTERVALS.slice(0, candidate.stage).reduce((total, interval) => total + interval, 0);
  if (answeredAt && progressedMs - Date.parse(answeredAt) < elapsedMinimum) return undefined;
  return { stage: candidate.stage, dueAt, misses: candidate.misses, progressedAt };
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
  const nowMs = Date.now();
  const rows = entries.flatMap((entry) => {
    const answeredAt = parseAnsweredAt(entry.answeredAt, nowMs);
    const hasInvalidAnsweredAt = entry.answeredAt !== undefined && !answeredAt;
    const checkpoint =
      entry.correct || hasInvalidAnsweredAt
        ? undefined
        : parseReviewCheckpoint(entry.checkpoint, nowMs, answeredAt);
    if (entry.checkpoint && !checkpoint && !answeredAt) return [];
    return [{
      question_id: entry.questionId,
      choice: entry.choice,
      is_correct: entry.correct,
      source: entry.source === "mock" ? "practice" : (entry.source ?? "practice"),
      answered_at: answeredAt ?? null,
      stage: checkpoint?.stage ?? null,
      due_at: checkpoint?.dueAt ?? null,
      misses: checkpoint?.misses ?? null,
      progressed_at: checkpoint?.progressedAt ?? null,
    }];
  });
  if (rows.length === 0) return { synced: 0, ok: true };
  const { data, error } = await service.rpc("merge_guest_progress", { p_user_id: userId, p_entries: rows });
  return error || typeof data !== "number" ? { synced: 0, ok: false } : { synced: data, ok: true };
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

export async function loadReviewCheckpoints(userId: string): Promise<ReviewCheckpointRow[] | null> {
  const service = createServiceClient();
  if (!service) return null;
  const rows: ReviewCheckpointRow[] = [];
  for (;;) {
    const previous = rows.at(-1)?.question_id;
    const query = service
      .from("review_checkpoints")
      .select("question_id, stage, due_at, misses, progressed_at")
      .eq("user_id", userId)
      .order("question_id", { ascending: true })
      .range(0, ATTEMPT_PAGE_SIZE - 1);
    const { data, error } = await (previous ? query.gte("question_id", previous) : query);
    if (!previous && (error?.code === "42P01" || error?.code === "PGRST205")) return [];
    if (error || !data) return null;
    rows.push(...(data as ReviewCheckpointRow[]).filter((row) => row.question_id !== previous));
    if (data.length < ATTEMPT_PAGE_SIZE) return rows;
  }
}

export async function loadCloudMistakes(userId: string, examFilter?: ExamId): Promise<CloudMistakeBook | null> {
  const service = createServiceClient();
  if (!service) return null;

  const { count: questionCount, error: countError } = await service
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("is_active", true);
  if (countError || !questionCount) return null;

  const checkpoints = await loadReviewCheckpoints(userId);
  if (!checkpoints) return null;
  const attempts = await loadAttempts(userId);
  if (!attempts) return null;

  const summaries = deriveCloudMistakes(attempts, checkpoints);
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
