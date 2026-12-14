"use client";

import { ArrowRight, CalendarClock, Cloud, HardDrive } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { EmptyState } from "@/components/EmptyState";
import { Markup } from "@/components/Markup";
import { EXAMS, examOfQuestion } from "@/domain/exams";
import { OriginChip } from "./OriginChip";
import { Link } from "@/i18n/navigation";
import { matchesType, mistakeTypes, mistakesHref, reviewHref, type MistakeType } from "@/practice/mistakeFilter";
import { REVIEW_INTERVALS, dueReviews, type Progress } from "@/practice/progress";
import { useNow, useProgress } from "@/practice/useLearner";
import type { CloudMistakeItem } from "@/server/attempts";
import { syncLocalProgress } from "@/server/practiceActions";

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

function buildLocalSyncEntries(progress: Progress) {
  const entries: { questionId: string; choice: number; correct: boolean }[] = [];
  for (const item of Object.values(progress.reviews)) {
    const wrongChoice = item.snapshot.answer === 1 ? 2 : 1;
    entries.push({ questionId: item.questionId, choice: wrongChoice, correct: false });
  }
  for (const questionId of Object.keys(progress.solved)) {
    if (progress.reviews[questionId]) continue;
    entries.push({ questionId, choice: 1, correct: true });
  }
  return entries;
}

function buildSyncSignature(entries: readonly { questionId: string; correct: boolean }[]): string {
  return entries
    .map((entry) => `${entry.questionId}:${entry.correct ? 1 : 0}`)
    .sort()
    .join(",");
}

function TypeFilter({ items, active }: { items: readonly { level: string; section: string }[]; active: MistakeType | null }) {
  const t = useTranslations("mistakes");
  const sections = useTranslations("sections");
  const types = mistakeTypes(items);
  if (types.length < 2 && active === null) return null;
  const chip = "pressable inline-flex shrink-0 items-center rounded-full px-3 py-1.5 text-xs font-bold";
  const idle = "border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]";
  const on = "bg-brand-500 text-white";
  return (
    <nav aria-label={t("filterLabel")} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      <Link href={mistakesHref(null)} aria-current={active === null ? "page" : undefined} className={`${chip} ${active === null ? on : idle}`}>
        {t("filterAll")}
      </Link>
      {types.map((type) => {
        const selected = active !== null && matchesType(type, active);
        return (
          <Link
            key={`${type.level}:${type.section}`}
            href={mistakesHref(type)}
            aria-current={selected ? "page" : undefined}
            className={`${chip} ${selected ? on : idle}`}
          >
            {type.level.toUpperCase()} · {sections(`${type.section}.name`)}
          </Link>
        );
      })}
    </nav>
  );
}

function FilteredEmpty() {
  const t = useTranslations("mistakes");
  return <p className="card p-4 text-sm text-[var(--text-secondary)]">{t("filterEmpty")}</p>;
}

type MistakesBoardProps = {
  cloudItems: CloudMistakeItem[] | null;
  userId: string | null;
  type: MistakeType | null;
};

export function MistakesBoard({ cloudItems, userId, type }: MistakesBoardProps) {
  const t = useTranslations("mistakes");
  const locale = useLocale();
  const router = useRouter();
  const [progress] = useProgress();
  const now = useNow();
  const syncingRef = useRef(false);

  useEffect(() => {
    if (!userId || cloudItems === null || syncingRef.current) return;
    const entries = buildLocalSyncEntries(progress);
    if (entries.length === 0) return;
    const marker = `gokaku:synced:${userId}`;
    const signature = buildSyncSignature(entries);
    if (window.localStorage.getItem(marker) === signature) return;
    syncingRef.current = true;
    void syncLocalProgress(entries)
      .then((result) => {
        if (!result.ok) return;
        window.localStorage.setItem(marker, signature);
        if (result.synced > 0) router.refresh();
      })
      .catch(() => undefined)
      .finally(() => {
        syncingRef.current = false;
      });
  }, [userId, cloudItems, progress, router]);

  if (cloudItems !== null) {
    if (cloudItems.length === 0) {
      return (
        <EmptyState
          scene="all-correct"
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

    const shownCloud = cloudItems.filter((item) => matchesType(item, type));
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <header>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t("title")}</h1>
          <p className="mt-1 text-[var(--text-secondary)]">{t("cloudDescription")}</p>
        </header>

        <section className="relative overflow-hidden rounded-[var(--radius-card)] border-[length:var(--pop-border-width)] border-[var(--pop-border-color)] bg-gradient-to-br from-brand-500 to-amber-500 p-5 text-white shadow-[var(--pop-shadow)]">
          <div className="absolute -end-10 -top-10 size-40 rounded-full bg-white/10" aria-hidden />
          <p className="text-sm font-semibold text-white/85">{t("dueTitle")}</p>
          <p className="mt-1 text-4xl font-extrabold tabular-nums">{t("cloudCount", { count: cloudItems.length })}</p>
          <div className="relative mt-4 flex flex-wrap gap-2.5">
            {type && shownCloud.length > 0 ? (
              <>
                <Link
                  href={reviewHref(type)}
                  className="pressable pop inline-flex h-12 items-center gap-2 rounded-full bg-[var(--surface-card)] px-5 font-bold text-[var(--text-primary)]"
                >
                  {t("startFilteredReview", { count: shownCloud.length })}
                  <ArrowRight className="size-5" aria-hidden />
                </Link>
                {shownCloud.length < cloudItems.length && (
                  <Link
                    href={reviewHref(null)}
                    className="pressable inline-flex h-12 items-center gap-2 rounded-full border border-white/40 bg-white/15 px-5 font-bold text-white hover:bg-white/25"
                  >
                    {t("startAllReview", { count: cloudItems.length })}
                  </Link>
                )}
              </>
            ) : (
              <Link
                href={reviewHref(null)}
                className="pressable pop inline-flex h-12 items-center gap-2 rounded-full bg-[var(--surface-card)] px-6 font-bold text-[var(--text-primary)]"
              >
                {t("startReview")}
                <ArrowRight className="size-5" aria-hidden />
              </Link>
            )}
          </div>
        </section>

        <TypeFilter items={cloudItems} active={type} />

        {shownCloud.length === 0 && <FilteredEmpty />}
        <ul className="flex flex-col gap-3">
          {shownCloud.map((item) => {
            return (
              <li key={item.questionId} className="card flex flex-col gap-3 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <OriginChip questionId={item.questionId} />
                  <span className="ms-auto text-xs font-medium text-[var(--text-muted)]">
                    {t("misses", { count: item.misses })}
                  </span>
                </div>
                <Markup text={item.stem || item.choices[0] || item.questionId} lang={EXAMS[examOfQuestion(item.questionId)].questionLanguage} className="line-clamp-2 text-lg" />
              </li>
            );
          })}
        </ul>

        <p className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Cloud className="size-3.5" aria-hidden />
          {t("cloudNote")}
        </p>
      </div>
    );
  }

  if (now === null) return null;

  const items = Object.values(progress.reviews).sort((a, b) => a.dueAt - b.dueAt);
  const due = dueReviews(progress, now);
  const dueFiltered = due.filter((item) => matchesType(item, type));
  const shown = items.filter((item) => matchesType(item, type));

  if (items.length === 0) {
    return (
      <EmptyState
        scene="all-correct"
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
        <p className="mt-1 text-[var(--text-secondary)]">{t("description")}</p>
      </header>

      <section className="relative overflow-hidden rounded-[var(--radius-card)] border-[length:var(--pop-border-width)] border-[var(--pop-border-color)] bg-gradient-to-br from-brand-500 to-amber-500 p-5 text-white shadow-[var(--pop-shadow)]">
        <div className="absolute -end-10 -top-10 size-40 rounded-full bg-white/10" aria-hidden />
        <p className="text-sm font-semibold text-white/80">{t("dueTitle")}</p>
        <p className="mt-1 text-4xl font-extrabold tabular-nums">{t("dueCount", { count: due.length })}</p>
        {due.length > 0 ? (
          <div className="relative mt-4 flex flex-wrap gap-2.5">
            {type && dueFiltered.length > 0 ? (
              <>
                <Link
                  href={reviewHref(type)}
                  className="pressable pop inline-flex h-12 items-center gap-2 rounded-full bg-[var(--surface-card)] px-5 font-bold text-[var(--text-primary)]"
                >
                  {t("startFilteredReview", { count: dueFiltered.length })}
                  <ArrowRight className="size-5" aria-hidden />
                </Link>
                {dueFiltered.length < due.length && (
                  <Link
                    href={reviewHref(null)}
                    className="pressable inline-flex h-12 items-center gap-2 rounded-full border border-white/40 bg-white/15 px-5 font-bold text-white hover:bg-white/25"
                  >
                    {t("startAllReview", { count: due.length })}
                  </Link>
                )}
              </>
            ) : (
              <Link
                href={reviewHref(null)}
                className="pressable pop inline-flex h-12 items-center gap-2 rounded-full bg-[var(--surface-card)] px-6 font-bold text-[var(--text-primary)]"
              >
                {t("startReview")}
                <ArrowRight className="size-5" aria-hidden />
              </Link>
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm text-white/85">{t("nextDue", { time: relativeTime(locale, items[0].dueAt, now) })}</p>
        )}
      </section>

      <TypeFilter items={items} active={type} />

      {shown.length === 0 && <FilteredEmpty />}
      <ul className="flex flex-col gap-3">
        {shown.map((item) => {
          return (
            <li key={item.questionId} className="card flex flex-col gap-3 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <OriginChip questionId={item.questionId} />
                <span className="ms-auto inline-flex items-center gap-1 text-[var(--text-muted)]">
                  <CalendarClock className="size-3.5" aria-hidden />
                  {item.dueAt <= now ? t("dueNow") : relativeTime(locale, item.dueAt, now)}
                </span>
              </div>
              <Markup text={item.snapshot.stem || item.snapshot.choices[item.snapshot.answer - 1]} lang={EXAMS[examOfQuestion(item.questionId)].questionLanguage} className="line-clamp-2 text-lg" />
              <div className="flex items-center gap-1.5" aria-label={t("stage", { stage: item.stage, total: REVIEW_INTERVALS.length })}>
                {REVIEW_INTERVALS.map((_, index) => (
                  <span
                    key={index}
                    className={`h-1.5 flex-1 rounded-full ${index < item.stage ? "bg-success-500" : "bg-[var(--surface-subtle)]"}`}
                  />
                ))}
                <span className="ms-2 text-xs font-medium text-[var(--text-muted)]">{t("misses", { count: item.misses })}</span>
              </div>
            </li>
          );
        })}
      </ul>

      <p className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <HardDrive className="size-3.5" aria-hidden />
        {t("localNote")}
      </p>
    </div>
  );
}
