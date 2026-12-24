import { ATTEMPT_SOURCES, parseAttemptSource, type AttemptSource } from "@/domain/attemptSource";
import { parseContentId } from "@/domain/exams";
import type { MockMode } from "@/domain/mockMode";
import { languageOfPath } from "@/i18n/languages";

export const GROWTH_WEEKS = 8;
export const HABIT_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const HABIT_WINDOW_MS = 7 * DAY_MS;

export type SignupRow = { user_id: string; created_at: string; locale?: string | null };
export type AttemptRow = { user_id: string; answered_at: string; source?: AttemptSource | null; question_id?: string };
export type MockSubmissionRow = { user_id: string; mode: MockMode | null };
export type PurchaseRow = { user_id: string };

export type GrowthInput = {
  signups: readonly SignupRow[];
  attempts: readonly AttemptRow[];
  mockSubmissions: readonly MockSubmissionRow[];
  purchases: readonly PurchaseRow[];
};

export const FUNNEL_STAGES = ["signups", "activated", "habit", "measured", "measuredStudy", "measuredExam", "converted"] as const;

export type FunnelStage = (typeof FUNNEL_STAGES)[number];
export type StageCounts = Record<FunnelStage, number>;
export type CohortWeek = { weekStart: string; counts: StageCounts };
export type GrowthFunnel = { weeks: CohortWeek[]; total: StageCounts };
export type OmikujiMetrics = {
  startedUserDays: number;
  completedUserDays: number;
  completionRatePercent: number;
  sourceCounts: Record<AttemptSource, number>;
};

function jstDay(timestamp: number): number {
  return Math.floor((timestamp + JST_OFFSET_MS) / DAY_MS);
}

function dayKey(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

function weekStartDay(timestamp: number): number {
  const day = jstDay(timestamp);
  const mondayOffset = (new Date(day * DAY_MS).getUTCDay() + 6) % 7;
  return day - mondayOffset;
}

export function jstWeekStart(timestamp: string): string {
  return dayKey(weekStartDay(Date.parse(timestamp)));
}

export function cohortWeeks(now: Date, count: number = GROWTH_WEEKS): string[] {
  const current = weekStartDay(now.getTime());
  return Array.from({ length: count }, (_, index) => dayKey(current - (count - 1 - index) * 7));
}

export function cohortStart(now: Date, count: number = GROWTH_WEEKS): string {
  return new Date((weekStartDay(now.getTime()) - (count - 1) * 7) * DAY_MS - JST_OFFSET_MS).toISOString();
}

export function formedHabit(answeredAt: readonly number[]): boolean {
  if (answeredAt.length === 0) return false;
  const first = answeredAt.reduce((earliest, time) => Math.min(earliest, time));
  const days = new Set(answeredAt.filter((time) => time < first + HABIT_WINDOW_MS).map(jstDay));
  return days.size >= HABIT_DAYS;
}

function emptyCounts(): StageCounts {
  return Object.fromEntries(FUNNEL_STAGES.map((stage) => [stage, 0])) as StageCounts;
}

function groupBy<T extends { user_id: string }>(rows: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.user_id);
    if (group) group.push(row);
    else groups.set(row.user_id, [row]);
  }
  return groups;
}

export type AttributionRow = { user_id: string; source: string; medium: string | null; country: string | null; landing_path?: string | null };
export type SegmentRow = { segment: string; counts: StageCounts };
export type SegmentKind = "channel" | "country" | "locale" | "level";

type UserActivity = {
  attempts: Map<string, AttemptRow[]>;
  mocks: Map<string, MockSubmissionRow[]>;
  buyers: Set<string>;
};

function activityOf(input: GrowthInput): UserActivity {
  return {
    attempts: groupBy(input.attempts),
    mocks: groupBy(input.mockSubmissions),
    buyers: new Set(input.purchases.map((row) => row.user_id)),
  };
}

function reachedStages(userId: string, activity: UserActivity): Record<FunnelStage, boolean> {
  const answeredAt = (activity.attempts.get(userId) ?? []).map((row) => Date.parse(row.answered_at));
  const modes = new Set((activity.mocks.get(userId) ?? []).map((row) => row.mode));
  return {
    signups: true,
    activated: answeredAt.length > 0,
    habit: formedHabit(answeredAt),
    measured: modes.size > 0,
    measuredStudy: modes.has("study"),
    measuredExam: modes.has("exam"),
    converted: activity.buyers.has(userId),
  };
}

function addReached(counts: StageCounts, reached: Record<FunnelStage, boolean>): void {
  for (const stage of FUNNEL_STAGES) if (reached[stage]) counts[stage] += 1;
}

export function buildGrowthFunnel(input: GrowthInput, now: Date, count: number = GROWTH_WEEKS): GrowthFunnel {
  const weeks = cohortWeeks(now, count).map((weekStart) => ({ weekStart, counts: emptyCounts() }));
  const byWeek = new Map(weeks.map((week) => [week.weekStart, week.counts]));
  const activity = activityOf(input);
  const total = emptyCounts();

  for (const user of input.signups) {
    const counts = byWeek.get(jstWeekStart(user.created_at));
    if (!counts) continue;
    const reached = reachedStages(user.user_id, activity);
    addReached(counts, reached);
    addReached(total, reached);
  }

  return { weeks, total };
}

export function channelLabel(row: Pick<AttributionRow, "source" | "medium"> | undefined): string {
  if (!row) return "unknown";
  return row.medium ? `${row.source} / ${row.medium}` : row.source;
}

export function withLandingLocale(signups: readonly SignupRow[], attributions: readonly AttributionRow[]): SignupRow[] {
  const landings = new Map(attributions.map((row) => [row.user_id, row.landing_path]));
  return signups.map((user) => {
    const landing = landings.get(user.user_id);
    return user.locale || !landing ? user : { ...user, locale: languageOfPath(landing) };
  });
}

export function mainLevel(attempts: readonly AttemptRow[]): string | null {
  const counts = new Map<string, number>();
  for (const row of attempts) {
    const content = row.question_id ? parseContentId(row.question_id) : null;
    if (!content) continue;
    const label = content.level === "all" ? content.exam.toUpperCase() : `${content.exam} ${content.level}`.toUpperCase();
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
}

function segmentLabel(kind: SegmentKind, user: SignupRow, row: AttributionRow | undefined, activity: UserActivity): string {
  if (kind === "channel") return channelLabel(row);
  if (kind === "country") return row?.country ?? "unknown";
  if (kind === "locale") return user.locale ?? "unknown";
  return mainLevel(activity.attempts.get(user.user_id) ?? []) ?? "none";
}

export function buildSegmentFunnel(input: GrowthInput, attributions: readonly AttributionRow[], kind: SegmentKind): SegmentRow[] {
  const activity = activityOf(input);
  const byUser = new Map(attributions.map((row) => [row.user_id, row]));
  const segments = new Map<string, StageCounts>();

  for (const user of input.signups) {
    const segment = segmentLabel(kind, user, byUser.get(user.user_id), activity);
    const counts = segments.get(segment) ?? emptyCounts();
    segments.set(segment, counts);
    addReached(counts, reachedStages(user.user_id, activity));
  }

  return [...segments.entries()]
    .map(([segment, counts]) => ({ segment, counts }))
    .sort((a, b) => b.counts.converted - a.counts.converted || b.counts.signups - a.counts.signups || a.segment.localeCompare(b.segment));
}

export const RETENTION_DAYS = [1, 7, 30] as const;
export const RETENTION_GROUPS = ["all", "n2", "n2ZhVi"] as const;
const FOCUS_LEVEL = "JLPT N2";
const FOCUS_LOCALES = ["zh", "vi"];

export type RetentionGroup = (typeof RETENTION_GROUPS)[number];
export type RetentionCell = { day: number; eligible: number; returned: number };
export type RetentionRow = { group: RetentionGroup; cells: RetentionCell[] };

function inRetentionGroup(group: RetentionGroup, user: SignupRow, attempts: readonly AttemptRow[]): boolean {
  if (group === "all") return true;
  if (mainLevel(attempts) !== FOCUS_LEVEL) return false;
  return group === "n2" || FOCUS_LOCALES.includes(user.locale ?? "");
}

export function buildRetention(input: Pick<GrowthInput, "signups" | "attempts">, now: Date): RetentionRow[] {
  const byUser = groupBy(input.attempts);
  const today = jstDay(now.getTime());
  return RETENTION_GROUPS.map((group) => {
    const cells = RETENTION_DAYS.map((day) => ({ day, eligible: 0, returned: 0 }));
    for (const user of input.signups) {
      const attempts = byUser.get(user.user_id) ?? [];
      if (attempts.length === 0 || !inRetentionGroup(group, user, attempts)) continue;
      const days = new Set(attempts.map((row) => jstDay(Date.parse(row.answered_at))));
      const first = Math.min(...days);
      for (const cell of cells) {
        if (first + cell.day >= today) continue;
        cell.eligible += 1;
        if (days.has(first + cell.day)) cell.returned += 1;
      }
    }
    return { group, cells };
  });
}

export function buildOmikujiMetrics(attempts: readonly AttemptRow[], minCompleted: number = 5): OmikujiMetrics {
  const sourceCounts = Object.fromEntries(ATTEMPT_SOURCES.map((source) => [source, 0])) as Record<AttemptSource, number>;
  const omikujiByUserDay = new Map<string, number>();

  for (const row of attempts) {
    const source = parseAttemptSource(row.source) ?? "practice";
    sourceCounts[source] += 1;
    if (source !== "omikuji") continue;
    const timestamp = Date.parse(row.answered_at);
    if (Number.isNaN(timestamp)) continue;
    const key = `${row.user_id}:${jstDay(timestamp)}`;
    omikujiByUserDay.set(key, (omikujiByUserDay.get(key) ?? 0) + 1);
  }

  const startedUserDays = omikujiByUserDay.size;
  let completedUserDays = 0;
  for (const count of omikujiByUserDay.values()) {
    if (count >= minCompleted) completedUserDays += 1;
  }

  return {
    startedUserDays,
    completedUserDays,
    completionRatePercent: startedUserDays > 0 ? Math.round((completedUserDays / startedUserDays) * 100) : 0,
    sourceCounts,
  };
}
