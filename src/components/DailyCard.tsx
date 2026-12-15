"use client";

import { ArrowRight, Flame, Moon, NotebookPen } from "lucide-react";
import { useTranslations } from "next-intl";
import { WasureArt } from "@/components/wasure/WasureArt";
import { WasureFace } from "@/components/wasure/WasureFace";
import { WasureSays } from "@/components/wasure/WasureSays";
import { Link } from "@/i18n/navigation";
import type { ExamId } from "@/domain/exams";
import { examMistakesHref } from "@/practice/examContext";
import { DAILY_GOAL, answeredToday, dayStreak, dueReviewsForExam, jstHour } from "@/practice/progress";
import { planStatus, solvedForPlan } from "@/practice/plan";
import { useNow, useProgress } from "@/practice/useLearner";

function GoalRing({ value, goal }: { value: number; goal: number }) {
  const circumference = 2 * Math.PI * 22;
  const ratio = Math.min(value / goal, 1);
  return (
    <svg viewBox="0 0 52 52" className="size-14 -rotate-90" aria-hidden>
      <circle cx="26" cy="26" r="22" fill="none" strokeWidth="6" className="stroke-[var(--surface-subtle)]" />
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

export function DailyCard({ exam, totals }: { exam: ExamId; totals?: Record<string, number> }) {
  const t = useTranslations("daily");
  const wasure = useTranslations("wasure");
  const [progress] = useProgress();
  const now = useNow();
  if (now === null) return null;

  const today = answeredToday(progress, now);
  const streak = dayStreak(progress, now);
  const due = dueReviewsForExam(progress, exam, now).length;
  const night = jstHour(now) < 5;
  const plan = exam === "jlpt" && totals ? progress.plan : null;
  const status = plan && totals ? planStatus(plan, totals[plan.level] ?? 0, solvedForPlan(progress.solved, plan), now) : null;
  const active = status?.kind === "active" ? status : null;
  const goal = active?.target ?? DAILY_GOAL;
  const hasActivity = today > 0 || streak > 0 || due > 0 || active !== null;
  const mistakesHref = examMistakesHref(exam);

  if (!hasActivity && !night) return null;

  return (
    <div className="flex flex-col gap-3">
      {night && (
        <div className="flex animate-rise items-center gap-3 rounded-[var(--radius-card)] bg-indigo-950 p-4 text-indigo-100">
          <WasureFace mood="sleepy" className="size-12 shrink-0" />
          <p className="flex-1 text-sm">{t("night")}</p>
          <Moon className="size-5 text-amber-200" aria-hidden />
        </div>
      )}
      {hasActivity && (
        <div className="card grid grid-cols-3 divide-x divide-[var(--border-nav)]">
          <div className="flex flex-col items-center justify-center gap-1 p-3 sm:p-4">
            <span className="relative grid place-items-center">
              <GoalRing value={today} goal={goal} />
              <span className="absolute text-sm font-extrabold tabular-nums">
                {Math.min(today, goal)}/{goal}
              </span>
            </span>
            <span className="text-center text-xs text-[var(--text-muted)]">
              {active ? t("planGoal", { days: active.daysLeft, target: active.target }) : t("goal")}
            </span>
          </div>
          <div className="flex flex-col items-center justify-center gap-1 p-3 sm:p-4">
            <span className={`inline-flex items-center gap-1 text-2xl font-extrabold tabular-nums ${streak > 0 ? "text-orange-500" : "text-[var(--text-muted)]"}`}>
              <Flame className={`size-6 ${streak > 0 ? "animate-float" : ""}`} aria-hidden />
              {streak}
            </span>
            <span className="text-xs text-[var(--text-muted)]">{t("streak")}</span>
          </div>
          <Link href={mistakesHref} className="group flex flex-col items-center justify-center gap-1 p-3 sm:p-4">
            <span className="inline-flex items-center gap-1 text-2xl font-extrabold tabular-nums text-brand-500">
              <NotebookPen className="size-5" aria-hidden />
              {due}
            </span>
            <span className="inline-flex items-center gap-0.5 text-xs text-[var(--text-muted)] group-hover:text-[var(--text-primary)]">
              {t("due")}
              <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </span>
          </Link>
        </div>
      )}
      {due > 0 && (
        <Link href={mistakesHref} className="group flex animate-rise items-center gap-2 self-start">
          <WasureArt scene="eat-words" className="size-16 shrink-0 origin-bottom animate-wasure-idle" />
          <WasureSays line={wasure("eatWords")} />
        </Link>
      )}
    </div>
  );
}
