"use client";

import { ArrowRight, Share2, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { LEVELS, type Level } from "@/domain/jlpt";
import { Link } from "@/i18n/navigation";
import { darumaStage, setGoal, solvedCount } from "@/practice/play";
import { updateProgress, useNow, useProgress } from "@/practice/useLearner";
import { Daruma } from "./Daruma";

export function GoalDaruma({ totals }: { totals: Record<Level, number> }) {
  const t = useTranslations("play.goal");
  const [progress] = useProgress();
  const now = useNow();
  const [picking, setPicking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pokes, setPokes] = useState(0);
  if (now === null) return <div className="card h-[248px]" aria-hidden />;

  const goal = picking ? null : progress.goal;
  const total = goal ? totals[goal] : 0;
  const solved = goal ? Math.min(solvedCount(progress, goal), total) : 0;
  const stage = darumaStage(goal, solved, total);
  const label = goal?.toUpperCase() ?? "";

  const choose = (level: Level) => {
    updateProgress((current) => setGoal(current, level));
    setPicking(false);
  };

  const share = async () => {
    const text = t("shareText", { level: label });
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ text, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    setCopied(true);
  };

  return (
    <section aria-labelledby="goal-title" className="card relative flex flex-col items-center gap-4 overflow-hidden p-6 text-center">
      <div className="flex w-full items-center justify-between">
        <h2 id="goal-title" className="text-lg font-extrabold">
          {t("title")}
          {goal && <span className="ms-2 text-brand-500">{label}</span>}
        </h2>
        {progress.xp > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-bold tabular-nums text-amber-600 dark:text-amber-300">
            <Sparkles className="size-3.5" aria-hidden />
            {t("xp", { count: progress.xp })}
          </span>
        )}
      </div>

      <button type="button" onClick={() => setPokes(pokes + 1)} aria-label={t("title")} className="relative cursor-pointer">
        <Daruma
          key={`${goal}-${stage.rightEye}-${pokes}`}
          {...stage}
          happy={stage.rightEye}
          className={`size-36 origin-bottom sm:size-44 ${pokes > 0 ? "animate-wobble" : "animate-pop"}`}
        />
        {stage.rightEye && (
          <span className="absolute -end-6 -top-2 grid size-18 rotate-[-12deg] animate-slam place-items-center rounded-full border-4 border-stamp-600 bg-[var(--surface-card)]/90 font-serif text-3xl font-bold text-stamp-600">
            合
          </span>
        )}
      </button>

      {!goal ? (
        <div className="flex w-full flex-col gap-3">
          <p className="text-sm text-[var(--text-secondary)]">{t("pick")}</p>
          <div className="grid grid-cols-5 gap-2">
            {LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => choose(level)}
                className="pressable pop h-11 rounded-xl bg-[var(--surface-card)] font-[family-name:var(--font-heading)] text-base font-extrabold uppercase text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              >
                {level}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex w-full flex-col gap-2.5">
          {total === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">{t("noQuestions")}</p>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>{stage.rightEye ? t("done") : t("hint")}</span>
              </div>
              <div
                role="progressbar"
                aria-label={t("progress", { solved, total })}
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={solved}
                className="h-3 overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)]"
              >
                <div className="h-full bg-brand-500 transition-[width] duration-700" style={{ width: `${(solved / total) * 100}%` }} />
              </div>
              <span className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">{t("progress", { solved, total })}</span>
            </>
          )}
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            <Link
              href={`/jlpt/${goal}`}
              className="pressable pop inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-500 px-4 text-sm font-bold text-white"
            >
              {t("startLevel", { level: label })}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <button
              type="button"
              onClick={() => setPicking(true)}
              className="pressable pop h-10 rounded-xl bg-[var(--surface-card)] px-3.5 text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              {t("change")}
            </button>
            {stage.rightEye && (
              <button
                type="button"
                onClick={() => void share()}
                className="pressable pop inline-flex h-10 items-center gap-1.5 rounded-xl bg-stamp-600 px-3.5 text-sm font-semibold text-white"
              >
                <Share2 className="size-4" aria-hidden />
                {copied ? t("copied") : t("share")}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
