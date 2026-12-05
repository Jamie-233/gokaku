"use client";

import { useCallback, useSyncExternalStore } from "react";

export const PLAYBACK_RATES = [0.75, 1, 1.25] as const;

export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

const STORAGE_KEY = "gokaku:playback-rate";
const CHANGE_EVENT = "gokaku:playback-rate-change";
const DEFAULT_RATE: PlaybackRate = 1;

function readRate(): PlaybackRate {
  try {
    const stored = Number(window.localStorage.getItem(STORAGE_KEY));
    return PLAYBACK_RATES.find((rate) => rate === stored) ?? DEFAULT_RATE;
  } catch {
    return DEFAULT_RATE;
  }
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function usePlaybackRate(): [PlaybackRate, () => void] {
  const rate = useSyncExternalStore(subscribe, readRate, () => DEFAULT_RATE);

  const cycleRate = useCallback(() => {
    const next = PLAYBACK_RATES[(PLAYBACK_RATES.indexOf(readRate()) + 1) % PLAYBACK_RATES.length];
    try {
      window.localStorage.setItem(STORAGE_KEY, String(next));
    } catch {}
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return [rate, cycleRate];
}
