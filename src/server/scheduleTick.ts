import { jstWeekday, type ScheduleDefault, type ScheduledTask, type TaskKind } from "@/schedule/model";
import { todayInTokyo } from "@/social/dates";
import type { NotifyMode, NotifyResult } from "./scheduleNotify";

export type ScheduleTickPorts = {
  loadDefaults(): Promise<ScheduleDefault[]>;
  createDraftIfMissing(taskDefault: ScheduleDefault, dateYmd: string): Promise<boolean>;
  loadPendingUnnotified(): Promise<ScheduledTask[]>;
  loadApprovedDue(now: Date): Promise<ScheduledTask[]>;
  notify(task: ScheduledTask, taskDefault: ScheduleDefault | null, mode: NotifyMode): Promise<NotifyResult>;
  markNotified(id: string, now: Date): Promise<void>;
};

export type TickFailure = {
  step: "load_tasks" | "create_draft" | "notify";
  kind?: TaskKind;
  taskId?: string;
  error: string;
};

export type TickSummary =
  | { ok: true; created: number; notified: number; reminded: number; unsent: number; failures: TickFailure[] }
  | { ok: false; reason: "unavailable" };

const DEFAULT_LEAD_MINUTES = 120;

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function runTick(ports: ScheduleTickPorts, now: Date): Promise<TickSummary> {
  let defaults: ScheduleDefault[];
  try {
    defaults = await ports.loadDefaults();
  } catch {
    return { ok: false, reason: "unavailable" };
  }

  const defaultsByKind = new Map<TaskKind, ScheduleDefault>(defaults.map((item) => [item.kind, item]));
  const todayJst = todayInTokyo(now);
  const weekdayJst = jstWeekday(todayJst);
  const failures: TickFailure[] = [];
  let created = 0;
  let notified = 0;
  let reminded = 0;
  let unsent = 0;

  for (const taskDefault of defaults) {
    if (!taskDefault.enabled) continue;
    if (taskDefault.weekday !== null && taskDefault.weekday !== weekdayJst) continue;
    try {
      if (await ports.createDraftIfMissing(taskDefault, todayJst)) created += 1;
    } catch (error) {
      failures.push({ step: "create_draft", kind: taskDefault.kind, error: message(error) });
    }
  }

  async function send(task: ScheduledTask, mode: NotifyMode): Promise<boolean> {
    try {
      const result = await ports.notify(task, defaultsByKind.get(task.kind) ?? null, mode);
      if (!result.sent) {
        if (result.reason === "missing_api_key" || result.reason === "missing_recipient") unsent += 1;
        else failures.push({ step: "notify", kind: task.kind, taskId: task.id, error: result.reason });
        return false;
      }
      await ports.markNotified(task.id, now);
      return true;
    } catch (error) {
      failures.push({ step: "notify", kind: task.kind, taskId: task.id, error: message(error) });
      return false;
    }
  }

  let pending: ScheduledTask[] = [];
  try {
    pending = await ports.loadPendingUnnotified();
  } catch (error) {
    failures.push({ step: "load_tasks", error: message(error) });
  }
  for (const task of pending) {
    const leadMinutes = defaultsByKind.get(task.kind)?.notifyBeforeMinutes ?? DEFAULT_LEAD_MINUTES;
    const notifyAtMs = Date.parse(task.scheduledAt) - leadMinutes * 60 * 1000;
    if (Number.isNaN(notifyAtMs) || now.getTime() < notifyAtMs) continue;
    if (await send(task, "review_reminder")) notified += 1;
  }

  let approved: ScheduledTask[] = [];
  try {
    approved = await ports.loadApprovedDue(now);
  } catch (error) {
    failures.push({ step: "load_tasks", error: message(error) });
  }
  for (const task of approved) {
    const notifiedMs = task.notifiedAt ? Date.parse(task.notifiedAt) : Number.NaN;
    if (!Number.isNaN(notifiedMs) && notifiedMs >= Date.parse(task.scheduledAt)) continue;
    if (await send(task, "publish_due")) reminded += 1;
  }

  return { ok: true, created, notified, reminded, unsent, failures };
}
