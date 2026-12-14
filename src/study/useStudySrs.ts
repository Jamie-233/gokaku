"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { Level } from "@/domain/jlpt";
import { loadStudySrsCards, saveStudySrsCard, syncLocalStudySrs } from "@/server/studyActions";
import type { DiagnosticResult } from "./diagnostic";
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
      parsed = raw ? (JSON.parse(raw) as DiagnosticResult) : null;
    } catch {
      parsed = null;
    }
    diagnosticCache.set(key, { raw, parsed });
    return parsed;
  }
  return existing.parsed;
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
