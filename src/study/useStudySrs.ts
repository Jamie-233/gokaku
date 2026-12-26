"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { Level, Section } from "@/domain/jlpt";
import { localSetting, parsedRecord, readRecord, subscribeRecords, useLocalOwner, writeRecord, type LocalOwner } from "@/practice/localRecords";
import { loadStudySrsCards, saveStudySrsCard, syncLocalStudySrs } from "@/server/studyActions";
import { sanitizeDailyTaskRecord, type DailyTaskRecord } from "./dailyTask";
import {
  normalizeDiagnosticPretest,
  normalizeDiagnosticResult,
  type DiagnosticDraft,
  type DiagnosticPretest,
  type DiagnosticResult,
} from "./diagnostic";
import { DEFAULT_PLAN_SETTINGS, parsePlanSettings, type StudyPlanSettings } from "./plan";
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
const DIAGNOSTIC_DRAFT_PREFIX = "gokaku:study:diagnostic:draft:";
const DIAGNOSTIC_RECENT_PREFIX = "gokaku:study:diagnostic:recent:";
const DIAGNOSTIC_PRETEST_PREFIX = "gokaku:study:diagnostic:pretest:";
const MAX_RECENT_DIAGNOSTIC_IDS = 54;

const EMPTY_SRS: SrsMap = {};
const EMPTY_PRETEST: DiagnosticPretest = { experience: null };

const cloudSyncedOwner: Record<"vocab" | "grammar", string | null> = { vocab: null, grammar: null };

const storedSrs = parsedRecord((value) => (typeof value === "object" && value !== null ? (value as SrsMap) : EMPTY_SRS), EMPTY_SRS);
const storedPlan = parsedRecord<StudyPlanSettings | null>(parsePlanSettings, null);
const storedDiagnostic = parsedRecord<DiagnosticResult | null>(normalizeDiagnosticResult, null);
const storedDraft = parsedRecord<DiagnosticDraft | null>(parseDiagnosticDraft, null);
const storedPretest = parsedRecord<DiagnosticPretest>(normalizeDiagnosticPretest, EMPTY_PRETEST);

function readSrsLocal(kind: "vocab" | "grammar", owner: LocalOwner): SrsMap {
  return storedSrs(SRS_STORAGE_KEYS[kind], owner);
}

function writeSrsLocal(kind: "vocab" | "grammar", map: SrsMap, owner: LocalOwner) {
  writeRecord(SRS_STORAGE_KEYS[kind], JSON.stringify(map), owner);
}

export async function syncSrs(kind: "vocab" | "grammar", owner: string): Promise<void> {
  cloudSyncedOwner[kind] = owner;
  await syncSrsWithCloud(kind, owner).catch(() => undefined);
}

async function syncSrsWithCloud(kind: "vocab" | "grammar", owner: string): Promise<void> {
  const { ok, cards } = await loadStudySrsCards(kind, owner);
  if (!ok) return;
  const merged = mergeSrsMaps(readSrsLocal(kind, owner), cards);
  if (Object.keys(merged).length > 0) writeSrsLocal(kind, merged, owner);
  const unsynced = diffUnsyncedSrs(merged, cards);
  if (unsynced.length === 0) return;
  await syncLocalStudySrs(
    unsynced.map((entry) => ({ itemType: kind, itemId: entry.id, card: entry.card })),
    owner,
  );
}

export function useStudySrs(
  kind: "vocab" | "grammar",
  signedIn = false,
): [SrsMap, (id: string, rating: SrsRating) => ReturnType<typeof gradeSrsCard>] {
  const owner = useLocalOwner();
  const srs = useSyncExternalStore(
    subscribeRecords,
    () => readSrsLocal(kind, owner),
    () => EMPTY_SRS,
  );

  useEffect(() => {
    if (signedIn && owner && cloudSyncedOwner[kind] !== owner) void syncSrs(kind, owner);
  }, [kind, owner, signedIn]);

  const review = useCallback(
    (id: string, rating: SrsRating) => {
      const current = readSrsLocal(kind, owner);
      const nextCard = gradeSrsCard(current[id], rating, Date.now());
      writeSrsLocal(kind, { ...current, [id]: nextCard }, owner);
      if (signedIn) {
        void saveStudySrsCard(kind, id, nextCard, studyStatusFromSrs(nextCard, rating), owner);
      }
      return nextCard;
    },
    [kind, owner, signedIn],
  );

  return [srs, review];
}

function planKey(level: Level): string {
  return `${PLAN_STORAGE_PREFIX}${level}`;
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

export function useHasStudyPlan(level: Level): boolean {
  return useSyncExternalStore(
    subscribeRecords,
    () => storedPlan(planKey(level)) !== null,
    () => false,
  );
}

export function useStudyPlanSettings(
  level: Level,
): [StudyPlanSettings, (patch: Partial<StudyPlanSettings>) => void] {
  const stored = useSyncExternalStore(
    subscribeRecords,
    () => storedPlan(planKey(level)),
    () => null,
  );

  const settings = stored ?? DEFAULT_PLAN_SETTINGS;

  const update = useCallback(
    (patch: Partial<StudyPlanSettings>) => {
      const name = planKey(level);
      writeRecord(name, JSON.stringify({ ...(storedPlan(name) ?? DEFAULT_PLAN_SETTINGS), ...patch }));
    },
    [level],
  );

  return [settings, update];
}

function parseDiagnosticDraft(value: unknown): DiagnosticDraft | null {
  if (typeof value !== "object" || value === null) return null;
  const parsed = value as Partial<DiagnosticDraft>;
  if (
    typeof parsed.level !== "string" ||
    !Array.isArray(parsed.questionIds) ||
    typeof parsed.index !== "number" ||
    typeof parsed.startedAt !== "number" ||
    typeof parsed.outcomes !== "object" ||
    parsed.outcomes === null
  ) {
    return null;
  }
  const questionIds = parsed.questionIds.filter((id): id is string => typeof id === "string");
  if (questionIds.length === 0) return null;
  return {
    version: typeof parsed.version === "string" ? parsed.version : "",
    level: parsed.level,
    questionIds,
    index: Math.max(0, Math.min(parsed.index, questionIds.length - 1)),
    outcomes: parsed.outcomes,
    startedAt: parsed.startedAt,
    elapsedSeconds: typeof parsed.elapsedSeconds === "number" ? parsed.elapsedSeconds : 0,
  };
}

function readDiagnosticDraft(level: Level): DiagnosticDraft | null {
  const draft = storedDraft(`${DIAGNOSTIC_DRAFT_PREFIX}${level}`);
  return draft?.level === level ? draft : null;
}

export function writeDiagnosticDraft(level: Level, draft: DiagnosticDraft, owner: LocalOwner): void {
  writeRecord(`${DIAGNOSTIC_DRAFT_PREFIX}${level}`, JSON.stringify(draft), owner);
}

export function clearDiagnosticDraft(level: Level): void {
  writeRecord(`${DIAGNOSTIC_DRAFT_PREFIX}${level}`, null);
}

export function useDiagnosticDraft(level: Level): DiagnosticDraft | null {
  return useSyncExternalStore(
    subscribeRecords,
    () => readDiagnosticDraft(level),
    () => null,
  );
}

export function readRecentDiagnosticIds(level: Level): string[] {
  try {
    const parsed: unknown = JSON.parse(readRecord(`${DIAGNOSTIC_RECENT_PREFIX}${level}`) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function recordRecentDiagnosticIds(level: Level, ids: readonly string[]): void {
  const merged = [...new Set([...ids, ...readRecentDiagnosticIds(level)])].slice(0, MAX_RECENT_DIAGNOSTIC_IDS);
  writeRecord(`${DIAGNOSTIC_RECENT_PREFIX}${level}`, JSON.stringify(merged));
}

export function useDiagnosticPretest(
  level: Level,
): [DiagnosticPretest, (patch: Partial<DiagnosticPretest>) => void] {
  const name = `${DIAGNOSTIC_PRETEST_PREFIX}${level}`;
  const pretest = useSyncExternalStore(
    subscribeRecords,
    () => storedPretest(name),
    () => EMPTY_PRETEST,
  );
  const update = useCallback(
    (patch: Partial<DiagnosticPretest>) => {
      writeRecord(name, JSON.stringify({ ...storedPretest(name), ...patch }));
    },
    [name],
  );
  return [pretest, update];
}

export function useDiagnosticResult(
  level: Level,
): [DiagnosticResult | null, (result: DiagnosticResult) => void] {
  const name = `${DIAGNOSTIC_STORAGE_PREFIX}${level}`;
  const stored = useSyncExternalStore(
    subscribeRecords,
    () => storedDiagnostic(name),
    () => null,
  );
  const save = useCallback(
    (result: DiagnosticResult) => {
      writeRecord(name, JSON.stringify(result));
    },
    [name],
  );
  return [stored, save];
}

export function useDiagnosedSection(level: Level | null): Section | null {
  return useSyncExternalStore(
    subscribeRecords,
    () => (level ? (storedDiagnostic(`${DIAGNOSTIC_STORAGE_PREFIX}${level}`)?.weakestSection ?? null) : null),
    () => null,
  );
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
  const raw = localSetting(key).read();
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

function subscribeDailyTask(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(DAILY_TASK_PREFIX)) onChange();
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
