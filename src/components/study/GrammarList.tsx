"use client";

import { BookOpen, Calendar, Flame, HelpCircle, Lock, Search, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { exampleAudioId } from "@/audio/keys";
import { PlaybackRateButton } from "@/components/audio/PlaybackRateButton";
import { Markup } from "@/components/Markup";
import type { LanguageCode } from "@/i18n/languages";
import { Link } from "@/i18n/navigation";
import { pickLocalizedText, type FrequencyTier, type GrammarEntry, type StudyStatus } from "@/study/model";
import {
  buildSrsQueue,
  isSrsDue,
  memoryStrength,
  studyStatusFromSrs,
  type MemoryStrength,
  type SrsRating,
} from "@/study/srs";
import { useStudyProgress } from "@/study/useStudyProgress";
import { useStudySrs, useStudyUrlMode } from "@/study/useStudySrs";
import { SpeakButton } from "./SpeakButton";
import { SrsReviewPanel } from "./SrsReviewPanel";
import { StudyQuizPanel } from "./StudyQuizPanel";

function freqBadgeStyle(tier: FrequencyTier): string {
  if (tier === "high") return "bg-brand-500/15 text-brand-500 border-brand-500/30";
  if (tier === "medium") return "bg-[var(--highlight-bg)] text-[var(--highlight-text)] border-[var(--border-strong)]";
  return "bg-[var(--surface-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)]";
}

function strengthBadgeStyle(strength: MemoryStrength): string {
  if (strength === "strong") return "border-success-500/40 bg-success-500/15 text-success-600 dark:text-success-500";
  if (strength === "medium") return "border-brand-500/40 bg-brand-500/15 text-brand-500";
  if (strength === "weak") return "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300";
  return "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)]";
}

type GrammarListProps = {
  entries: GrammarEntry[];
  initialProgress: Record<string, StudyStatus>;
  lockedCount: number;
  signedIn: boolean;
};

export function GrammarList({ entries, initialProgress, lockedCount, signedIn }: GrammarListProps) {
  const t = useTranslations("study");
  const loopT = useTranslations("studyLoop");
  const locale = useLocale() as LanguageCode;
  const urlMode = useStudyUrlMode();
  const [selectedMode, setMode] = useState<"list" | "review" | "quiz" | null>(null);
  const mode: "list" | "review" | "quiz" =
    selectedMode ?? (urlMode === "review" || urlMode === "quiz" ? urlMode : "list");
  const [freq, setFreq] = useState<"all" | FrequencyTier>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | StudyStatus>("all");
  const [query, setQuery] = useState("");
  const [progress, updateStatus, assignStatus] = useStudyProgress("grammar", initialProgress, signedIn);
  const [srs, reviewSrs] = useStudySrs("grammar", signedIn);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const handleSrsGrade = useCallback(
    (id: string, rating: SrsRating) => {
      const card = reviewSrs(id, rating);
      assignStatus(id, studyStatusFromSrs(card, rating));
      setNowMs(Date.now());
    },
    [reviewSrs, assignStatus],
  );

  const dueCount = useMemo(
    () => buildSrsQueue(entries, srs, progress, nowMs).due.length,
    [entries, srs, progress, nowMs],
  );

  const deckLevel = entries[0]?.level ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (freq !== "all" && entry.frequencyTier !== freq) return false;
      if (statusFilter !== "all" && progress[entry.id] !== statusFilter) return false;
      if (!q) return true;
      const meaning = pickLocalizedText(entry.meaning, locale).toLowerCase();
      return (
        entry.pattern.toLowerCase().includes(q) ||
        entry.connection.toLowerCase().includes(q) ||
        meaning.includes(q)
      );
    });
  }, [entries, freq, statusFilter, query, progress, locale]);

  const masteredCount = entries.filter((entry) => progress[entry.id] === "mastered").length;
  const learningCount = entries.filter((entry) => progress[entry.id] === "learning").length;

  return (
    <div className="flex flex-col gap-5">
      <div className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1">
            <button
              type="button"
              onClick={() => setMode("list")}
              className={`pressable inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                mode === "list"
                  ? "bg-brand-500 text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <BookOpen className="size-3.5" aria-hidden />
              {t("modeList")}
            </button>
            <button
              type="button"
              onClick={() => setMode("review")}
              className={`pressable inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                mode === "review"
                  ? "bg-brand-500 text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Sparkles className="size-3.5" aria-hidden />
              {loopT("modeReview")}
              {dueCount > 0 && (
                <span className="rounded-full bg-white/20 px-1.5 py-0.2 text-[10px] font-extrabold tabular-nums">
                  {dueCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setMode("quiz")}
              className={`pressable inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                mode === "quiz"
                  ? "bg-brand-500 text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <HelpCircle className="size-3.5" aria-hidden />
              {loopT("modeQuiz")}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-bold text-[var(--text-secondary)]">
              {t("progressSummary", { mastered: masteredCount, learning: learningCount })}
            </p>
            {deckLevel && (
              <Link
                href={`/jlpt/${deckLevel}/plan`}
                className="pressable inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)] hover:border-brand-500"
              >
                <Calendar className="size-3.5 text-brand-500" aria-hidden />
                {loopT("planShortcut")}
              </Link>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {(["all", "high", "medium", "low"] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setFreq(tier)}
                className={`pressable inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold ${
                  freq === tier
                    ? "border-brand-500 bg-brand-500 text-white"
                    : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                {tier === "high" && <Flame className="size-3" aria-hidden />}
                {tier === "all"
                  ? t("freqAll")
                  : tier === "high"
                    ? t("freqHigh")
                    : tier === "medium"
                      ? t("freqMedium")
                      : t("freqLow")}
              </button>
            ))}
            <span className="h-4 w-px bg-[var(--border-subtle)]" aria-hidden />
            {(["all", "learning", "mastered"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`pressable rounded-full border px-3 py-1 text-xs font-bold ${
                  statusFilter === status
                    ? "border-[var(--border-strong)] bg-[var(--highlight-bg)] text-[var(--highlight-text)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                {status === "all"
                  ? t("statusAll")
                  : status === "learning"
                    ? t("statusLearning")
                    : t("statusMastered")}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5">
            <Search className="size-4 text-[var(--text-muted)]" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("searchPlaceholder")}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
          <PlaybackRateButton />
        </div>
      </div>

      {mode === "review" ? (
        <SrsReviewPanel
          kind="grammar"
          entries={entries}
          srs={srs}
          progress={progress}
          onGrade={handleSrsGrade}
        />
      ) : mode === "quiz" ? (
        <StudyQuizPanel
          kind="grammar"
          entries={entries}
          srs={srs}
          progress={progress}
          onGrade={handleSrsGrade}
        />
      ) : filtered.length === 0 ? (
        <p className="card p-8 text-center text-sm text-[var(--text-secondary)]">{t("emptyFilter")}</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {filtered.map((entry) => {
            const status = progress[entry.id];
            const card = srs[entry.id];
            const strength = memoryStrength(card, status);
            const due = isSrsDue(card, nowMs);
            const meaning = pickLocalizedText(entry.meaning, locale);
            const usage = pickLocalizedText(entry.usageNotes, locale);
            return (
              <li key={entry.id} className="card flex flex-col gap-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 lang="ja" className="text-xl font-extrabold sm:text-2xl">
                        {entry.pattern}
                      </h2>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${freqBadgeStyle(entry.frequencyTier)}`}>
                        {entry.frequencyTier === "high"
                          ? t("freqHigh")
                          : entry.frequencyTier === "medium"
                            ? t("freqMedium")
                            : t("freqLow")}
                      </span>
                      {strength !== "new" && (
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${strengthBadgeStyle(strength)}`}>
                          {due ? loopT("badgeDue") : loopT(`strength_${strength}`)}
                        </span>
                      )}
                      {entry.lessonNo && (
                        <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                          {t("lessonBadge", { lesson: entry.lessonNo })}
                        </span>
                      )}
                    </div>
                    {entry.connection && (
                      <p className="mt-2 inline-block rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-bold text-[var(--text-secondary)]">
                        {t("connectionLabel")}: <span lang="ja">{entry.connection}</span>
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateStatus(entry.id, "learning")}
                      aria-pressed={status === "learning"}
                      className={`pressable rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
                        status === "learning"
                          ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                      }`}
                    >
                      {t("learningBadge")}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateStatus(entry.id, "mastered")}
                      aria-pressed={status === "mastered"}
                      className={`pressable rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
                        status === "mastered"
                          ? "border-success-500 bg-success-500/15 text-success-600 dark:text-success-500"
                          : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                      }`}
                    >
                      {t("masteredBadge")}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-3.5">
                  <div>
                    <span className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">
                      {t("meaningLabel")}
                    </span>
                    <p className="mt-0.5 text-base font-bold">{meaning}</p>
                  </div>
                  {usage && (
                    <div>
                      <span className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">
                        {t("usageLabel")}
                      </span>
                      <p className="mt-1 rounded-xl bg-[var(--surface-subtle)] p-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {usage}
                      </p>
                    </div>
                  )}
                  {entry.examples.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">
                        {t("examplesLabel")}
                      </span>
                      <ul className="flex flex-col gap-2">
                        {entry.examples.map((example, idx) => {
                          const translation = pickLocalizedText(example.translations, locale);
                          return (
                            <li
                              key={`${entry.id}-ex-${idx}`}
                              className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3"
                            >
                              <SpeakButton
                                audioId={exampleAudioId(entry.id, idx)}
                                fallbackText={example.ja}
                                label={t("listenExample")}
                                size="sm"
                              />
                              <div className="min-w-0 flex-1">
                                <Markup text={example.ja} className="block text-base leading-relaxed font-medium" />
                                {translation && (
                                  <p className="mt-1 text-sm text-[var(--text-secondary)]">{translation}</p>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {lockedCount > 0 && (
        <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-[var(--border-strong)] bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
              <Lock className="size-5" aria-hidden />
            </span>
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              {t("lockedBanner", { count: lockedCount })}
            </p>
          </div>
          <Link
            href="/pricing"
            className="pressable pop inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-brand-500 px-4 text-sm font-bold text-white sm:ms-auto"
          >
            {t("unlockCta")}
          </Link>
        </div>
      )}
    </div>
  );
}
