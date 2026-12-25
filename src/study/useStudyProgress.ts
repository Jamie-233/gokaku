"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { parsedRecord, subscribeRecords, useLocalOwner, writeRecord, type LocalOwner } from "@/practice/localRecords";
import { setStudyItemStatus, syncLocalStudyProgress } from "@/server/studyActions";
import type { StudyStatus } from "./model";

type StudyKind = "vocab" | "grammar";
type StatusMap = Record<string, StudyStatus>;

export type StudyStatusEntry = { itemType: StudyKind; itemId: string; status: StudyStatus };

const STORAGE_KEYS = {
  vocab: "gokaku:study:vocab",
  grammar: "gokaku:study:grammar",
} as const;

const UPLOAD_BATCH = 500;
const EMPTY: StatusMap = {};

const storedStatuses = parsedRecord((value) => (typeof value === "object" && value !== null ? (value as StatusMap) : EMPTY), EMPTY);

function readLocal(kind: StudyKind, owner: LocalOwner): StatusMap {
  return storedStatuses(STORAGE_KEYS[kind], owner);
}

function writeLocal(kind: StudyKind, map: StatusMap, owner: LocalOwner) {
  writeRecord(STORAGE_KEYS[kind], Object.keys(map).length > 0 ? JSON.stringify(map) : null, owner);
}

export function useLocalStudyProgress(kind: StudyKind): StatusMap {
  const owner = useLocalOwner();
  return useSyncExternalStore(
    subscribeRecords,
    () => readLocal(kind, owner),
    () => EMPTY,
  );
}

function forgetUploaded(entries: readonly StudyStatusEntry[], owner: string) {
  for (const kind of ["vocab", "grammar"] as const) {
    const remaining = { ...readLocal(kind, owner) };
    for (const { itemType, itemId, status } of entries) {
      if (itemType === kind && remaining[itemId] === status) delete remaining[itemId];
    }
    writeLocal(kind, remaining, owner);
  }
}

export async function uploadStudyStatuses(entries: readonly StudyStatusEntry[], owner: string): Promise<boolean> {
  for (let start = 0; start < entries.length; start += UPLOAD_BATCH) {
    const batch = entries.slice(start, start + UPLOAD_BATCH);
    const { ok } = await syncLocalStudyProgress(batch, owner);
    if (!ok) return false;
    forgetUploaded(batch, owner);
  }
  return true;
}

export function useStudyProgress(
  kind: StudyKind,
  initialCloud: StatusMap,
  signedIn: boolean,
): [StatusMap, (id: string, next: StudyStatus) => void, (id: string, next: StudyStatus) => void] {
  const owner = useLocalOwner();
  const local = useLocalStudyProgress(kind);
  const [cloud, setCloud] = useState<StatusMap>(initialCloud);
  const progress = signedIn ? cloud : local;

  const toggle = useCallback(
    (id: string, next: StudyStatus) => {
      const current = signedIn ? cloud : readLocal(kind, owner);
      const toggled = current[id] === next ? null : next;
      const updated = { ...current };
      if (toggled === null) delete updated[id];
      else updated[id] = toggled;
      if (signedIn) {
        setCloud(updated);
        void setStudyItemStatus(kind, id, toggled, owner);
      } else {
        writeLocal(kind, updated, owner);
      }
    },
    [signedIn, cloud, kind, owner],
  );

  const assign = useCallback(
    (id: string, next: StudyStatus) => {
      const current = signedIn ? cloud : readLocal(kind, owner);
      if (current[id] === next) return;
      const updated = { ...current, [id]: next };
      if (signedIn) {
        setCloud(updated);
        void setStudyItemStatus(kind, id, next, owner);
      } else {
        writeLocal(kind, updated, owner);
      }
    },
    [signedIn, cloud, kind, owner],
  );

  return [progress, toggle, assign];
}
