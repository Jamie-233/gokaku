"use client";

import { ArrowRight, CalendarClock, HardDrive } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { EmptyState } from "@/components/EmptyState";
import { Markup } from "@/components/Markup";
import { SECTION_ICONS, SECTION_TINTS } from "@/components/SectionIcon";
import { Link } from "@/i18n/navigation";
import { REVIEW_INTERVALS, dueReviews } from "@/practice/progress";
import { useNow, useProgress } from "@/practice/useLearner";

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

function relativeTime(locale: string, target: number, now: number): string {
  const diff = target - now;
  const [unit, size] = UNITS.find(([, ms]) => Math.abs(diff) >= ms) ?? UNITS[UNITS.length - 1];
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(Math.round(diff / size), unit);
}

export function MistakesBoard() {
  const t = useTranslations("mistakes");
  const sections = useTranslations("sections");
  const locale = useLocale();
  const [progress] = useProgress();
  const now = useNow();

  if (now === null) return null;

  const items = Object.values(progress.reviews).sort((a, b) => a.dueAt - b.dueAt);
  const due = dueReviews(progress, now);

  if (items.length === 0) {
    return (
      <EmptyState
        mood="happy"
        title={t("emptyTitle")}
        body={t("emptyBody")}
        action={
          <Link href="/jlpt" className="pressable pop mt-2 inline-flex h-12 items-center gap-2 rounded-full bg-brand-500 px-6 font-semibold text-white">
            {t("startPractice")}
            <ArrowRight className="size-5" aria-hidden />
          </Link>
        }
      />
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="mt-1 text-ink-500 dark:text-ink-400">{t("description")}</p>
      </header>

      <section className="relative overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-brand-500 to-amber-500 p-5 text-white shadow-lg shadow-brand-500/25">
        <div className="absolute -end-10 -top-10 size-40 rounded-full bg-white/10" aria-hidden />
        <p className="text-sm font-semibold text-white/80">{t("dueTitle")}</p>
        <p className="mt-1 text-4xl font-extrabold tabular-nums">{t("dueCount", { count: due.length })}</p>
        {due.length > 0 ? (
          <Link
            href="/mistakes/review"
            className="pressable relative mt-4 inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 font-bold text-brand-700"
          >
            {t("startReview")}
            <ArrowRight className="size-5" aria-hidden />
          </Link>
        ) : (
          <p className="mt-3 text-sm text-white/85">{t("nextDue", { time: relativeTime(locale, items[0].dueAt, now) })}</p>
        )}
      </section>

      <ul className="flex flex-col gap-3">
        {items.map((item) => {
          const Icon = SECTION_ICONS[item.section];
          return (
            <li key={item.questionId} className="card flex flex-col gap-3 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 ${SECTION_TINTS[item.section]}`}>
                  <Icon className="size-3.5" aria-hidden />
                  {item.level.toUpperCase()} · {sections(`${item.section}.name`)}
                </span>
                <span className="ms-auto inline-flex items-center gap-1 text-ink-500 dark:text-ink-400">
                  <CalendarClock className="size-3.5" aria-hidden />
                  {item.dueAt <= now ? t("dueNow") : relativeTime(locale, item.dueAt, now)}
                </span>
              </div>
              <Markup text={item.snapshot.stem || item.snapshot.choices[item.snapshot.answer - 1]} className="line-clamp-2 text-lg" />
              <div className="flex items-center gap-1.5" aria-label={t("stage", { stage: item.stage, total: REVIEW_INTERVALS.length })}>
                {REVIEW_INTERVALS.map((_, index) => (
                  <span
                    key={index}
                    className={`h-1.5 flex-1 rounded-full ${index < item.stage ? "bg-success-500" : "bg-ink-200 dark:bg-white/10"}`}
                  />
                ))}
                <span className="ms-2 text-xs font-medium text-ink-500 dark:text-ink-400">{t("misses", { count: item.misses })}</span>
              </div>
            </li>
          );
        })}
      </ul>

      <p className="inline-flex items-center gap-2 text-xs text-ink-500 dark:text-ink-400">
        <HardDrive className="size-3.5" aria-hidden />
        {t("localNote")}
      </p>
    </div>
  );
}
