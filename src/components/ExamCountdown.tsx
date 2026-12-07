"use client";

import { CalendarCheck, CalendarClock, CalendarDays, Scale } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { formatJstDate, nextJlptExam } from "@/domain/jlptSchedule";
import { LANGUAGES } from "@/i18n/languages";
import { Link } from "@/i18n/navigation";
import { useNow } from "@/practice/useLearner";

type Display = {
  badge: ReactNode;
  headline: string;
  detail: string | null;
};

function useCountdownDisplay(): Display {
  const t = useTranslations("countdown");
  const schedule = useTranslations("schedule");
  const locale = useLocale();
  const now = useNow();

  if (now === null) {
    return { badge: <CalendarDays className="size-6" aria-hidden />, headline: t("title"), detail: null };
  }

  const next = nextJlptExam(now);
  if (!next) {
    return {
      badge: <CalendarClock className="size-6" aria-hidden />,
      headline: t("pending"),
      detail: t("pendingBody"),
    };
  }

  const date = t("date", { date: formatJstDate(next.session.examDateIso, LANGUAGES[locale].hreflang) });
  if (next.daysLeft === 0) {
    return { badge: <CalendarCheck className="size-6" aria-hidden />, headline: t("today"), detail: date };
  }
  return {
    badge: (
      <span className="flex flex-col items-center leading-none" role="img" aria-label={t("daysLeft", { count: next.daysLeft })}>
        <span className="text-2xl font-extrabold tabular-nums" aria-hidden>
          {next.daysLeft}
        </span>
        <span className="mt-1 text-[0.65rem] font-bold" aria-hidden>
          {t("dayUnit", { count: next.daysLeft })}
        </span>
      </span>
    ),
    headline: date,
    detail: schedule(next.session.messageKey),
  };
}

export function ExamCountdown() {
  const t = useTranslations("countdown");
  const { badge, headline, detail } = useCountdownDisplay();

  return (
    <section aria-labelledby="countdown-title" className="card flex flex-col gap-3 p-4">
      <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
          {badge}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="countdown-title" className="text-xs font-bold text-[var(--text-muted)]">
            {t("title")}
          </h2>
          <p className="font-extrabold text-[var(--text-primary)]" aria-live="polite">
            {headline}
          </p>
          <p className="min-h-5 text-sm text-[var(--text-secondary)]">{detail}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-[var(--border-nav)] pt-3 text-sm font-semibold">
        <Link
          href="/jlpt/schedule"
          className="inline-flex min-h-8 items-center gap-1.5 text-brand-500 underline-offset-4 hover:underline"
        >
          <CalendarDays className="size-4" aria-hidden />
          {t("scheduleLink")}
        </Link>
        <Link
          href="/jlpt/scoring"
          className="inline-flex min-h-8 items-center gap-1.5 text-brand-500 underline-offset-4 hover:underline"
        >
          <Scale className="size-4" aria-hidden />
          {t("scoringLink")}
        </Link>
      </div>
    </section>
  );
}
