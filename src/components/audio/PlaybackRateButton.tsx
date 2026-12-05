"use client";

import { useTranslations } from "next-intl";
import { usePlaybackRate } from "./usePlaybackRate";

export function PlaybackRateButton() {
  const t = useTranslations("audio");
  const [rate, cycleRate] = usePlaybackRate();
  return (
    <button
      type="button"
      onClick={cycleRate}
      aria-label={t("speed", { speed: rate })}
      title={t("speed", { speed: rate })}
      className="pressable h-11 min-w-14 shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 text-sm font-bold tabular-nums text-[var(--text-primary)]"
    >
      {rate}×
    </button>
  );
}
