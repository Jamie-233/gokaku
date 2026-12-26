"use client";

import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flame,
  HelpCircle,
  Layers,
  Lock,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { exampleAudioId } from "@/audio/keys";
import { PlaybackRateButton } from "@/components/audio/PlaybackRateButton";
import { Markup } from "@/components/Markup";
import type { LanguageCode } from "@/i18n/languages";
import { Link } from "@/i18n/navigation";
import { pickLocalizedText, type FrequencyTier, type StudyStatus, type VocabEntry } from "@/study/model";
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

type VocabDeckProps = {
  entries: VocabEntry[];
  initialProgress: Record<string, StudyStatus>;
  lockedCount: number;
  signedIn: boolean;
};

export function VocabDeck({ entries, initialProgress, lockedCount, signedIn }: VocabDeckProps) {
  const t = useTranslations("study");
  const loopT = useTranslations("studyLoop");
  const locale = useLocale() as LanguageCode;
  const urlMode = useStudyUrlMode();
  const [selectedMode, setMode] = useState<"list" | "flashcard" | "review" | "quiz" | null>(null);
  const mode: "list" | "flashcard" | "review" | "quiz" =
    selectedMode ??
    (urlMode === "review" || urlMode === "quiz" || urlMode === "flashcard" ? urlMode : "list");
  const [freq, setFreq] = useState<"all" | FrequencyTier>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | StudyStatus>("all");
  const [query, setQuery] = useState("");
  const [progress, updateStatus, assignStatus] = useStudyProgress("vocab", initialProgress, signedIn);
  const [srs, reviewSrs] = useStudySrs("vocab", signedIn);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [cardIndex, setCardIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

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
        entry.word.toLowerCase().includes(q) ||
        entry.reading.toLowerCase().includes(q) ||
        meaning.includes(q)
      );
    });
  }, [entries, freq, statusFilter, query, progress, locale]);

  const safeIndex = filtered.length > 0 ? Math.min(cardIndex, filtered.length - 1) : 0;
  const activeCard = filtered[safeIndex];

  const masteredCount = entries.filter((entry) => progress[entry.id] === "mastered").length;
  const learningCount = entries.filter((entry) => progress[entry.id] === "learning").length;

  const renderDetails = (entry: VocabEntry) => {
    const meaning = pickLocalizedText(entry.meaning, locale);
    const usage = pickLocalizedText(entry.usageNotes, locale);
    return (
      <div className="flex flex-col gap-3.5 border-t border-[var(--border-subtle)] pt-4">
        {entry.partOfSpeech && (
          <div className="flex flex-col gap-1">
            <span className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">
              {t("syntaxLabel")}
            </span>
            <span lang="ja" className="w-fit rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)]">
              {entry.partOfSpeech}
            </span>
          </div>
        )}
        <div className="flex flex-col gap-1">
          <span className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">
            {t("meaningLabel")}
          </span>
          <p className="text-base font-bold text-[var(--text-primary)]">{meaning}</p>
        </div>
        {usage && (
          <div className="flex flex-col gap-1">
            <span className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">
              {t("usageLabel")}
            </span>
            <p className="rounded-xl bg-[var(--surface-subtle)] p-3 text-sm leading-relaxed text-[var(--text-secondary)]">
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
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1">
            <button
              type="button"
              onClick={() => {
                setMode("list");
                setRevealed(false);
              }}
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
              onClick={() => {
                setMode("review");
                setRevealed(false);
              }}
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
              onClick={() => {
                setMode("quiz");
                setRevealed(false);
              }}
              className={`pressable inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                mode === "quiz"
                  ? "bg-brand-500 text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <HelpCircle className="size-3.5" aria-hidden />
              {loopT("modeQuiz")}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("flashcard");
                setCardIndex(0);
                setRevealed(false);
              }}
              className={`pressable inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                mode === "flashcard"
                  ? "bg-brand-500 text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Layers className="size-3.5" aria-hidden />
              {t("modeFlashcard")}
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

        <div className="flex flex-wrap items-center gap-2">
          {(["all", "high", "medium", "low"] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => {
                setFreq(tier);
                setCardIndex(0);
              }}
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
              onClick={() => {
                setStatusFilter(status);
                setCardIndex(0);
              }}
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

        <div className="flex items-center gap-2">
          <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5">
            <Search className="size-4 text-[var(--text-muted)]" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setCardIndex(0);
              }}
              placeholder={t("searchPlaceholder")}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
          <PlaybackRateButton />
        </div>
      </div>

      {mode === "review" ? (
        <SrsReviewPanel
          kind="vocab"
          entries={entries}
          srs={srs}
          progress={progress}
          onGrade={handleSrsGrade}
        />
      ) : mode === "quiz" ? (
        <StudyQuizPanel
          kind="vocab"
          entries={entries}
          srs={srs}
          progress={progress}
          onGrade={handleSrsGrade}
        />
      ) : filtered.length === 0 ? (
        <p className="card p-8 text-center text-sm text-[var(--text-secondary)]">{t("emptyFilter")}</p>
      ) : mode === "flashcard" && activeCard ? (
        <article className="card flex flex-col gap-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${freqBadgeStyle(activeCard.frequencyTier)}`}>
                {activeCard.frequencyTier === "high"
                  ? t("freqHigh")
                  : activeCard.frequencyTier === "medium"
                    ? t("freqMedium")
                    : t("freqLow")}
              </span>
              {activeCard.frequencyRank && (
                <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                  {t("rankBadge", { rank: activeCard.frequencyRank })}
                </span>
              )}
              {activeCard.lessonNo && (
                <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-muted)]">
                  {t("lessonBadge", { lesson: activeCard.lessonNo })}
                </span>
              )}
            </div>
            <span className="text-xs font-extrabold tabular-nums text-[var(--text-muted)]">
              {t("cardCounter", { current: safeIndex + 1, total: filtered.length })}
            </span>
          </div>

          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <p lang="ja" className="font-[family-name:var(--font-heading)] text-4xl font-extrabold sm:text-5xl">
              {activeCard.word}
            </p>
            <div className="flex items-center gap-2.5">
              {activeCard.reading && (
                <span lang="ja" className="text-lg font-semibold text-[var(--text-secondary)]">
                  {activeCard.reading}
                </span>
              )}
              {activeCard.pitchAccent && (
                <span className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-xs font-bold text-[var(--text-muted)]">
                  {activeCard.pitchAccent}
                </span>
              )}
              <SpeakButton
                audioId={activeCard.id}
                fallbackText={activeCard.reading || activeCard.word}
                label={t("listenWord")}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setRevealed((prev) => !prev)}
            className="pressable inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-bold"
          >
            {revealed ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            {revealed ? t("hideDetails") : t("revealDetails")}
          </button>

          {revealed && renderDetails(activeCard)}

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => updateStatus(activeCard.id, "learning")}
              className={`pressable inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl border text-sm font-bold ${
                progress[activeCard.id] === "learning"
                  ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              <RotateCcw className="size-4" aria-hidden />
              {t("markLearning")}
            </button>
            <button
              type="button"
              onClick={() => updateStatus(activeCard.id, "mastered")}
              className={`pressable inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl border text-sm font-bold ${
                progress[activeCard.id] === "mastered"
                  ? "border-success-500 bg-success-500/15 text-success-600 dark:text-success-500"
                  : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              <CheckCircle2 className="size-4" aria-hidden />
              {t("markMastered")}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => {
                setCardIndex((prev) => Math.max(0, prev - 1));
                setRevealed(false);
              }}
              className="pressable inline-flex h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 text-sm font-bold disabled:opacity-40"
            >
              <ChevronLeft className="size-4" aria-hidden />
              {t("prevCard")}
            </button>
            <button
              type="button"
              disabled={safeIndex + 1 >= filtered.length}
              onClick={() => {
                setCardIndex((prev) => Math.min(filtered.length - 1, prev + 1));
                setRevealed(false);
              }}
              className="pressable pop inline-flex h-11 items-center gap-1.5 rounded-xl bg-brand-500 px-5 text-sm font-bold text-white disabled:opacity-40"
            >
              {t("nextCard")}
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        </article>
      ) : (
        <ul className="flex flex-col gap-4">
          {filtered.map((entry) => {
            const status = progress[entry.id];
            const card = srs[entry.id];
            const strength = memoryStrength(card, status);
            const due = isSrsDue(card, nowMs);
            return (
              <li key={entry.id} className="card flex flex-col gap-4 p-5">
                <div className="flex flex-wrap items-start gap-3">
                  <SpeakButton
                    audioId={entry.id}
                    fallbackText={entry.reading || entry.word}
                    label={t("listenWord")}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <h2 lang="ja" className="text-2xl font-extrabold">
                        {entry.word}
                      </h2>
                      {entry.reading && (
                        <span lang="ja" className="text-sm font-semibold text-[var(--text-secondary)]">
                          {entry.reading}
                        </span>
                      )}
                      {entry.pitchAccent && (
                        <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-xs font-bold text-[var(--text-muted)]">
                          {entry.pitchAccent}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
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
                      {entry.frequencyRank && (
                        <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
                          {t("rankBadge", { rank: entry.frequencyRank })}
                        </span>
                      )}
                      {entry.lessonNo && (
                        <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                          {t("lessonBadge", { lesson: entry.lessonNo })}
                        </span>
                      )}
                    </div>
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
                {renderDetails(entry)}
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
