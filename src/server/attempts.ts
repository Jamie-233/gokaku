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

const MAX_SYNC_BATCH = 200;

export async function mergeLocalAttempts(userId: string, entries: readonly LocalAttemptInput[]): Promise<{ synced: number; ok: boolean }> {
  const service = createServiceClient();
  if (!service || entries.length === 0) return { synced: 0, ok: Boolean(service) };
  const bounded = entries.slice(0, MAX_SYNC_BATCH);
  const questionIds = [...new Set(bounded.map((entry) => entry.questionId))];

  const [{ data: existingQuestions }, { data: existingAttempts }] = await Promise.all([
    service.from("questions").select("id").in("id", questionIds),
    service.from("attempts").select("question_id").eq("user_id", userId).in("question_id", questionIds),
  ]);

  const validIds = new Set((existingQuestions ?? []).map((row) => String(row.id)));
  const alreadyRecorded = new Set((existingAttempts ?? []).map((row) => String(row.question_id)));

  const seen = new Set<string>();
  const toInsert: { user_id: string; question_id: string; choice: number; is_correct: boolean; source: AttemptSource; answered_at?: string }[] = [];

  for (const entry of bounded) {
    if (!validIds.has(entry.questionId) || alreadyRecorded.has(entry.questionId) || seen.has(entry.questionId)) continue;
    seen.add(entry.questionId);
    const row: { user_id: string; question_id: string; choice: number; is_correct: boolean; source: AttemptSource; answered_at?: string } = {
      user_id: userId,
      question_id: entry.questionId,
      choice: entry.choice,
      is_correct: entry.correct,
      source: entry.source ?? "practice",
    };
    if (entry.answeredAt && !Number.isNaN(Date.parse(entry.answeredAt))) {
      row.answered_at = entry.answeredAt;
    }
    toInsert.push(row);
  }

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
