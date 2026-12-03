"use client";

import { ArrowRight, Flame, Moon, NotebookPen } from "lucide-react";
import { useTranslations } from "next-intl";
import { Hanko } from "./Hanko";
import { Link } from "@/i18n/navigation";
import { DAILY_GOAL, answeredToday, dayStreak, dueReviews, jstHour } from "@/practice/progress";
import { useNow, useProgress } from "@/practice/useLearner";

function GoalRing({ value }: { value: number }) {
  const circumference = 2 * Math.PI * 22;
  const ratio = Math.min(value / DAILY_GOAL, 1);
  return (
    <svg viewBox="0 0 52 52" className="size-14 -rotate-90" aria-hidden>
      <circle cx="26" cy="26" r="22" fill="none" strokeWidth="6" className="stroke-ink-200 dark:stroke-white/10" />
      <circle
        cx="26"
        cy="26"
        r="22"
        fill="none"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - ratio)}
        className={`transition-[stroke-dashoffset] duration-700 ${ratio >= 1 ? "stroke-success-500" : "stroke-brand-500"}`}
      />
    </svg>
  );
}

export function DailyCard() {
  const t = useTranslations("daily");
  const [progress] = useProgress();
  const now = useNow();
  if (now === null) return <div className="card h-[100px]" aria-hidden />;

  const today = answeredToday(progress, now);
  const streak = dayStreak(progress, now);
  const due = dueReviews(progress, now).length;
  const night = jstHour(now) < 5;

  return (
    <div className="flex flex-col gap-3">
      {night && (
        <div className="flex animate-rise items-center gap-3 rounded-[var(--radius-card)] bg-indigo-950 p-4 text-indigo-100">
          <Hanko mood="sleepy" className="size-12 shrink-0 text-white" />
          <p className="flex-1 text-sm">{t("night")}</p>
          <Moon className="size-5 text-amber-200" aria-hidden />
        </div>
      )}
      <div className="card grid grid-cols-3 divide-x divide-ink-100 dark:divide-white/5">
        <div className="flex flex-col items-center justify-center gap-1 p-3 sm:p-4">
          <span className="relative grid place-items-center">
            <GoalRing value={today} />
            <span className="absolute text-sm font-extrabold tabular-nums">
              {Math.min(today, DAILY_GOAL)}/{DAILY_GOAL}
            </span>
          </span>
          <span className="text-center text-xs text-ink-500 dark:text-ink-400">{t("goal")}</span>
        </div>
        <div className="flex flex-col items-center justify-center gap-1 p-3 sm:p-4">
          <span className={`inline-flex items-center gap-1 text-2xl font-extrabold tabular-nums ${streak > 0 ? "text-orange-500" : "text-ink-300 dark:text-ink-600"}`}>
            <Flame className={`size-6 ${streak > 0 ? "animate-float" : ""}`} aria-hidden />
            {streak}
          </span>
          <span className="text-xs text-ink-500 dark:text-ink-400">{t("streak")}</span>
        </div>
        <Link href="/mistakes" className="group flex flex-col items-center justify-center gap-1 p-3 sm:p-4">
          <span className="inline-flex items-center gap-1 text-2xl font-extrabold tabular-nums text-brand-600 dark:text-brand-300">
            <NotebookPen className="size-5" aria-hidden />
            {due}
          </span>
          <span className="inline-flex items-center gap-0.5 text-xs text-ink-500 dark:text-ink-400">
            {t("due")}
            <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </span>
        </Link>
      </div>
    </div>
  );
}
