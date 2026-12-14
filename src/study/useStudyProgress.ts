"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { setStudyItemStatus } from "@/server/studyActions";
import type { StudyStatus } from "./model";

const STORAGE_KEYS = {
  vocab: "gokaku:study:vocab",
  grammar: "gokaku:study:grammar",
} as const;

const CHANGE_EVENT = "gokaku:study-progress-change";
const EMPTY: Record<string, StudyStatus> = {};

const cache: Record<"vocab" | "grammar", { raw: string | null; parsed: Record<string, StudyStatus> }> = {
  vocab: { raw: null, parsed: EMPTY },
  grammar: { raw: null, parsed: EMPTY },
};

function readLocal(kind: "vocab" | "grammar"): Record<string, StudyStatus> {
  if (typeof window === "undefined") return EMPTY;
  const raw = window.localStorage.getItem(STORAGE_KEYS[kind]);
  if (raw !== cache[kind].raw) {
    cache[kind].raw = raw;
    try {
      cache[kind].parsed = raw ? (JSON.parse(raw) as Record<string, StudyStatus>) : EMPTY;
    } catch {
      cache[kind].parsed = EMPTY;
    }
  }
  return cache[kind].parsed;
}

function subscribe(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEYS.vocab || event.key === STORAGE_KEYS.grammar) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function writeLocal(kind: "vocab" | "grammar", map: Record<string, StudyStatus>) {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(map);
    window.localStorage.setItem(STORAGE_KEYS[kind], serialized);
    cache[kind].raw = serialized;
    cache[kind].parsed = map;
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    return;
  }
}

export function useLocalStudyProgress(kind: "vocab" | "grammar"): Record<string, StudyStatus> {
  return useSyncExternalStore(
    subscribe,
    () => readLocal(kind),
    () => EMPTY,
  );
}

export function useStudyProgress(
  kind: "vocab" | "grammar",
  initialCloud: Record<string, StudyStatus>,
  signedIn: boolean,
): [
  Record<string, StudyStatus>,
  (id: string, next: StudyStatus) => void,
  (id: string, next: StudyStatus) => void,
] {
  const local = useLocalStudyProgress(kind);
  const [cloud, setCloud] = useState<Record<string, StudyStatus>>(initialCloud);
  const progress = signedIn ? cloud : local;

  const toggle = useCallback(
    (id: string, next: StudyStatus) => {
      const current = signedIn ? cloud : readLocal(kind);
      const toggled = current[id] === next ? null : next;
      const updated = { ...current };
      if (toggled === null) delete updated[id];
      else updated[id] = toggled;
      if (signedIn) {
        setCloud(updated);
        void setStudyItemStatus(kind, id, toggled);
      } else {
        writeLocal(kind, updated);
      }
    },
    [signedIn, cloud, kind],
  );

  const assign = useCallback(
    (id: string, next: StudyStatus) => {
      const current = signedIn ? cloud : readLocal(kind);
      if (current[id] === next) return;
      const updated = { ...current, [id]: next };
      if (signedIn) {
        setCloud(updated);
        void setStudyItemStatus(kind, id, next);
      } else {
        writeLocal(kind, updated);
      }
    },
    [signedIn, cloud, kind],
  );

  return [progress, toggle, assign];
}
