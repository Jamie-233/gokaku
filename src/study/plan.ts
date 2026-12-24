export const DAILY_MINUTE_OPTIONS = [10, 20, 30, 45] as const;

export type DailyMinutes = (typeof DAILY_MINUTE_OPTIONS)[number];

export type StudyPlanSettings = {
  targetDate: string | null;
  targetDateConfirmed: boolean;
  dailyMinutes: DailyMinutes;
};

export const DEFAULT_PLAN_SETTINGS: StudyPlanSettings = {
  targetDate: null,
  targetDateConfirmed: false,
  dailyMinutes: 20,
};

export type PlanDate =
  | { kind: "none" }
  | { kind: "unconfirmed"; date: string }
  | { kind: "set"; date: string; daysLeft: number }
  | { kind: "ended"; date: string };

export type StudyPlanInput = {
  targetDate: string | null;
  dailyMinutes: DailyMinutes;
  todayIso: string;
  vocabTotal: number;
  vocabMastered: number;
  vocabDue: number;
  grammarTotal: number;
  grammarMastered: number;
  grammarDue: number;
};

export type DailyStudyPlan = {
  pacingDays: number;
  reviewTarget: number;
  newVocabTarget: number;
  newGrammarTarget: number;
  practiceQuestionsTarget: number;
  estimatedDaysToFinishDecks: number;
  vocabRemaining: number;
  grammarRemaining: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_PACING_DAYS = 90;
const FIRST_AUTOMATIC_TARGET_DATE = "2027-03-14";

export function parseIsoDateUtc(iso: string): number | null {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ts = Date.UTC(year, month - 1, day);
  const check = new Date(ts);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }
  return ts;
}

export function jstTodayIso(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

export function addDaysIso(baseIso: string, days: number): string {
  const base = parseIsoDateUtc(baseIso) ?? Date.UTC(2026, 11, 14);
  const next = new Date(base + days * DAY_MS);
  return next.toISOString().slice(0, 10);
}

export function advanceToJstDay(currentMs: number, nowMs: number): number {
  return jstTodayIso(new Date(currentMs)) === jstTodayIso(new Date(nowMs)) ? currentMs : nowMs;
}

export function parsePlanSettings(raw: unknown): StudyPlanSettings | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { targetDate, targetDateConfirmed, dailyMinutes } = raw as Record<string, unknown>;
  const date = typeof targetDate === "string" && parseIsoDateUtc(targetDate) !== null ? targetDate : null;
  return {
    targetDate: date,
    targetDateConfirmed: date !== null && targetDateConfirmed === true,
    dailyMinutes: DAILY_MINUTE_OPTIONS.find((option) => option === dailyMinutes) ?? DEFAULT_PLAN_SETTINGS.dailyMinutes,
  };
}

function couldBeAutomaticTargetDate(date: string, todayIso: string): boolean {
  return date >= FIRST_AUTOMATIC_TARGET_DATE && date <= addDaysIso(todayIso, DEFAULT_PACING_DAYS);
}

export function resolvePlanDate({
  sharedDate,
  settings,
  todayIso,
}: {
  sharedDate: string | null;
  settings: StudyPlanSettings;
  todayIso: string;
}): PlanDate {
  const date = sharedDate ?? settings.targetDate;
  if (!date) return { kind: "none" };
  if (!sharedDate && !settings.targetDateConfirmed && couldBeAutomaticTargetDate(date, todayIso)) {
    return date < todayIso ? { kind: "none" } : { kind: "unconfirmed", date };
  }
  if (date < todayIso) return { kind: "ended", date };
  return { kind: "set", date, daysLeft: Math.round((Date.parse(date) - Date.parse(todayIso)) / DAY_MS) };
}

export function computeDailyStudyPlan(input: StudyPlanInput): DailyStudyPlan {
  const todayTs = parseIsoDateUtc(input.todayIso) ?? Date.UTC(2026, 11, 14);
  const targetTs = (input.targetDate && parseIsoDateUtc(input.targetDate)) || todayTs + DEFAULT_PACING_DAYS * DAY_MS;
  const pacingDays = Math.max(1, Math.ceil((targetTs - todayTs) / DAY_MS));

  const vocabRemaining = Math.max(0, input.vocabTotal - input.vocabMastered);
  const grammarRemaining = Math.max(0, input.grammarTotal - input.grammarMastered);
  const totalDue = Math.max(0, input.vocabDue) + Math.max(0, input.grammarDue);

  const reviewBudgetMinutes = Math.min(Math.floor(input.dailyMinutes * 0.4), Math.ceil(totalDue * 0.5));
  const reviewTarget = totalDue > 0 ? Math.min(totalDue, Math.max(5, Math.floor(reviewBudgetMinutes * 2))) : 0;

  const activeMinutes = Math.max(6, input.dailyMinutes - reviewBudgetMinutes);
  const baseVocab = Math.max(3, Math.round(activeMinutes * 0.45));
  const baseGrammar = Math.max(1, Math.round(activeMinutes * 0.14));
  const practiceQuestionsTarget = Math.max(5, Math.round(activeMinutes * 0.55));

  const pacedVocab = vocabRemaining > 0 ? Math.ceil(vocabRemaining / pacingDays) : 0;
  const pacedGrammar = grammarRemaining > 0 ? Math.ceil(grammarRemaining / pacingDays) : 0;

  const newVocabTarget =
    vocabRemaining === 0 ? 0 : Math.min(vocabRemaining, Math.max(baseVocab, Math.min(25, pacedVocab)));
  const newGrammarTarget =
    grammarRemaining === 0 ? 0 : Math.min(grammarRemaining, Math.max(baseGrammar, Math.min(8, pacedGrammar)));

  const vocabDays = newVocabTarget > 0 ? Math.ceil(vocabRemaining / newVocabTarget) : 0;
  const grammarDays = newGrammarTarget > 0 ? Math.ceil(grammarRemaining / newGrammarTarget) : 0;

  return {
    pacingDays,
    reviewTarget,
    newVocabTarget,
    newGrammarTarget,
    practiceQuestionsTarget,
    estimatedDaysToFinishDecks: Math.max(vocabDays, grammarDays),
    vocabRemaining,
    grammarRemaining,
  };
}
