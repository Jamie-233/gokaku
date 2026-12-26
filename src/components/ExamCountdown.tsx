"use client";

import { CalendarCheck, CalendarDays, Scale, Target } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { StudyPlanForm } from "@/components/StudyPlanForm";
import { formatJstDate, nextJlptExam } from "@/domain/jlptSchedule";
import { LANGUAGES } from "@/i18n/languages";
import { Link } from "@/i18n/navigation";
import { daysUntil, type StudyPlan } from "@/practice/plan";
import { useNow, useProgress } from "@/practice/useLearner";
import { usePlanSync } from "@/practice/usePlanSync";

type Display = {
  title: string;
  badge: ReactNode;
  headline: string;
  detail: string | null;
};

function DaysBadge({ daysLeft }: { daysLeft: number }) {
  const t = useTranslations("countdown");
  if (daysLeft === 0) return <CalendarCheck className="size-6" aria-hidden />;
  return (
    <span className="flex flex-col items-center leading-none" role="img" aria-label={t("daysLeft", { count: daysLeft })}>
      <span className="text-2xl font-extrabold tabular-nums" aria-hidden>
        {daysLeft}
      </span>
      <span className="mt-1 text-[0.65rem] font-bold" aria-hidden>
        {t("dayUnit", { count: daysLeft })}
      </span>
    </span>
  );
}

function useCountdownDisplay(plan: StudyPlan | null, now: number | null): Display | null {
  const t = useTranslations("countdown");
  const planT = useTranslations("plan");
  const locale = useLocale();

  if (now === null) return null;
  const hreflang = LANGUAGES[locale].hreflang;

  if (plan) {
    const daysLeft = daysUntil(plan.examDate, now);
    const date = t("date", { date: formatJstDate(plan.examDate, hreflang) });
    const exam = planT("examLabel", { level: plan.level.toUpperCase() });
    if (daysLeft < 0) {
      return { title: planT("title"), badge: <CalendarCheck className="size-6" aria-hidden />, headline: planT("ended"), detail: `${exam} · ${date}` };
    }
    return {
      title: planT("title"),
      badge: <DaysBadge daysLeft={daysLeft} />,
      headline: daysLeft === 0 ? t("today") : date,
      detail: exam,
    };
  }

  const next = nextJlptExam(now);
  if (!next) {
    return { title: planT("title"), badge: <CalendarDays className="size-6" aria-hidden />, headline: planT("prompt"), detail: null };
  }
  const date = t("date", { date: formatJstDate(next.session.examDateIso, hreflang) });
  if (next.daysLeft === 0) {
    return { title: t("title"), badge: <CalendarCheck className="size-6" aria-hidden />, headline: t("today"), detail: date };
  }
  return { title: t("title"), badge: <DaysBadge daysLeft={next.daysLeft} />, headline: date, detail: t(next.session.messageKey) };
}

export function ExamCountdown({ linksToSchedule = true }: { linksToSchedule?: boolean }) {
  const t = useTranslations("countdown");
  const planT = useTranslations("plan");
  usePlanSync();
  const [progress] = useProgress();
  const now = useNow();
  const [editing, setEditing] = useState(false);
  const display = useCountdownDisplay(progress.plan, now);
  if (!display || now === null) return null;
  const { title, badge, headline, detail } = display;
  const plan = progress.plan;

  return (
    <section aria-labelledby="countdown-title" className="card flex flex-col gap-3 p-4">
      <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
          {badge}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="countdown-title" className="text-xs font-bold text-[var(--text-muted)]">
            {title}
          </h2>
          <p className="font-extrabold text-[var(--text-primary)]" aria-live="polite">
            {headline}
          </p>
          <p className="min-h-5 text-sm text-[var(--text-secondary)]">{detail}</p>
        </div>
      </div>
      {editing ? (
        <StudyPlanForm
          plan={plan}
          defaultLevel={progress.goal}
          defaultDate={nextJlptExam(now)?.session.examDateIso ?? null}
          now={now}
          onDone={() => setEditing(false)}
        />
      ) : (
        <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-[var(--border-nav)] pt-3 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-brand-500 underline-offset-4 hover:underline"
          >
            <Target className="size-4" aria-hidden />
            {plan ? planT("edit") : planT("set")}
          </button>
          {linksToSchedule && (
            <Link
              href="/jlpt/schedule"
              className="inline-flex min-h-8 items-center gap-1.5 text-brand-500 underline-offset-4 hover:underline"
            >
              <CalendarDays className="size-4" aria-hidden />
              {t("scheduleLink")}
            </Link>
          )}
          <Link
            href="/jlpt/scoring"
            className="inline-flex min-h-8 items-center gap-1.5 text-brand-500 underline-offset-4 hover:underline"
          >
            <Scale className="size-4" aria-hidden />
            {t("scoringLink")}
          </Link>
        </div>
      )}
    </section>
  );
}
