"use client";

import { CheckCircle2, Eye, RotateCcw, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { exampleAudioId } from "@/audio/keys";
import { Markup } from "@/components/Markup";
import type { LanguageCode } from "@/i18n/languages";
import {
  pickLocalizedText,
  type GrammarEntry,
  type StudyStatus,
  type VocabEntry,
} from "@/study/model";
import {
  buildSrsQueue,
  previewIntervals,
  type SrsMap,
  type SrsRating,
} from "@/study/srs";
import { SpeakButton } from "./SpeakButton";

type ReviewItem =
  | { kind: "vocab"; entry: VocabEntry }
  | { kind: "grammar"; entry: GrammarEntry };

type SrsReviewPanelProps = {
  kind: "vocab" | "grammar";
  entries: VocabEntry[] | GrammarEntry[];
  srs: SrsMap;
  progress: Record<string, StudyStatus>;
  onGrade: (id: string, rating: SrsRating) => void;
};

const SESSION_LIMIT = 15;

export function SrsReviewPanel({
  kind,
  entries,
  srs,
  progress,
  onGrade,
}: SrsReviewPanelProps) {
  const t = useTranslations("studyLoop");
  const studyT = useTranslations("study");
  const locale = useLocale() as LanguageCode;
  const [sessionStartMs, setSessionStartMs] = useState(() => Date.now());
  const [revealed, setRevealed] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [againCount, setAgainCount] = useState(0);
  const [requeuedIds, setRequeuedIds] = useState<string[]>([]);
  const [completedIds, setCompletedIds] = useState<string[]>([]);

  const entryMap = useMemo(() => {
    const map = new Map<string, ReviewItem>();
    if (kind === "vocab") {
      for (const entry of entries as VocabEntry[]) {
        map.set(entry.id, { kind: "vocab", entry });
      }
    } else {
      for (const entry of entries as GrammarEntry[]) {
        map.set(entry.id, { kind: "grammar", entry });
      }
    }
    return map;
  }, [entries, kind]);

  const initialQueueIds = useMemo(() => {
    const { queue } = buildSrsQueue(entries as readonly { id: string }[], srs, progress, sessionStartMs);
    return queue.slice(0, SESSION_LIMIT).map((entry) => entry.id);
  }, [entries, srs, progress, sessionStartMs]);

  const activeQueueIds = useMemo(() => {
    const done = new Set(completedIds);
    const remaining = initialQueueIds.filter((id) => !done.has(id));
    const extras = requeuedIds.filter((id) => !done.has(id) && !remaining.includes(id));
    return [...remaining, ...extras];
  }, [initialQueueIds, completedIds, requeuedIds]);

  const currentId = activeQueueIds[0] ?? null;
  const activeItem = currentId ? (entryMap.get(currentId) ?? null) : null;
  const intervals = useMemo(
    () => previewIntervals(currentId ? srs[currentId] : undefined, sessionStartMs),
    [currentId, srs, sessionStartMs],
  );

  const handleGrade = useCallback(
    (rating: SrsRating) => {
      if (!currentId) return;
      onGrade(currentId, rating);
      setReviewedCount((prev) => prev + 1);
      setRevealed(false);
      if (rating === "again") {
        setAgainCount((prev) => prev + 1);
        setRequeuedIds((prev) => [...prev.filter((id) => id !== currentId), currentId]);
      } else {
        setCompletedIds((prev) => [...prev, currentId]);
        setRequeuedIds((prev) => prev.filter((id) => id !== currentId));
      }
    },
    [currentId, onGrade],
  );

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (!activeItem) return;
      if (!revealed && (event.key === " " || event.key === "Enter")) {
        event.preventDefault();
        setRevealed(true);
        return;
      }
      if (revealed) {
        if (event.key === "1") handleGrade("again");
        else if (event.key === "2") handleGrade("hard");
        else if (event.key === "3") handleGrade("good");
        else if (event.key === "4") handleGrade("easy");
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [activeItem, revealed, handleGrade]);

  const restartSession = () => {
    setSessionStartMs(Date.now());
    setRevealed(false);
    setReviewedCount(0);
    setAgainCount(0);
    setRequeuedIds([]);
    setCompletedIds([]);
  };

  const formatInterval = (rating: SrsRating) => {
    const preview = intervals[rating];
    if (preview.minutes !== null) return t("intervalMinutes", { count: preview.minutes });
    return t("intervalDays", { count: preview.days ?? 1 });
  };

  if (!activeItem) {
    return (
      <section className="card flex flex-col items-center gap-4 p-6 text-center sm:p-8">
        <span className="grid size-14 place-items-center rounded-2xl border border-success-500/40 bg-success-500/15 text-success-600 dark:text-success-500">
          <CheckCircle2 className="size-7" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-extrabold">{t("srsCompleteTitle")}</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            {reviewedCount > 0
              ? t("srsCompleteSummary", { reviewed: reviewedCount, again: againCount })
              : t("srsAllCaughtUp")}
          </p>
        </div>
        <button
          type="button"
          onClick={restartSession}
          className="pressable pop inline-flex h-11 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-bold text-white"
        >
          <RotateCcw className="size-4" aria-hidden />
          {t("srsPracticeMore")}
        </button>
      </section>
    );
  }

  const totalTarget = Math.max(1, initialQueueIds.length);
  const doneCount = Math.min(totalTarget, completedIds.length);
  const progressPercent = Math.round((doneCount / totalTarget) * 100);
  const entry = activeItem.entry;
  const meaning = pickLocalizedText(entry.meaning, locale);
  const usage = pickLocalizedText(entry.usageNotes, locale);

  return (
    <article className="card flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-500/30 bg-brand-500/15 px-3 py-1 text-xs font-bold text-brand-500">
          <Sparkles className="size-3.5" aria-hidden />
          {t("srsSessionBadge")}
        </span>
        <span className="text-xs font-extrabold tabular-nums text-[var(--text-muted)]">
          {t("srsProgressCounter", { done: doneCount, total: totalTarget })}
        </span>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
        <div
          className="h-full rounded-full bg-brand-500 transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="flex flex-col items-center gap-3 py-4 text-center">
        <p lang="ja" className="font-[family-name:var(--font-heading)] text-3xl font-extrabold sm:text-5xl">
          {activeItem.kind === "vocab" ? activeItem.entry.word : activeItem.entry.pattern}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {entry.reading && (
            <span lang="ja" className="text-base font-semibold text-[var(--text-secondary)]">
              {entry.reading}
            </span>
          )}
          {activeItem.kind === "vocab" && activeItem.entry.pitchAccent && (
            <span className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-xs font-bold text-[var(--text-muted)]">
              {activeItem.entry.pitchAccent}
            </span>
          )}
          {activeItem.kind === "vocab" ? (
            <SpeakButton
              audioId={activeItem.entry.id}
              fallbackText={activeItem.entry.reading || activeItem.entry.word}
              label={studyT("listenWord")}
            />
          ) : activeItem.entry.examples[0] ? (
            <SpeakButton
              audioId={exampleAudioId(activeItem.entry.id, 0)}
              fallbackText={activeItem.entry.examples[0].ja}
              label={studyT("listenExample")}
            />
          ) : null}
        </div>
        {activeItem.kind === "grammar" && activeItem.entry.connection && (
          <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-bold text-[var(--text-secondary)]">
            {studyT("connectionLabel")}: <span lang="ja">{activeItem.entry.connection}</span>
          </p>
        )}
      </div>

      {!revealed ? (
        <button
          type="button"
          onClick={() => setRevealed(true)}
          className="pressable pop inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand-500 text-sm font-bold text-white"
        >
          <Eye className="size-4" aria-hidden />
          {t("srsShowAnswer")}
        </button>
      ) : (
        <>
          <div className="flex flex-col gap-3.5 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">
                {studyT("meaningLabel")}
              </span>
              <p className="text-lg font-bold text-[var(--text-primary)]">{meaning}</p>
            </div>
            {usage && (
              <div className="flex flex-col gap-1">
                <span className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">
                  {studyT("usageLabel")}
                </span>
                <p className="rounded-xl bg-[var(--surface-subtle)] p-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {usage}
                </p>
              </div>
            )}
            {entry.examples.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">
                  {studyT("examplesLabel")}
                </span>
                <ul className="flex flex-col gap-2">
                  {entry.examples.map((example, idx) => {
                    const translation = pickLocalizedText(example.translations, locale);
                    return (
                      <li
                        key={`${entry.id}-srs-ex-${idx}`}
                        className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3"
                      >
                        <SpeakButton
                          audioId={exampleAudioId(entry.id, idx)}
                          fallbackText={example.ja}
                          label={studyT("listenExample")}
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

          <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-4">
            <p className="text-center text-xs font-bold text-[var(--text-muted)]">{t("srsRatePrompt")}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => handleGrade("again")}
                className="pressable flex min-h-14 flex-col items-center justify-center rounded-2xl border border-danger-500/40 bg-danger-500/10 px-2 py-2 text-center"
              >
                <span className="text-sm font-extrabold text-[var(--text-danger)]">{t("rateAgain")}</span>
                <span className="text-[11px] font-semibold text-[var(--text-muted)]">{formatInterval("again")}</span>
              </button>
              <button
                type="button"
                onClick={() => handleGrade("hard")}
                className="pressable flex min-h-14 flex-col items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/10 px-2 py-2 text-center"
              >
                <span className="text-sm font-extrabold text-amber-700 dark:text-amber-300">{t("rateHard")}</span>
                <span className="text-[11px] font-semibold text-[var(--text-muted)]">{formatInterval("hard")}</span>
              </button>
              <button
                type="button"
                onClick={() => handleGrade("good")}
                className="pressable flex min-h-14 flex-col items-center justify-center rounded-2xl border border-brand-500/40 bg-brand-500/15 px-2 py-2 text-center"
              >
                <span className="text-sm font-extrabold text-brand-500">{t("rateGood")}</span>
                <span className="text-[11px] font-semibold text-[var(--text-muted)]">{formatInterval("good")}</span>
              </button>
              <button
                type="button"
                onClick={() => handleGrade("easy")}
                className="pressable flex min-h-14 flex-col items-center justify-center rounded-2xl border border-success-500/40 bg-success-500/15 px-2 py-2 text-center"
              >
                <span className="text-sm font-extrabold text-success-600 dark:text-success-500">{t("rateEasy")}</span>
                <span className="text-[11px] font-semibold text-[var(--text-muted)]">{formatInterval("easy")}</span>
              </button>
            </div>
          </div>
        </>
      )}
    </article>
  );
}
