import type { ExamId } from "../domain/exams.ts";
import { parseIsoDate } from "../social/dates.ts";
import { X_LIMIT, xLength } from "../social/xLength.ts";

export const TASK_KINDS = ["daily_question", "ai_mention_check", "seo_index_check"] as const;

export type TaskKind = (typeof TASK_KINDS)[number];

export const TASK_STATUSES = ["pending_review", "approved", "published", "skipped"] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_ACTIONS = ["approve", "mark_published", "skip", "reopen"] as const;

export type TaskAction = (typeof TASK_ACTIONS)[number];

export const TASK_TRANSITIONS: Record<TaskAction, { from: readonly TaskStatus[]; to: TaskStatus }> = {
  approve: { from: ["pending_review"], to: "approved" },
  mark_published: { from: ["pending_review", "approved"], to: "published" },
  skip: { from: ["pending_review", "approved"], to: "skipped" },
  reopen: { from: ["approved", "published", "skipped"], to: "pending_review" },
};

export function isTaskAction(value: string): value is TaskAction {
  return (TASK_ACTIONS as readonly string[]).includes(value);
}

export function canTransition(from: TaskStatus, action: TaskAction): boolean {
  return TASK_TRANSITIONS[action].from.includes(from);
}

export function availableActions(status: TaskStatus): TaskAction[] {
  return TASK_ACTIONS.filter((action) => canTransition(status, action));
}

export type TaskPurpose = "publish" | "monitor";

export const TASK_PURPOSE: Record<TaskKind, TaskPurpose> = {
  daily_question: "publish",
  ai_mention_check: "monitor",
  seo_index_check: "monitor",
};

export const SCHEDULE_PLATFORMS = [
  "x",
  "xiaohongshu",
  "instagram",
  "youtube_shorts",
  "tiktok",
  "instagram_reels",
  "chatgpt",
  "perplexity",
  "gemini",
  "google_ai",
  "gsc",
  "bing",
] as const;

export type SchedulePlatform = (typeof SCHEDULE_PLATFORMS)[number];

export function isSchedulePlatform(value: string): value is SchedulePlatform {
  return (SCHEDULE_PLATFORMS as readonly string[]).includes(value);
}

export const PLATFORMS_BY_KIND: Record<TaskKind, readonly SchedulePlatform[]> = {
  daily_question: ["x", "xiaohongshu", "instagram", "youtube_shorts", "tiktok", "instagram_reels"],
  ai_mention_check: ["chatgpt", "perplexity", "gemini", "google_ai"],
  seo_index_check: ["gsc", "bing"],
};

export const XIAOHONGSHU_TITLE_LIMIT = 20;

export type ScheduleDefault = {
  kind: TaskKind;
  enabled: boolean;
  defaultTimeJst: string;
  weekday: number | null;
  notifyBeforeMinutes: number;
  defaultPlatforms: string[];
  notifyEmail: string;
  updatedAt: string;
};

export type PlatformContentBlock = {
  platform: string;
  label: string;
  text: string;
  phase?: "post" | "answer";
  language?: string;
};

export type ChecklistItem = {
  id: string;
  label: string;
  done: boolean;
  value?: string;
};

export type TaskPayload = {
  exam?: ExamId;
  level?: string;
  questionType?: string;
  blocks: PlatformContentBlock[];
  checklist?: ChecklistItem[];
};

export type ScheduledTask = {
  id: string;
  kind: TaskKind;
  scheduledDate: string;
  scheduledAt: string;
  status: TaskStatus;
  title: string;
  platforms: string[];
  questionId: string | null;
  payload: TaskPayload;
  notes: string;
  publishedUrls: Record<string, string>;
  notifiedAt: string | null;
  approvedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ComplianceMessageKey = "xTooLong" | "xhsTitleTooLong" | "xhsExternalLink" | "postAnswerLeak";

export type ComplianceIssue = {
  platform: string;
  severity: "error" | "warning";
  messageKey: ComplianceMessageKey;
  params?: Record<string, string | number>;
};

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EXTERNAL_LINK_PATTERN = /https?:\/\/|gokaku\.me/i;
const ANSWER_LEAK_PATTERN = /Answer:|正解：|答案是|Đáp án là/;

export function isTaskKind(value: string): value is TaskKind {
  return (TASK_KINDS as readonly string[]).includes(value);
}

export function isTaskStatus(value: string): value is TaskStatus {
  return (TASK_STATUSES as readonly string[]).includes(value);
}

export function isEmailAddress(value: string): boolean {
  return value.length <= 254 && EMAIL_PATTERN.test(value);
}

export function isPlatformForKind(kind: TaskKind, platform: string): boolean {
  return (PLATFORMS_BY_KIND[kind] as readonly string[]).includes(platform);
}

export function isTimeFormat(value: string): boolean {
  return TIME_PATTERN.test(value);
}

export function jstDateAndTimeToUtcIso(dateYmd: string, timeHm: string): string {
  if (!parseIsoDate(dateYmd)) throw new Error(`Invalid JST date: ${dateYmd}`);
  if (!isTimeFormat(timeHm)) throw new Error(`Invalid JST time: ${timeHm}`);
  const ms = Date.parse(`${dateYmd}T${timeHm}:00+09:00`);
  if (Number.isNaN(ms)) throw new Error(`Invalid JST datetime: ${dateYmd} ${timeHm}`);
  return new Date(ms).toISOString();
}

export function utcIsoToJstParts(iso: string): { date: string; time: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid ISO timestamp: ${iso}`);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const hour = pick("hour") === "24" ? "00" : pick("hour");
  return {
    date: `${pick("year")}-${pick("month")}-${pick("day")}`,
    time: `${hour}:${pick("minute")}`,
  };
}

export function jstWeekday(dateYmd: string): number {
  if (!parseIsoDate(dateYmd)) throw new Error(`Invalid JST date: ${dateYmd}`);
  return new Date(`${dateYmd}T00:00:00Z`).getUTCDay();
}

function isXiaohongshuTitleBlock(block: PlatformContentBlock): boolean {
  const normalized = block.label.trim().toLowerCase();
  return block.label.includes("标题") || normalized === "title" || normalized.includes("title");
}

export function validateTaskCompliance(task: Pick<ScheduledTask, "kind" | "platforms" | "payload">): ComplianceIssue[] {
  if (task.kind !== "daily_question") return [];
  const activePlatforms = task.platforms.length > 0 ? new Set(task.platforms) : null;
  const issues: ComplianceIssue[] = [];

  for (const block of task.payload.blocks) {
    if (activePlatforms && !activePlatforms.has(block.platform)) continue;

    if (block.platform === "x") {
      const count = xLength(block.text);
      if (count > X_LIMIT) {
        issues.push({
          platform: "x",
          severity: "error",
          messageKey: "xTooLong",
          params: { count, limit: X_LIMIT, label: block.label },
        });
      }
    }

    if (block.platform === "xiaohongshu") {
      if (isXiaohongshuTitleBlock(block)) {
        const count = [...block.text.trim()].length;
        if (count > XIAOHONGSHU_TITLE_LIMIT) {
          issues.push({
            platform: "xiaohongshu",
            severity: "error",
            messageKey: "xhsTitleTooLong",
            params: { count, limit: XIAOHONGSHU_TITLE_LIMIT },
          });
        }
      }
      if (EXTERNAL_LINK_PATTERN.test(block.text)) {
        issues.push({
          platform: "xiaohongshu",
          severity: "error",
          messageKey: "xhsExternalLink",
          params: { label: block.label },
        });
      }
    }

    if (block.phase === "post" && ANSWER_LEAK_PATTERN.test(block.text)) {
      issues.push({
        platform: block.platform,
        severity: "warning",
        messageKey: "postAnswerLeak",
        params: { label: block.label },
      });
    }
  }

  return issues;
}

export function isOverdueUnconfirmed(task: Pick<ScheduledTask, "status" | "scheduledAt">, now: Date = new Date()): boolean {
  if (task.status !== "pending_review") return false;
  const scheduledMs = Date.parse(task.scheduledAt);
  if (Number.isNaN(scheduledMs)) return false;
  return scheduledMs <= now.getTime();
}
