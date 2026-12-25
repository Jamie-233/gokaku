import type { Level } from "@/domain/jlpt";
import { settleLocalRecords } from "@/practice/localRecords";
import { loadDailyTask, saveDailyTask } from "@/server/dailyTaskActions";
import { completeDailyTask, mergeDailyTaskRecord, type DailyTaskRecord } from "./dailyTask";
import { readDailyTaskLocal, writeDailyTaskLocal } from "./useStudySrs";

export type DailyTaskContext = {
  userId: string | null;
  onCompleted: (completed: DailyTaskRecord) => void;
};

function storeDailyTask(
  merged: DailyTaskRecord,
  { userId, onCompleted }: DailyTaskContext,
  isOffered?: (id: string) => boolean,
): DailyTaskRecord {
  const settled = completeDailyTask(merged, Date.now(), isOffered);
  writeDailyTaskLocal(settled, userId);
  if (settled !== merged) onCompleted(settled);
  return settled;
}

async function pushDailyTask(record: DailyTaskRecord, context: DailyTaskContext): Promise<void> {
  if (!context.userId) return;
  const { task } = await saveDailyTask(record, context.userId);
  if (!task) return;
  const merged = mergeDailyTaskRecord(readDailyTaskLocal(task.level, task.dateIso, context.userId), task) ?? task;
  const settled = storeDailyTask(merged, context);
  if (settled !== merged) await pushDailyTask(settled, context);
}

export function recordDailyTask(
  next: DailyTaskRecord,
  context: DailyTaskContext,
  isOffered?: (id: string) => boolean,
): DailyTaskRecord {
  const stored = readDailyTaskLocal(next.level, next.dateIso, context.userId);
  const settled = storeDailyTask(mergeDailyTaskRecord(next, stored) ?? next, context, isOffered);
  void pushDailyTask(settled, context).catch(() => undefined);
  return settled;
}

export async function pullDailyTask(level: Level, dateIso: string, context: DailyTaskContext): Promise<void> {
  if (!context.userId) return;
  settleLocalRecords();
  const { ok, task } = await loadDailyTask(level, dateIso, context.userId);
  if (!ok) return;
  const merged = mergeDailyTaskRecord(readDailyTaskLocal(level, dateIso, context.userId), task);
  if (!merged) return;
  const settled = storeDailyTask(merged, context);
  if (JSON.stringify(settled) !== JSON.stringify(task)) await pushDailyTask(settled, context);
}
