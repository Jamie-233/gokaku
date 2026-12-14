import { daysUntil } from "@/practice/plan";
import { isReminderDue, localClock, reminderTarget, type PlanProgress, type ReminderCandidate } from "@/practice/reminder";
import type { EmailMessage, EmailResult } from "./email";
import { reminderEmail } from "./reminderEmail";

export const REMINDERS_SETTING_KEY = "study_reminders";

export type ReminderStore = {
  remindersEnabled(): Promise<boolean>;
  listCandidates(): Promise<ReminderCandidate[]>;
  progress(candidate: ReminderCandidate, since: number): Promise<PlanProgress | null>;
  claim(userId: string, sentOn: string): Promise<boolean>;
  release(userId: string, sentOn: string): Promise<void>;
  recipient(userId: string): Promise<string | null>;
};

export type ReminderSummary = {
  ok: true;
  enabled: boolean;
  due: number;
  sent: number;
  reachedTarget: number;
  failures: number;
};

export function parseRemindersSetting(value: unknown): boolean {
  return typeof value === "object" && value !== null && (value as { enabled?: unknown }).enabled === true;
}

export async function runStudyReminders(
  store: ReminderStore,
  send: (message: EmailMessage) => Promise<EmailResult>,
  now: number,
): Promise<ReminderSummary> {
  const summary: ReminderSummary = { ok: true, enabled: false, due: 0, sent: 0, reachedTarget: 0, failures: 0 };
  if (!(await store.remindersEnabled())) return summary;
  summary.enabled = true;
  const due = (await store.listCandidates()).filter((candidate) => isReminderDue(candidate, now));
  summary.due = due.length;
  for (const candidate of due) {
    const clock = localClock(now, candidate.timezone);
    const progress = await store.progress(candidate, clock.dayStart);
    if (!progress) {
      summary.failures += 1;
      continue;
    }
    const target = reminderTarget(candidate, progress, now);
    if (progress.today >= target) {
      summary.reachedTarget += 1;
      continue;
    }
    if (!(await store.claim(candidate.userId, clock.date))) continue;
    const to = await store.recipient(candidate.userId);
    const result = to
      ? await send(reminderEmail(to, candidate, { target, done: progress.today, daysLeft: daysUntil(candidate.examDate, now) }))
      : null;
    if (result?.sent) {
      summary.sent += 1;
      continue;
    }
    summary.failures += 1;
    await store.release(candidate.userId, clock.date);
  }
  return summary;
}
