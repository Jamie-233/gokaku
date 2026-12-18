"use client";

import { ArrowRight, CalendarClock, Cloud, EyeOff, HardDrive } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { EmptyState } from "@/components/EmptyState";
import { Markup } from "@/components/Markup";
import { EXAMS, examOfQuestion, type ExamId } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { examHomeHref } from "@/practice/examContext";
import {
  filterEquals,
  matchesMistakeFilter,
  mistakeFilterKey,
  mistakeFiltersForExam,
  mistakesHref,
  reviewHref,
  type FilterableMistake,
  type MistakeFilter,
} from "@/practice/mistakeFilter";
import { REVIEW_INTERVALS, dueReviews, type Progress } from "@/practice/progress";
import { useNow, useProgress } from "@/practice/useLearner";
import type { CloudMistakeItem, UnavailableMistake } from "@/server/attempts";
import { syncLocalProgress } from "@/server/practiceActions";
import { OriginChip } from "./OriginChip";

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

function TypeFilter({
  exam,
  items,
  active,
}: {
  exam: ExamId;
  items: readonly FilterableMistake[];
  active: MistakeFilter | null;
}) {
  const t = useTranslations("mistakes");
  const sections = useTranslations("sections");
  const toeicT = useTranslations("toeic");
  const filters = mistakeFiltersForExam(exam, items);
  if (filters.length < 2 && active === null) return null;
  const chip = "pressable inline-flex shrink-0 items-center rounded-full px-3 py-1.5 text-xs font-bold";
  const idle = "border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]";
  const on = "bg-brand-500 text-white";
  return (
    <nav aria-label={t("filterLabel")} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      <Link
        href={mistakesHref(exam, null)}
        aria-current={active === null ? "page" : undefined}
        className={`${chip} ${active === null ? on : idle}`}
      >
        {t("filterAll")}
      </Link>
      {filters.map((filter) => {
        const selected = filterEquals(filter, active);
        const label =
          filter.exam === "jlpt"
            ? `${filter.level.toUpperCase()} · ${sections(`${filter.section}.name`)}`
            : toeicT(`parts.${filter.part}.name`);
        return (
          <Link
            key={mistakeFilterKey(filter)}
            href={mistakesHref(exam, filter)}
            aria-current={selected ? "page" : undefined}
            className={`${chip} ${selected ? on : idle}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function UnavailableMistakes({ items }: { items: readonly UnavailableMistake[] }) {
  const t = useTranslations("mistakes");
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="unavailable-mistakes" className="card flex flex-col gap-3 p-4">
      <div className="flex items-start gap-2">
        <EyeOff className="mt-0.5 size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
        <div className="flex flex-col gap-1">
          <h2 id="unavailable-mistakes" className="text-sm font-extrabold">
            {t("unavailableTitle", { count: items.length })}
          </h2>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{t("unavailableBody")}</p>
        </div>
      </div>
      <ul className="flex flex-col divide-y divide-[var(--border-subtle)]">
        {items.map((item) => (
          <li key={item.questionId} className="flex flex-wrap items-center gap-2 py-2 text-xs">
            <span className="font-mono text-[var(--text-secondary)]">{item.questionId}</span>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 py-0.5 font-bold text-[var(--text-secondary)]">
              {t(`unavailableReason.${item.reason}`)}
            </span>
            <span className="ms-auto text-[var(--text-muted)]">{t("misses", { count: item.misses })}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FilteredEmpty() {
  const t = useTranslations("mistakes");
  return <p className="card p-4 text-sm text-[var(--text-secondary)]">{t("filterEmpty")}</p>;
}

type MistakesBoardProps = {
  exam: ExamId;
  cloudItems: CloudMistakeItem[] | null;
  unavailable: readonly UnavailableMistake[];
  userId: string | null;
  filter: MistakeFilter | null;
};

export function MistakesBoard({ exam, cloudItems, unavailable, userId, filter }: MistakesBoardProps) {
  const t = useTranslations("mistakes");
  const examsT = useTranslations("play.exams");
  const locale = useLocale();
  const router = useRouter();
  const [progress] = useProgress();
  const now = useNow();
  const syncingRef = useRef(false);
  const examName = examsT(exam);
  const startHref = examHomeHref(exam);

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
    const examCloudItems = cloudItems.filter((item) => examOfQuestion(item.questionId) === exam);
    const examUnavailable = unavailable.filter((item) => examOfQuestion(item.questionId) === exam);
    if (examCloudItems.length === 0) {
      const empty = (
        <EmptyState
          scene="all-correct"
          title={t("emptyTitle")}
          body={t("emptyBody")}
          action={
            <Link href={startHref} className="pressable pop mt-2 inline-flex h-12 items-center gap-2 rounded-full bg-brand-500 px-6 font-semibold text-white">
              {t("startPractice")}
              <ArrowRight className="size-5" aria-hidden />
            </Link>
          }
        />
      );
      if (examUnavailable.length === 0) return empty;
      return (
        <div className="mx-auto flex max-w-2xl flex-col gap-6">
          {empty}
          <UnavailableMistakes items={examUnavailable} />
        </div>
      );
    }

    const shownCloud = examCloudItems.filter((item) => matchesMistakeFilter(exam, item, filter));
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <header>
          <p className="text-xs font-extrabold tracking-wide text-brand-500">{examName}</p>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t("title")}</h1>
          <p className="mt-1 text-[var(--text-secondary)]">{t("cloudDescription")}</p>
        </header>

        <section className="relative overflow-hidden rounded-[var(--radius-card)] border-[length:var(--pop-border-width)] border-[var(--pop-border-color)] bg-gradient-to-br from-brand-500 to-amber-500 p-5 text-white shadow-[var(--pop-shadow)]">
          <div className="absolute -end-10 -top-10 size-40 rounded-full bg-white/10" aria-hidden />
          <p className="text-sm font-semibold text-white/85">{t("dueTitle")}</p>
          <p className="mt-1 text-4xl font-extrabold tabular-nums">{t("cloudCount", { count: examCloudItems.length })}</p>
          <div className="relative mt-4 flex flex-wrap gap-2.5">
            {filter && shownCloud.length > 0 ? (
              <>
                <Link
                  href={reviewHref(exam, filter)}
                  className="pressable pop inline-flex h-12 items-center gap-2 rounded-full bg-[var(--surface-card)] px-5 font-bold text-[var(--text-primary)]"
                >
                  {t("startFilteredReview", { count: shownCloud.length })}
                  <ArrowRight className="size-5" aria-hidden />
                </Link>
                {shownCloud.length < examCloudItems.length && (
                  <Link
                    href={reviewHref(exam, null)}
                    className="pressable inline-flex h-12 items-center gap-2 rounded-full border border-white/40 bg-white/15 px-5 font-bold text-white hover:bg-white/25"
                  >
                    {t("startAllReview", { count: examCloudItems.length })}
                  </Link>
                )}
              </>
            ) : (
              <Link
                href={reviewHref(exam, null)}
                className="pressable pop inline-flex h-12 items-center gap-2 rounded-full bg-[var(--surface-card)] px-6 font-bold text-[var(--text-primary)]"
              >
                {t("startReview")}
                <ArrowRight className="size-5" aria-hidden />
              </Link>
            )}
          </div>
        </section>

        <TypeFilter exam={exam} items={examCloudItems} active={filter} />

        {shownCloud.length === 0 && <FilteredEmpty />}
        <ul className="flex flex-col gap-3">
          {shownCloud.map((item) => (
            <li key={item.questionId} className="card flex flex-col gap-3 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <OriginChip questionId={item.questionId} />
                <span className="ms-auto text-xs font-medium text-[var(--text-muted)]">
                  {t("misses", { count: item.misses })}
                </span>
              </div>
              <Markup
                text={item.stem || item.choices[0] || item.questionId}
                lang={EXAMS[exam].questionLanguage}
                className="line-clamp-2 text-lg"
              />
            </li>
          ))}
        </ul>

        <UnavailableMistakes items={examUnavailable} />

        <p className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Cloud className="size-3.5" aria-hidden />
          {t("cloudNote")}
        </p>
      </div>
    );
  }

  if (now === null) return null;

  const items = Object.values(progress.reviews)
    .filter((item) => examOfQuestion(item.questionId) === exam)
    .sort((a, b) => a.dueAt - b.dueAt);
  const due = dueReviews(progress, now).filter((item) => examOfQuestion(item.questionId) === exam);
  const dueFiltered = due.filter((item) => matchesMistakeFilter(exam, item, filter));
  const shown = items.filter((item) => matchesMistakeFilter(exam, item, filter));

  if (items.length === 0) {
    return (
      <EmptyState
        scene="all-correct"
        title={t("emptyTitle")}
        body={t("emptyBody")}
        action={
          <Link href={startHref} className="pressable pop mt-2 inline-flex h-12 items-center gap-2 rounded-full bg-brand-500 px-6 font-semibold text-white">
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
        <p className="text-xs font-extrabold tracking-wide text-brand-500">{examName}</p>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="mt-1 text-[var(--text-secondary)]">{t("description")}</p>
      </header>

      <section className="relative overflow-hidden rounded-[var(--radius-card)] border-[length:var(--pop-border-width)] border-[var(--pop-border-color)] bg-gradient-to-br from-brand-500 to-amber-500 p-5 text-white shadow-[var(--pop-shadow)]">
        <div className="absolute -end-10 -top-10 size-40 rounded-full bg-white/10" aria-hidden />
        <p className="text-sm font-semibold text-white/80">{t("dueTitle")}</p>
        <p className="mt-1 text-4xl font-extrabold tabular-nums">{t("dueCount", { count: due.length })}</p>
        {due.length > 0 ? (
          <div className="relative mt-4 flex flex-wrap gap-2.5">
            {filter && dueFiltered.length > 0 ? (
              <>
                <Link
                  href={reviewHref(exam, filter)}
                  className="pressable pop inline-flex h-12 items-center gap-2 rounded-full bg-[var(--surface-card)] px-5 font-bold text-[var(--text-primary)]"
                >
                  {t("startFilteredReview", { count: dueFiltered.length })}
                  <ArrowRight className="size-5" aria-hidden />
                </Link>
                {dueFiltered.length < due.length && (
                  <Link
                    href={reviewHref(exam, null)}
                    className="pressable inline-flex h-12 items-center gap-2 rounded-full border border-white/40 bg-white/15 px-5 font-bold text-white hover:bg-white/25"
                  >
                    {t("startAllReview", { count: due.length })}
                  </Link>
                )}
              </>
            ) : (
              <Link
                href={reviewHref(exam, null)}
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

      <TypeFilter exam={exam} items={items} active={filter} />

      {shown.length === 0 && <FilteredEmpty />}
      <ul className="flex flex-col gap-3">
        {shown.map((item) => (
          <li key={item.questionId} className="card flex flex-col gap-3 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <OriginChip questionId={item.questionId} />
              <span className="ms-auto inline-flex items-center gap-1 text-[var(--text-muted)]">
                <CalendarClock className="size-3.5" aria-hidden />
                {item.dueAt <= now ? t("dueNow") : relativeTime(locale, item.dueAt, now)}
              </span>
            </div>
            <Markup
              text={item.snapshot.stem || item.snapshot.choices[item.snapshot.answer - 1]}
              lang={EXAMS[exam].questionLanguage}
              className="line-clamp-2 text-lg"
            />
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
        ))}
      </ul>

      <p className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <HardDrive className="size-3.5" aria-hidden />
        {t("localNote")}
      </p>
    </div>
  );
}
