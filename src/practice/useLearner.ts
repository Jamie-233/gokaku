"use client";

import { useCallback, useSyncExternalStore } from "react";
import { localOwner, localSetting, parsedRecord, subscribeRecords, useLocalOwner, writeRecord, type LocalOwner } from "./localRecords";
import { emptyProgress, parseProgress, recordAnswer, type AnsweredQuestion, type Progress } from "./progress";

const PROGRESS_KEY = "gokaku:progress:v1";
const FURIGANA_KEY = "gokaku:furigana:v1";
const CHANGE_EVENT = "gokaku:learner-change";

const furiganaSetting = localSetting(FURIGANA_KEY);
const storedProgress = parsedRecord(parseProgress, emptyProgress);

export function readProgress(owner: LocalOwner = localOwner()): Progress {
  return storedProgress(PROGRESS_KEY, owner);
}

export function updateProgress(change: (progress: Progress, now: number) => Progress, owner: LocalOwner = localOwner()): boolean {
  return writeRecord(PROGRESS_KEY, JSON.stringify(change(readProgress(owner), Date.now())), owner);
}

export function useProgress(): [Progress, (answered: AnsweredQuestion) => void] {
  const owner = useLocalOwner();
  const progress = useSyncExternalStore(
    subscribeRecords,
    () => readProgress(owner),
    () => emptyProgress,
  );
  const record = useCallback(
    (answered: AnsweredQuestion) => {
      updateProgress((current, now) => recordAnswer(current, answered, now), owner);
    },
    [owner],
  );
  return [progress, record];
}

function subscribeFurigana(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === FURIGANA_KEY) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function useFurigana(): [boolean, (visible: boolean) => void] {
  const visible = useSyncExternalStore(
    subscribeFurigana,
    () => furiganaSetting.read() !== "hidden",
    () => true,
  );
  const setVisible = useCallback((next: boolean) => {
    furiganaSetting.write(next ? "shown" : "hidden");
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  return [visible, setVisible];
}

export function useNow(intervalMs = 60_000): number | null {
  return useSyncExternalStore(
    (onChange) => {
      const timer = window.setInterval(onChange, intervalMs);
      return () => window.clearInterval(timer);
    },
    () => Math.floor(Date.now() / intervalMs) * intervalMs,
    () => null,
  );
}
