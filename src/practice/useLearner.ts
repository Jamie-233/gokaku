"use client";

import { useCallback, useSyncExternalStore } from "react";
import { emptyProgress, parseProgress, recordAnswer, type AnsweredQuestion, type Progress } from "./progress";

const PROGRESS_KEY = "gokaku:progress:v1";
const FURIGANA_KEY = "gokaku:furigana:v1";
const CHANGE_EVENT = "gokaku:learner-change";

let cachedRaw: string | null = null;
let cachedProgress: Progress = emptyProgress;

export function readProgress(): Progress {
  const raw = window.localStorage.getItem(PROGRESS_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedProgress = raw === null ? emptyProgress : parseProgress(JSON.parse(raw));
    } catch {
      cachedProgress = emptyProgress;
    }
  }
  return cachedProgress;
}

function subscribe(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === PROGRESS_KEY || event.key === FURIGANA_KEY) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function notify() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function updateProgress(change: (progress: Progress, now: number) => Progress) {
  window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(change(readProgress(), Date.now())));
  notify();
}

export function useProgress(): [Progress, (answered: AnsweredQuestion) => void] {
  const progress = useSyncExternalStore(subscribe, readProgress, () => emptyProgress);
  const record = useCallback((answered: AnsweredQuestion) => {
    updateProgress((current, now) => recordAnswer(current, answered, now));
  }, []);
  return [progress, record];
}

export function useFurigana(): [boolean, (visible: boolean) => void] {
  const visible = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(FURIGANA_KEY) !== "hidden",
    () => true,
  );
  const setVisible = useCallback((next: boolean) => {
    window.localStorage.setItem(FURIGANA_KEY, next ? "shown" : "hidden");
    notify();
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
