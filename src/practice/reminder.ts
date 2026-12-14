import type { ExamId } from "../domain/exams.ts";
import type { LanguageCode } from "../i18n/languages.ts";
import { dailyTarget, daysUntil } from "./plan.ts";

export const DEFAULT_REMINDER_HOUR = 20;
export const FALLBACK_TIMEZONE = "UTC";
export const LAST_REMINDER_HOUR = 22;

export type ReminderCandidate = {
  userId: string;
  exam: ExamId;
  level: string;
  examDate: string;
  reminderHour: number | null;
  timezone: string | null;
  unsubscribeToken: string;
  locale: LanguageCode;
};

export type LocalClock = { date: string; hour: number; dayStart: number };

export type PlanProgress = { total: number; solved: number; today: number };

export function parseTimezone(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 64) return null;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: raw }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

export function localClock(now: number, timezone: string | null): LocalClock {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: parseTimezone(timezone) ?? FALLBACK_TIMEZONE,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(now))
      .map((part) => [part.type, part.value]),
  );
  const [year, month, day, hour] = [parts.year, parts.month, parts.day, parts.hour].map(Number);
  const wallClock = Date.UTC(year, month - 1, day, hour, Number(parts.minute), Number(parts.second));
  const offset = wallClock - Math.floor(now / 1000) * 1000;
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour,
    dayStart: Date.UTC(year, month - 1, day) - offset,
  };
}

export function isReminderDue(candidate: ReminderCandidate, now: number): boolean {
  const clock = localClock(now, candidate.timezone);
  const hour = candidate.reminderHour ?? DEFAULT_REMINDER_HOUR;
  return clock.hour >= hour && clock.hour <= Math.max(hour, LAST_REMINDER_HOUR) && candidate.examDate >= clock.date;
}

export function reminderTarget(candidate: ReminderCandidate, progress: PlanProgress, now: number): number {
  return dailyTarget(progress.total - progress.solved, daysUntil(candidate.examDate, now));
}
