"use client";

import { ArrowRight, Flame, Lock, NotebookPen, RotateCcw, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { ShareCardButton } from "@/components/ShareCardModal";
import { Burst } from "@/components/fx/Burst";
import { WasureArt } from "@/components/wasure/WasureArt";
import { WasureSays } from "@/components/wasure/WasureSays";
import { Link } from "@/i18n/navigation";
import { examFromPathname, examPricingHref } from "@/practice/examContext";
import { scoreOf, type AnswerResult } from "@/practice/session";

type SessionResultsProps = {
  results: AnswerResult[];
  bestStreak: number;
  lockedCount: number;
  exitHref: string;
  onRestart: (onlyWrong: boolean) => void;
  followup?: ReactNode;
  startedAt?: number;
  masteredCount?: number | null;
  nextSectionHref?: string;
  nextSectionLabel?: string;
};

function ScoreRing({ ratio }: { ratio: number }) {
  const circumference = 2 * Math.PI * 52;
  return (
    <svg viewBox="0 0 120 120" className="size-40 -rotate-90" aria-hidden>
      <circle cx="60" cy="60" r="52" fill="none" strokeWidth="12" className="stroke-[var(--surface-subtle)]" />
      <circle
        cx="60"
        cy="60"
        r="52"
        fill="none"
        strokeWidth="12"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - ratio)}
        className="stroke-success-500 transition-[stroke-dashoffset] duration-1000 ease-out"
      />
    </svg>
  );
}

export function SessionResults({
  results,
  bestStreak,
  lockedCount,
  exitHref,
  onRestart,
  followup,
  startedAt,
  masteredCount = null,
  nextSectionHref,
  nextSectionLabel,
}: SessionResultsProps) {
  const t = useTranslations("results");
  const wasure = useTranslations("wasure");
  const shareT = useTranslations("shareCard");
  const pricingHref = examPricingHref(examFromPathname(exitHref));
  const { correct, total, ratio } = scoreOf(results);
  const perfect = total > 0 && correct === total;
  const wrongCount = total - correct;
  const scene = perfect ? "all-correct" : ratio >= 0.6 ? "body-normal" : "wrong-answer";
  const line = perfect ? wasure("allCorrect") : ratio >= 0.6 ? null : wasure("wrongAnswer");
  const headline = perfect ? t("perfect") : ratio >= 0.6 ? t("great") : t("keepGoing");
  const accuracy = total > 0 ? Math.round(ratio * 100) : 0;
  const [seconds] = useState(() => (startedAt ? Math.max(0, Math.round((Date.now() - startedAt) / 1000)) : null));
  const stats = [
    [t("statAnswered"), String(total)],
    [t("statAccuracy"), `${accuracy}%`],
    ...(seconds === null ? [] : [[t("statTime"), `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`]]),
    [t("statWrong"), String(wrongCount)],
    ...(masteredCount === null ? [] : [[t("statMastered"), String(masteredCount)]]),
  ];

  const shareData = {
    eyebrow: shareT("practiceLabel"),
    headline,
    scoreText: `${correct} / ${total}`,
    subline: `${accuracy}% · ${shareT("streakLabel", { count: bestStreak })}`,
    passed: ratio >= 0.6,
    details: [],
  };

  return (
    <div className="mx-auto flex max-w-md animate-rise flex-col items-center gap-6 text-center">
      <div className="relative grid place-items-center">
        <ScoreRing ratio={ratio} />
        <div className="absolute flex flex-col items-center">
          <span className="text-4xl font-extrabold tabular-nums">{correct}</span>
          <span className="text-sm font-medium text-[var(--text-muted)]">/ {total}</span>
        </div>
        {perfect && (
          <>
            <span
              lang="ja"
              aria-hidden
              className="absolute -end-8 -top-2 grid size-20 animate-slam place-items-center rounded-2xl border-4 border-stamp-500 bg-[var(--surface-card)]/90 text-2xl font-black text-stamp-500 [animation-delay:500ms]"
            >
              合格
            </span>
            <Burst seed={7} count={40} />
          </>
        )}
      </div>
      <div className="flex items-center gap-3">
        <WasureArt
          scene={scene}
          className={`size-24 shrink-0 origin-bottom ${perfect ? "animate-wasure-starve" : "animate-wasure-gulp"}`}
        />
        <div className="flex flex-col items-start gap-2 text-start">
          <h1 className="text-2xl font-extrabold tracking-tight">{headline}</h1>
          <p className="inline-flex items-center gap-1 text-sm font-medium text-[var(--text-muted)]">
            <Flame className="size-4 text-orange-500" aria-hidden />
            {t("bestStreak", { count: bestStreak })}
          </p>
          {line && <WasureSays line={line} />}
        </div>
      </div>
      <dl className="grid w-full grid-cols-3 gap-2 sm:grid-cols-5">
        {stats.map(([label, value]) => (
          <div key={label} className="card flex flex-col gap-0.5 px-2 py-3 [&>dd]:m-0">
            <dt className="order-2 text-xs font-semibold text-[var(--text-secondary)]">{label}</dt>
            <dd className="text-2xl font-extrabold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {wrongCount > 0 && (
        <p className="inline-flex items-center gap-2 rounded-full bg-brand-500/15 px-4 py-2 text-sm font-medium text-brand-700 dark:text-brand-200">
          <NotebookPen className="size-4" aria-hidden />
          {t("addedToReview", { count: wrongCount })}
        </p>
      )}
      {followup}
      <div className="flex w-full flex-col gap-3">
        {wrongCount > 0 && (
          <button
            type="button"
            onClick={() => onRestart(true)}
            className="pressable pop flex h-14 items-center justify-center gap-2 rounded-2xl bg-brand-500 text-lg font-bold text-white"
          >
            <RotateCcw className="size-5" aria-hidden />
            {t("retryWrong", { count: wrongCount })}
          </button>
        )}
        <button
          type="button"
          onClick={() => onRestart(false)}
          className={`pressable flex h-14 items-center justify-center gap-2 rounded-2xl text-lg font-bold ${
            wrongCount > 0
              ? "border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              : "pop bg-brand-500 text-white"
          }`}
        >
          <RotateCcw className="size-5" aria-hidden />
          {t("restart")}
        </button>
        <ShareCardButton data={shareData} filename="gokaku-practice" />
        {nextSectionHref && nextSectionLabel && (
          <Link
            href={nextSectionHref}
            className="pressable flex h-12 items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 font-bold text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            {t("nextSection", { section: nextSectionLabel })}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
        <Link
          href={exitHref}
          className="pressable flex h-12 items-center justify-center gap-2 rounded-2xl font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
        >
          <Undo2 className="size-5" aria-hidden />
          {t("back")}
        </Link>
      </div>
      {lockedCount > 0 && pricingHref && (
        <div className="card flex w-full flex-col gap-3 p-4 text-start sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-[var(--border-strong)] bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
              <Lock className="size-5" aria-hidden />
            </span>
            <p className="text-sm font-medium text-[var(--text-secondary)]">{t("locked", { count: lockedCount })}</p>
          </div>
          <Link
            href={pricingHref}
            className="pressable pop inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-brand-500 px-4 text-sm font-bold text-white sm:ms-auto"
          >
            {t("unlockCta")}
          </Link>
        </div>
      )}
    </div>
  );
}
