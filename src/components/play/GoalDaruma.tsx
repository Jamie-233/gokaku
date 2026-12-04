"use client";

import { Share2, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { LEVELS, type Level } from "@/domain/jlpt";
import { darumaStage, setGoal, solvedCount } from "@/practice/play";
import { updateProgress, useNow, useProgress } from "@/practice/useLearner";
import { Daruma } from "./Daruma";

export function GoalDaruma({ totals }: { totals: Record<Level, number> }) {
  const t = useTranslations("play.goal");
  const [progress] = useProgress();
  const now = useNow();
  const [picking, setPicking] = useState(false);
  const [copied, setCopied] = useState(false);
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
    const url = window.location.origin;
    if (navigator.share) {
      await navigator.share({ text, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    setCopied(true);
  };

  return (
    <section aria-labelledby="goal-title" className="card relative flex flex-col items-center gap-4 overflow-hidden p-5 text-center">
      <div className="flex w-full items-center justify-between">
        <h2 id="goal-title" className="text-base font-bold">
          {t("title")}
          {goal && <span className="ms-2 text-stamp-600">{label}</span>}
        </h2>
        <span className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums text-amber-600">
          <Sparkles className="size-4" aria-hidden />
          {t("xp", { count: progress.xp })}
        </span>
      </div>

      <div className="relative">
        <Daruma key={`${goal}-${stage.rightEye}`} {...stage} happy={stage.rightEye} className="size-32 animate-pop" />
        {stage.rightEye && (
          <span className="absolute -end-6 -top-1 grid size-14 rotate-[-12deg] animate-slam place-items-center rounded-full border-[3px] border-stamp-600 font-serif text-2xl font-bold text-stamp-600">
            合
          </span>
        )}
      </div>

      {!goal ? (
        <div className="flex w-full flex-col gap-3">
          <p className="text-sm text-ink-600 dark:text-ink-300">{t("pick")}</p>
          <div className="grid grid-cols-5 gap-2">
            {LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => choose(level)}
                className="pressable h-12 rounded-xl bg-ink-100 font-bold uppercase hover:bg-stamp-600 hover:text-white dark:bg-white/10"
              >
                {level}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex w-full flex-col gap-2">
          {total === 0 ? (
            <p className="text-sm text-ink-600 dark:text-ink-300">{t("noQuestions")}</p>
          ) : (
            <>
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink-600 dark:text-ink-300">{stage.rightEye ? t("done") : t("hint")}</span>
              </div>
              <div
                role="progressbar"
                aria-label={t("progress", { solved, total })}
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={solved}
                className="h-3 overflow-hidden rounded-full bg-ink-200/70 dark:bg-white/10"
              >
                <div className="h-full rounded-full bg-stamp-600 transition-[width] duration-700" style={{ width: `${(solved / total) * 100}%` }} />
              </div>
              <span className="text-xs tabular-nums text-ink-500">{t("progress", { solved, total })}</span>
            </>
          )}
          <div className="mt-1 flex justify-center gap-2">
            <button type="button" onClick={() => setPicking(true)} className="pressable h-10 rounded-full px-4 text-sm font-semibold text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-white/5">
              {t("change")}
            </button>
            {stage.rightEye && (
              <button type="button" onClick={() => void share()} className="pressable inline-flex h-10 items-center gap-1.5 rounded-full bg-stamp-600 px-4 text-sm font-semibold text-white">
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
