"use client";

import { useCallback, useSyncExternalStore } from "react";
import { emptyProgress, parseProgress, recordAnswer, type AnsweredQuestion, type Progress } from "./progress";

const PROGRESS_KEY = "gokaku:progress:v1";
const FURIGANA_KEY = "gokaku:furigana:v1";
const CHANGE_EVENT = "gokaku:learner-change";

function localSetting(key: string) {
  let persisted: string | null = null;
  let current: string | null = null;
  let readable = false;

  return {
    read() {
      try {
        const raw = window.localStorage.getItem(key);
        if (raw !== persisted) current = raw;
        persisted = raw;
        readable = true;
      } catch {
        readable = false;
      }
      return current;
    },
    write(value: string) {
      current = value;
      if (!readable) return false;
      try {
        window.localStorage.setItem(key, value);
        persisted = value;
        return true;
      } catch {
        return false;
      }
    },
  };
}

const progressSetting = localSetting(PROGRESS_KEY);
const furiganaSetting = localSetting(FURIGANA_KEY);
let cachedRaw: string | null = null;
let cachedProgress: Progress = emptyProgress;

export function readProgress(): Progress {
  const raw = progressSetting.read();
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

export function subscribeLearner(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === PROGRESS_KEY || event.key === FURIGANA_KEY) onChange();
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
  const saved = progressSetting.write(JSON.stringify(change(readProgress(), Date.now())));
  notify();
  return saved;
}

export function useProgress(): [Progress, (answered: AnsweredQuestion) => void] {
  const progress = useSyncExternalStore(subscribeLearner, readProgress, () => emptyProgress);
  const record = useCallback((answered: AnsweredQuestion) => {
    updateProgress((current, now) => recordAnswer(current, answered, now));
  }, []);
  return [progress, record];
}

export function useFurigana(): [boolean, (visible: boolean) => void] {
  const visible = useSyncExternalStore(
    subscribeLearner,
    () => furiganaSetting.read() !== "hidden",
    () => true,
  );
  const setVisible = useCallback((next: boolean) => {
    furiganaSetting.write(next ? "shown" : "hidden");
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
