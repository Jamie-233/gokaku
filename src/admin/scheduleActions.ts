"use server";

import { revalidatePath } from "next/cache";
import { parseLevel } from "@/domain/jlpt";
import {
  isEmailAddress,
  isPlatformForKind,
  isTaskAction,
  isTaskKind,
  isTimeFormat,
  jstDateAndTimeToUtcIso,
  type ScheduleDefault,
  type ScheduledTask,
  type TaskKind,
  type TaskPayload,
} from "@/schedule/model";
import { isAdmin } from "@/server/admin";
import { sendScheduleNotification, type NotifyReason } from "@/server/scheduleNotify";
import {
  generateDraftForKind,
  loadScheduleDefaults,
  loadScheduledTaskById,
  markTaskNotified,
  saveScheduleDefault,
  swapDailyQuestion,
  transitionScheduledTaskStatus,
  updateScheduledTask,
} from "@/server/scheduleStore";
import { parseIsoDate } from "@/social/pick";

const SCHEDULE_PATH = "/admin/schedule";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: "forbidden" | "invalid" | "unavailable" | "not_found" | "not_allowed" | "failed" };

function validPlatforms(kind: TaskKind, platforms: string[]): string[] | null {
  if (!platforms.every((platform) => isPlatformForKind(kind, platform))) return null;
  return [...new Set(platforms)];
}

export async function updateScheduleDefaultAction(input: {
  kind: string;
  enabled: boolean;
  defaultTimeJst: string;
  weekday: number | null;
  notifyBeforeMinutes: number;
  defaultPlatforms: string[];
  notifyEmail: string;
}): Promise<ActionResult<ScheduleDefault>> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  if (!isTaskKind(input.kind)) return { ok: false, reason: "invalid" };
  if (!isTimeFormat(input.defaultTimeJst)) return { ok: false, reason: "invalid" };
  if (input.weekday !== null && (!Number.isInteger(input.weekday) || input.weekday < 0 || input.weekday > 6)) {
    return { ok: false, reason: "invalid" };
  }
  if (!Number.isInteger(input.notifyBeforeMinutes) || input.notifyBeforeMinutes < 0 || input.notifyBeforeMinutes > 1440) {
    return { ok: false, reason: "invalid" };
  }
  const platforms = validPlatforms(input.kind, input.defaultPlatforms);
  if (!platforms) return { ok: false, reason: "invalid" };
  const notifyEmail = input.notifyEmail.trim();
  if (notifyEmail !== "" && !isEmailAddress(notifyEmail)) return { ok: false, reason: "invalid" };

  try {
    const saved = await saveScheduleDefault({
      kind: input.kind,
      enabled: Boolean(input.enabled),
      defaultTimeJst: input.defaultTimeJst,
      weekday: input.weekday,
      notifyBeforeMinutes: input.notifyBeforeMinutes,
      defaultPlatforms: platforms,
      notifyEmail,
    });
    if (!saved) return { ok: false, reason: "unavailable" };
    revalidatePath(SCHEDULE_PATH);
    return { ok: true, data: saved };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export async function generateDraftNowAction(input: {
  kind: string;
}): Promise<ActionResult<{ task: ScheduledTask; created: boolean }>> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  if (!isTaskKind(input.kind)) return { ok: false, reason: "invalid" };

  try {
    const generated = await generateDraftForKind(input.kind);
    if (!generated) return { ok: false, reason: "unavailable" };
    revalidatePath(SCHEDULE_PATH);
    return { ok: true, data: generated };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export async function updateScheduledTaskAction(input: {
  id: string;
  title: string;
  platforms: string[];
  scheduledDateJst: string;
  scheduledTimeJst: string;
  payload: TaskPayload;
  notes: string;
  publishedUrls: Record<string, string>;
}): Promise<ActionResult<ScheduledTask>> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  if (!input.id.trim() || !input.title.trim()) return { ok: false, reason: "invalid" };
  const dateYmd = parseIsoDate(input.scheduledDateJst);
  if (!dateYmd || !isTimeFormat(input.scheduledTimeJst)) return { ok: false, reason: "invalid" };

  try {
    const existing = await loadScheduledTaskById(input.id);
    if (!existing) return { ok: false, reason: "not_found" };
    const platforms = validPlatforms(existing.kind, input.platforms);
    if (!platforms) return { ok: false, reason: "invalid" };
    const scheduledAt = jstDateAndTimeToUtcIso(dateYmd, input.scheduledTimeJst);
    const cleanedUrls: Record<string, string> = {};
    for (const [key, value] of Object.entries(input.publishedUrls)) {
      const trimmed = value.trim();
      if (trimmed) cleanedUrls[key] = trimmed;
    }
    const updated = await updateScheduledTask({
      id: input.id,
      title: input.title.trim(),
      platforms,
      scheduledDate: dateYmd,
      scheduledAt,
      payload: input.payload,
      notes: input.notes,
      publishedUrls: cleanedUrls,
    });
    if (!updated) return { ok: false, reason: "unavailable" };
    revalidatePath(SCHEDULE_PATH);
    return { ok: true, data: updated };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export async function swapDailyQuestionAction(input: {
  id: string;
  level?: string;
}): Promise<ActionResult<ScheduledTask>> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  if (!input.id.trim()) return { ok: false, reason: "invalid" };
  const level = input.level ? (parseLevel(input.level) ?? undefined) : undefined;

  try {
    const swapped = await swapDailyQuestion(input.id, level);
    if (!swapped) return { ok: false, reason: "not_found" };
    revalidatePath(SCHEDULE_PATH);
    return { ok: true, data: swapped };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export async function transitionTaskStatusAction(input: {
  id: string;
  action: string;
}): Promise<ActionResult<ScheduledTask>> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  if (!input.id.trim() || !isTaskAction(input.action)) return { ok: false, reason: "invalid" };

  try {
    const updated = await transitionScheduledTaskStatus(input.id, input.action);
    if (!updated) return { ok: false, reason: "unavailable" };
    if (updated === "not_allowed") return { ok: false, reason: "not_allowed" };
    revalidatePath(SCHEDULE_PATH);
    return { ok: true, data: updated };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export async function sendTaskReminderAction(input: {
  id: string;
}): Promise<
  | { ok: true; notifiedAt: string }
  | { ok: false; reason: "forbidden" | "not_found" | "unavailable" | NotifyReason }
> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  const task = await loadScheduledTaskById(input.id);
  if (!task) return { ok: false, reason: "not_found" };

  const defaults = await loadScheduleDefaults();
  if (!defaults) return { ok: false, reason: "unavailable" };
  const def = defaults.find((item) => item.kind === task.kind) ?? null;

  const mode = task.status === "approved" ? "publish_due" : "review_reminder";
  const result = await sendScheduleNotification(task, def, mode);
  if (!result.sent) return { ok: false, reason: result.reason };

  const now = new Date();
  await markTaskNotified(task.id, now);
  revalidatePath(SCHEDULE_PATH);
  return { ok: true, notifiedAt: now.toISOString() };
}
