"use server";

import { createSupabaseServer } from "@/auth/server";
import { parseLevel } from "@/domain/jlpt";
import { dailyTaskToRow, sanitizeDailyTaskRecord, type DailyTaskRecord } from "@/study/dailyTask";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAILY_TASK_COLUMNS =
  "exam, level, task_date, daily_minutes, question_ids, buckets, outcomes, current_index, elapsed_seconds, started_at, completed_at";

type DailyTaskRow = {
  exam: string;
  level: string;
  task_date: string;
  daily_minutes: number;
  question_ids: string[];
  buckets: Record<string, unknown> | null;
  outcomes: Record<string, unknown> | null;
  current_index: number;
  elapsed_seconds: number;
  started_at: string | null;
  completed_at: string | null;
};

async function signedInClient(expectedUserId: unknown) {
  const supabase = await createSupabaseServer();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user && data.user.id === expectedUserId ? { supabase, userId: data.user.id } : null;
}

function rowToRecord(row: DailyTaskRow | null): DailyTaskRecord | null {
  if (!row) return null;
  return sanitizeDailyTaskRecord({
    exam: row.exam,
    level: row.level,
    dateIso: row.task_date,
    dailyMinutes: row.daily_minutes,
    questionIds: row.question_ids,
    buckets: row.buckets ?? {},
    outcomes: row.outcomes ?? {},
    currentIndex: row.current_index,
    elapsedSeconds: row.elapsed_seconds,
    startedAt: row.started_at ? Date.parse(row.started_at) : null,
    completedAt: row.completed_at ? Date.parse(row.completed_at) : null,
  });
}

export async function loadDailyTask(
  levelRaw: unknown,
  dateIsoRaw: unknown,
  userId: unknown,
): Promise<{ ok: boolean; task: DailyTaskRecord | null }> {
  const level = typeof levelRaw === "string" ? parseLevel(levelRaw) : null;
  if (!level || typeof dateIsoRaw !== "string" || !ISO_DATE_PATTERN.test(dateIsoRaw)) {
    return { ok: false, task: null };
  }
  const session = await signedInClient(userId);
  if (!session) return { ok: false, task: null };

  const { data, error } = await session.supabase
    .from("daily_tasks")
    .select(DAILY_TASK_COLUMNS)
    .eq("user_id", session.userId)
    .eq("exam", "jlpt")
    .eq("level", level)
    .eq("task_date", dateIsoRaw)
    .maybeSingle<DailyTaskRow>();

  if (error) return { ok: false, task: null };
  return { ok: true, task: rowToRecord(data) };
}

export async function saveDailyTask(
  rawTask: unknown,
  userId: unknown,
): Promise<{ ok: boolean; task: DailyTaskRecord | null }> {
  const task = sanitizeDailyTaskRecord(rawTask);
  if (!task || !parseLevel(task.level)) return { ok: false, task: null };
  const session = await signedInClient(userId);
  if (!session) return { ok: false, task: null };

  const { data, error } = await session.supabase
    .from("daily_tasks")
    .upsert(dailyTaskToRow(task, session.userId), { onConflict: "user_id,exam,level,task_date" })
    .select(DAILY_TASK_COLUMNS)
    .single<DailyTaskRow>();

  if (error) return { ok: false, task: null };
  return { ok: true, task: rowToRecord(data) };
}
