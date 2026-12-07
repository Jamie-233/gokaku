"use client";

import { Check, Layers, Shuffle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { updatePracticeMix } from "@/admin/actions";
import {
  describeMixPlan,
  MAX_COMBINED_PERCENT,
  MAX_DIRECTION_PERCENT,
  type PracticeMixConfig,
  type PracticeMode,
} from "@/practice/mixMode";

const PRESETS = [0, 10, 20, 30] as const;

export function PracticeModeCard({ initial }: { initial: PracticeMixConfig }) {
  const t = useTranslations("admin.mixMode");
  const router = useRouter();
  const [mode, setMode] = useState<PracticeMode>(initial.mode);
  const [lowerPercent, setLowerPercent] = useState(initial.lowerPercent);
  const [upperPercent, setUpperPercent] = useState(initial.upperPercent);
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const setSafeLower = (next: number) => {
    const clamped = Math.max(0, Math.min(MAX_DIRECTION_PERCENT, Math.round(next)));
    setLowerPercent(clamped);
    if (clamped + upperPercent > MAX_COMBINED_PERCENT) {
      setUpperPercent(Math.max(0, MAX_COMBINED_PERCENT - clamped));
    }
    setFeedback(null);
  };

  const setSafeUpper = (next: number) => {
    const clamped = Math.max(0, Math.min(MAX_DIRECTION_PERCENT, Math.round(next)));
    setUpperPercent(clamped);
    if (lowerPercent + clamped > MAX_COMBINED_PERCENT) {
      setLowerPercent(Math.max(0, MAX_COMBINED_PERCENT - clamped));
    }
    setFeedback(null);
  };

  const preview = describeMixPlan({ mode, lowerPercent, upperPercent });

  const save = () => {
    setFeedback(null);
    startTransition(async () => {
      const result = await updatePracticeMix({ mode, lowerPercent, upperPercent });
      if (result.ok) {
        setMode(result.config.mode);
        setLowerPercent(result.config.lowerPercent);
        setUpperPercent(result.config.upperPercent);
        setFeedback({ ok: true, text: t("saved") });
        router.refresh();
      } else {
        setFeedback({ ok: false, text: t("failed") });
      }
    });
  };

  return (
    <section className="card flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-extrabold">
            <Shuffle className="size-4 text-brand-500" aria-hidden />
            {t("title")}
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">{t("intro")}</p>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={save}
          className="pressable pop inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-4 text-sm font-bold text-white disabled:opacity-60"
        >
          <Check className="size-4" aria-hidden />
          {pending ? t("saving") : t("save")}
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {(["normal", "mixed"] as const).map((candidate) => {
          const active = mode === candidate;
          return (
            <button
              key={candidate}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setMode(candidate);
                setFeedback(null);
              }}
              className={`pressable flex flex-col items-start gap-1 rounded-2xl border p-4 text-start transition-colors ${
                active
                  ? "border-brand-500 bg-[var(--highlight-bg)] text-[var(--highlight-text)]"
                  : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              }`}
            >
              <span className="flex items-center gap-2 text-sm font-extrabold">
                {candidate === "normal" ? <Layers className="size-4" aria-hidden /> : <Shuffle className="size-4" aria-hidden />}
                {t(candidate)}
              </span>
              <span className="text-xs opacity-85">{t(`${candidate}Desc`)}</span>
            </button>
          );
        })}
      </div>

      {mode === "mixed" && (
        <div className="grid gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="mix-lower-range" className="text-sm font-bold">
                {t("lowerLabel")}
              </label>
              <span className="text-sm font-extrabold tabular-nums text-brand-500">{lowerPercent}%</span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">{t("lowerDesc")}</p>
            <input
              id="mix-lower-range"
              type="range"
              min={0}
              max={MAX_DIRECTION_PERCENT}
              step={5}
              value={lowerPercent}
              onChange={(event) => setSafeLower(Number(event.target.value))}
              className="h-2 w-full cursor-pointer accent-brand-500"
            />
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setSafeLower(pct)}
                  className={`pressable rounded-lg border px-2.5 py-1 text-xs font-bold tabular-nums ${
                    lowerPercent === pct
                      ? "border-brand-500 bg-brand-500 text-white"
                      : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="mix-upper-range" className="text-sm font-bold">
                {t("upperLabel")}
              </label>
              <span className="text-sm font-extrabold tabular-nums text-brand-500">{upperPercent}%</span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">{t("upperDesc")}</p>
            <input
              id="mix-upper-range"
              type="range"
              min={0}
              max={MAX_DIRECTION_PERCENT}
              step={5}
              value={upperPercent}
              onChange={(event) => setSafeUpper(Number(event.target.value))}
              className="h-2 w-full cursor-pointer accent-brand-500"
            />
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setSafeUpper(pct)}
                  className={`pressable rounded-lg border px-2.5 py-1 text-xs font-bold tabular-nums ${
                    upperPercent === pct
                      ? "border-brand-500 bg-brand-500 text-white"
                      : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <p className="text-xs font-bold text-[var(--text-muted)]">{t("previewTitle")}</p>
        <div className="flex flex-wrap gap-2">
          {preview.map((item) => {
            const parts: string[] = [];
            if (item.lower) parts.push(t("previewLower", { percent: item.lower.percent, level: item.lower.level.toUpperCase() }));
            if (item.upper) parts.push(t("previewUpper", { percent: item.upper.percent, level: item.upper.level.toUpperCase() }));
            return (
              <span
                key={item.level}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-bold tabular-nums"
              >
                <span className="uppercase text-brand-500">{item.level}</span>
                <span className="text-[var(--text-secondary)]">
                  {parts.length > 0 ? parts.join(" ") : t("previewNormal", { level: item.level.toUpperCase() })}
                </span>
              </span>
            );
          })}
        </div>
      </div>

      {feedback && (
        <p
          role="status"
          className={`text-xs font-bold ${feedback.ok ? "text-success-600 dark:text-success-500" : "text-danger-600"}`}
        >
          {feedback.text}
        </p>
      )}
    </section>
  );
}
