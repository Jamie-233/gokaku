"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { Level } from "@/domain/jlpt";
import { loadStudySrsCards, saveStudySrsCard, syncLocalStudySrs } from "@/server/studyActions";
import {
  mergeDailyTaskRecord,
  sanitizeDailyTaskRecord,
  type DailyTaskRecord,
} from "./dailyTask";
import {
  normalizeDiagnosticResult,
  type DiagnosticDraft,
  type DiagnosticPretest,
  type DiagnosticResult,
} from "./diagnostic";
import { defaultTargetDate, type DailyMinutes, type StudyPlanSettings } from "./plan";
import {
  diffUnsyncedSrs,
  gradeSrsCard,
  mergeSrsMaps,
  studyStatusFromSrs,
  type SrsMap,
  type SrsRating,
} from "./srs";

const SRS_STORAGE_KEYS = {
  vocab: "gokaku:study:srs:vocab",
  grammar: "gokaku:study:srs:grammar",
} as const;

const PLAN_STORAGE_PREFIX = "gokaku:study:plan:";
const DIAGNOSTIC_STORAGE_PREFIX = "gokaku:study:diagnostic:";
const SRS_CHANGE_EVENT = "gokaku:study-srs-change";
const PLAN_CHANGE_EVENT = "gokaku:study-plan-change";
const DIAGNOSTIC_CHANGE_EVENT = "gokaku:study-diagnostic-change";

const EMPTY_SRS: SrsMap = {};

const srsCache: Record<"vocab" | "grammar", { raw: string | null; parsed: SrsMap }> = {
  vocab: { raw: null, parsed: EMPTY_SRS },
  grammar: { raw: null, parsed: EMPTY_SRS },
};

const srsCloudSynced = {
  vocab: false,
  grammar: false,
};

const planCache = new Map<string, { raw: string | null; parsed: StudyPlanSettings | null }>();
const diagnosticCache = new Map<string, { raw: string | null; parsed: DiagnosticResult | null }>();

function readSrsLocal(kind: "vocab" | "grammar"): SrsMap {
  if (typeof window === "undefined") return EMPTY_SRS;
  const raw = window.localStorage.getItem(SRS_STORAGE_KEYS[kind]);
  if (raw !== srsCache[kind].raw) {
    srsCache[kind].raw = raw;
    try {
      srsCache[kind].parsed = raw ? (JSON.parse(raw) as SrsMap) : EMPTY_SRS;
    } catch {
      srsCache[kind].parsed = EMPTY_SRS;
    }
  }
  return srsCache[kind].parsed;
}

function writeSrsLocal(kind: "vocab" | "grammar", map: SrsMap) {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(map);
    window.localStorage.setItem(SRS_STORAGE_KEYS[kind], serialized);
    srsCache[kind].raw = serialized;
    srsCache[kind].parsed = map;
    window.dispatchEvent(new Event(SRS_CHANGE_EVENT));
  } catch {
    return;
  }
}

function subscribeSrs(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === SRS_STORAGE_KEYS.vocab || event.key === SRS_STORAGE_KEYS.grammar) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(SRS_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(SRS_CHANGE_EVENT, onChange);
  };
}

export function useStudySrs(
  kind: "vocab" | "grammar",
  signedIn = false,
): [SrsMap, (id: string, rating: SrsRating) => ReturnType<typeof gradeSrsCard>] {
  const srs = useSyncExternalStore(
    subscribeSrs,
    () => readSrsLocal(kind),
    () => EMPTY_SRS,
  );

  useEffect(() => {
    if (!signedIn || srsCloudSynced[kind]) return;
    srsCloudSynced[kind] = true;
    let active = true;
    void loadStudySrsCards(kind).then((result) => {
      if (!active || !result.ok) return;
      const local = readSrsLocal(kind);
      const merged = mergeSrsMaps(local, result.cards);
      if (Object.keys(merged).length > 0) {
        writeSrsLocal(kind, merged);
      }
      const unsynced = diffUnsyncedSrs(merged, result.cards);
      if (unsynced.length > 0) {
        void syncLocalStudySrs(
          unsynced.map((entry) => ({
            itemType: kind,
            itemId: entry.id,
            card: entry.card,
          })),
        );
      }
    });
    return () => {
      active = false;
    };
  }, [kind, signedIn]);

  const review = useCallback(
    (id: string, rating: SrsRating) => {
      const current = readSrsLocal(kind);
      const nextCard = gradeSrsCard(current[id], rating, Date.now());
      writeSrsLocal(kind, { ...current, [id]: nextCard });
      if (signedIn) {
        void saveStudySrsCard(kind, id, nextCard, studyStatusFromSrs(nextCard, rating));
      }
      return nextCard;
    },
    [kind, signedIn],
  );

  return [srs, review];
}

function planKey(level: Level): string {
  return `${PLAN_STORAGE_PREFIX}${level}`;
}

function readPlanLocal(level: Level): StudyPlanSettings | null {
  if (typeof window === "undefined") return null;
  const key = planKey(level);
  const raw = window.localStorage.getItem(key);
  const existing = planCache.get(key);
  if (!existing || existing.raw !== raw) {
    let parsed: StudyPlanSettings | null = null;
    try {
      parsed = raw ? (JSON.parse(raw) as StudyPlanSettings) : null;
    } catch {
      parsed = null;
    }
    planCache.set(key, { raw, parsed });
    return parsed;
  }
  return existing.parsed;
}

function writePlanLocal(level: Level, settings: StudyPlanSettings) {
  if (typeof window === "undefined") return;
  const key = planKey(level);
  try {
    const serialized = JSON.stringify(settings);
    window.localStorage.setItem(key, serialized);
    planCache.set(key, { raw: serialized, parsed: settings });
    window.dispatchEvent(new Event(PLAN_CHANGE_EVENT));
  } catch {
    return;
  }
}

function subscribePlan(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(PLAN_STORAGE_PREFIX)) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(PLAN_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(PLAN_CHANGE_EVENT, onChange);
  };
}

export function useStudyUrlMode(): string | null {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener("popstate", onChange);
      return () => window.removeEventListener("popstate", onChange);
    },
    () => new URLSearchParams(window.location.search).get("mode"),
    () => null,
  );
}

export function useStudyPlanSettings(
  level: Level,
): [StudyPlanSettings, (patch: Partial<{ targetDate: string; dailyMinutes: DailyMinutes }>) => void] {
  const stored = useSyncExternalStore(
    subscribePlan,
    () => readPlanLocal(level),
    () => null,
  );

  const settings: StudyPlanSettings = stored ?? {
    targetDate: defaultTargetDate(),
    dailyMinutes: 20,
  };

  const update = useCallback(
    (patch: Partial<{ targetDate: string; dailyMinutes: DailyMinutes }>) => {
      const current = readPlanLocal(level) ?? { targetDate: defaultTargetDate(), dailyMinutes: 20 as DailyMinutes };
      writePlanLocal(level, { ...current, ...patch });
    },
    [level],
  );

  return [settings, update];
}

function diagnosticKey(level: Level): string {
  return `${DIAGNOSTIC_STORAGE_PREFIX}${level}`;
}

function readDiagnosticLocal(level: Level): DiagnosticResult | null {
  if (typeof window === "undefined") return null;
  const key = diagnosticKey(level);
  const raw = window.localStorage.getItem(key);
  const existing = diagnosticCache.get(key);
  if (!existing || existing.raw !== raw) {
    let parsed: DiagnosticResult | null = null;
    try {
      parsed = raw ? normalizeDiagnosticResult(JSON.parse(raw)) : null;
    } catch {
      parsed = null;
    }
    diagnosticCache.set(key, { raw, parsed });
    return parsed;
  }
  return existing.parsed;
}

const DIAGNOSTIC_DRAFT_PREFIX = "gokaku:study:diagnostic:draft:";
const DIAGNOSTIC_RECENT_PREFIX = "gokaku:study:diagnostic:recent:";
const DIAGNOSTIC_PRETEST_PREFIX = "gokaku:study:diagnostic:pretest:";
const DIAGNOSTIC_DRAFT_CHANGE_EVENT = "gokaku:study-diagnostic-draft-change";
const DIAGNOSTIC_PRETEST_CHANGE_EVENT = "gokaku:study-diagnostic-pretest-change";
const MAX_RECENT_DIAGNOSTIC_IDS = 54;
const EMPTY_PRETEST: DiagnosticPretest = { experience: null, pastScoreNote: "" };

const draftCache = new Map<string, { raw: string | null; parsed: DiagnosticDraft | null }>();
const pretestCache = new Map<string, { raw: string | null; parsed: DiagnosticPretest }>();

export function readDiagnosticDraft(level: Level): DiagnosticDraft | null {
  if (typeof window === "undefined") return null;
  const key = `${DIAGNOSTIC_DRAFT_PREFIX}${level}`;
  const raw = window.localStorage.getItem(key);
  const existing = draftCache.get(key);
  if (existing && existing.raw === raw) return existing.parsed;
  let parsedDraft: DiagnosticDraft | null = null;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<DiagnosticDraft>;
      if (
        parsed.level === level &&
        Array.isArray(parsed.questionIds) &&
        parsed.questionIds.length > 0 &&
        typeof parsed.index === "number" &&
        typeof parsed.startedAt === "number" &&
        typeof parsed.outcomes === "object" &&
        parsed.outcomes !== null
      ) {
        const questionIds = parsed.questionIds.filter((id): id is string => typeof id === "string");
        if (questionIds.length > 0) {
          parsedDraft = {
            version: typeof parsed.version === "string" ? parsed.version : "",
            level,
            questionIds,
            index: Math.max(0, Math.min(parsed.index, questionIds.length - 1)),
            outcomes: parsed.outcomes,
            startedAt: parsed.startedAt,
            elapsedSeconds: typeof parsed.elapsedSeconds === "number" ? parsed.elapsedSeconds : 0,
          };
        }
      }
    } catch {
      parsedDraft = null;
    }
  }
  draftCache.set(key, { raw, parsed: parsedDraft });
  return parsedDraft;
}

export function writeDiagnosticDraft(level: Level, draft: DiagnosticDraft): void {
  if (typeof window === "undefined") return;
  const key = `${DIAGNOSTIC_DRAFT_PREFIX}${level}`;
  try {
    const serialized = JSON.stringify(draft);
    window.localStorage.setItem(key, serialized);
    draftCache.set(key, { raw: serialized, parsed: draft });
    window.dispatchEvent(new Event(DIAGNOSTIC_DRAFT_CHANGE_EVENT));
  } catch {
    return;
  }
}

export function clearDiagnosticDraft(level: Level): void {
  if (typeof window === "undefined") return;
  const key = `${DIAGNOSTIC_DRAFT_PREFIX}${level}`;
  try {
    window.localStorage.removeItem(key);
    draftCache.set(key, { raw: null, parsed: null });
    window.dispatchEvent(new Event(DIAGNOSTIC_DRAFT_CHANGE_EVENT));
  } catch {
    return;
  }
}

function subscribeDiagnosticDraft(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(DIAGNOSTIC_DRAFT_PREFIX)) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(DIAGNOSTIC_DRAFT_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(DIAGNOSTIC_DRAFT_CHANGE_EVENT, onChange);
  };
}

export function useDiagnosticDraft(level: Level): DiagnosticDraft | null {
  return useSyncExternalStore(
    subscribeDiagnosticDraft,
    () => readDiagnosticDraft(level),
    () => null,
  );
}

export function readRecentDiagnosticIds(level: Level): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`${DIAGNOSTIC_RECENT_PREFIX}${level}`);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function recordRecentDiagnosticIds(level: Level, ids: readonly string[]): void {
  if (typeof window === "undefined") return;
  try {
    const previous = readRecentDiagnosticIds(level);
    const merged = [...new Set([...ids, ...previous])].slice(0, MAX_RECENT_DIAGNOSTIC_IDS);
    window.localStorage.setItem(`${DIAGNOSTIC_RECENT_PREFIX}${level}`, JSON.stringify(merged));
  } catch {
    return;
  }
}

export function readDiagnosticPretest(level: Level): DiagnosticPretest {
  if (typeof window === "undefined") return EMPTY_PRETEST;
  const key = `${DIAGNOSTIC_PRETEST_PREFIX}${level}`;
  const raw = window.localStorage.getItem(key);
  const existing = pretestCache.get(key);
  if (existing && existing.raw === raw) return existing.parsed;
  let parsedPretest: DiagnosticPretest = EMPTY_PRETEST;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<DiagnosticPretest>;
      const experience =
        parsed.experience === "first" || parsed.experience === "retake" || parsed.experience === "review"
          ? parsed.experience
          : null;
      const pastScoreNote = typeof parsed.pastScoreNote === "string" ? parsed.pastScoreNote.slice(0, 60) : "";
      parsedPretest = { experience, pastScoreNote };
    } catch {
      parsedPretest = EMPTY_PRETEST;
    }
  }
  pretestCache.set(key, { raw, parsed: parsedPretest });
  return parsedPretest;
}

export function writeDiagnosticPretest(level: Level, pretest: DiagnosticPretest): void {
  if (typeof window === "undefined") return;
  const key = `${DIAGNOSTIC_PRETEST_PREFIX}${level}`;
  const normalized: DiagnosticPretest = {
    experience: pretest.experience,
    pastScoreNote: pretest.pastScoreNote.slice(0, 60),
  };
  try {
    const serialized = JSON.stringify(normalized);
    window.localStorage.setItem(key, serialized);
    pretestCache.set(key, { raw: serialized, parsed: normalized });
    window.dispatchEvent(new Event(DIAGNOSTIC_PRETEST_CHANGE_EVENT));
  } catch {
    return;
  }
}

function subscribeDiagnosticPretest(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(DIAGNOSTIC_PRETEST_PREFIX)) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(DIAGNOSTIC_PRETEST_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(DIAGNOSTIC_PRETEST_CHANGE_EVENT, onChange);
  };
}

export function useDiagnosticPretest(
  level: Level,
): [DiagnosticPretest, (patch: Partial<DiagnosticPretest>) => void] {
  const pretest = useSyncExternalStore(
    subscribeDiagnosticPretest,
    () => readDiagnosticPretest(level),
    () => EMPTY_PRETEST,
  );
  const update = useCallback(
    (patch: Partial<DiagnosticPretest>) => {
      writeDiagnosticPretest(level, { ...readDiagnosticPretest(level), ...patch });
    },
    [level],
  );
  return [pretest, update];
}

function writeDiagnosticLocal(level: Level, result: DiagnosticResult) {
  if (typeof window === "undefined") return;
  const key = diagnosticKey(level);
  try {
    const serialized = JSON.stringify(result);
    window.localStorage.setItem(key, serialized);
    diagnosticCache.set(key, { raw: serialized, parsed: result });
    window.dispatchEvent(new Event(DIAGNOSTIC_CHANGE_EVENT));
  } catch {
    return;
  }
}

function subscribeDiagnostic(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(DIAGNOSTIC_STORAGE_PREFIX)) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(DIAGNOSTIC_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(DIAGNOSTIC_CHANGE_EVENT, onChange);
  };
}

export function useDiagnosticResult(
  level: Level,
): [DiagnosticResult | null, (result: DiagnosticResult) => void] {
  const stored = useSyncExternalStore(
    subscribeDiagnostic,
    () => readDiagnosticLocal(level),
    () => null,
  );

  const save = useCallback(
    (result: DiagnosticResult) => {
      writeDiagnosticLocal(level, result);
    },
    [level],
  );

  return [stored, save];
}

const DAILY_TASK_PREFIX = "gokaku:study:daily:v1:";
const DAILY_TASK_CHANGE_EVENT = "gokaku:study-daily-task-change";
const dailyTaskCache = new Map<string, { raw: string | null; parsed: DailyTaskRecord | null }>();

function dailyTaskKey(level: Level, dateIso: string, userId: string | null): string {
  return `${DAILY_TASK_PREFIX}${userId === null ? "guest" : "user:" + userId}:${level}:${dateIso}`;
}

export function readDailyTaskLocal(level: Level, dateIso: string, userId: string | null): DailyTaskRecord | null {
  if (typeof window === "undefined") return null;
  const key = dailyTaskKey(level, dateIso, userId);
  const raw = window.localStorage.getItem(key);
  const existing = dailyTaskCache.get(key);
  if (existing && existing.raw === raw) return existing.parsed;
  let parsed: DailyTaskRecord | null = null;
  if (raw) {
    try {
      parsed = sanitizeDailyTaskRecord(JSON.parse(raw), level, dateIso);
    } catch {
      parsed = null;
    }
  }
  dailyTaskCache.set(key, { raw, parsed });
  return parsed;
}

export function writeDailyTaskLocal(record: DailyTaskRecord, userId: string | null): boolean {
  if (typeof window === "undefined") return false;
  const key = dailyTaskKey(record.level, record.dateIso, userId);
  try {
    const serialized = JSON.stringify(record);
    window.localStorage.setItem(key, serialized);
    dailyTaskCache.set(key, { raw: serialized, parsed: record });
    window.dispatchEvent(new Event(DAILY_TASK_CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function adoptGuestDailyTask(level: Level, dateIso: string, userId: string): void {
  const guest = readDailyTaskLocal(level, dateIso, null);
  if (!guest) return;
  const adopted = mergeDailyTaskRecord(guest, readDailyTaskLocal(level, dateIso, userId)) ?? guest;
  if (writeDailyTaskLocal(adopted, userId)) window.localStorage.removeItem(dailyTaskKey(level, dateIso, null));
}

function subscribeDailyTask(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(DAILY_TASK_PREFIX)) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(DAILY_TASK_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(DAILY_TASK_CHANGE_EVENT, onChange);
  };
}

export function useDailyTaskLocal(level: Level, dateIso: string, userId: string | null): DailyTaskRecord | null {
  return useSyncExternalStore(
    subscribeDailyTask,
    () => readDailyTaskLocal(level, dateIso, userId),
    () => null,
  );
}
