"use client";

import { useSyncExternalStore } from "react";

type NavigationHistory = {
  currentEntry: { index: number } | null;
  entries: () => { url: string | null }[];
};

const subscribeNever = () => () => {};

function previousUrl(): string {
  const { navigation } = window as unknown as { navigation?: NavigationHistory };
  const index = navigation?.currentEntry?.index ?? 0;
  return (index > 0 && navigation?.entries()[index - 1]?.url) || document.referrer;
}

export function useArrivedFrom(path: string): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => previousUrl().split(/[?#]/)[0].endsWith(path),
    () => false,
  );
}
