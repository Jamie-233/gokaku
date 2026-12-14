"use client";

import { ArrowRight, CheckCircle2, Flame, Headphones, RotateCcw, Trophy, XCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Markup } from "@/components/Markup";
import type { LanguageCode } from "@/i18n/languages";
import type { GrammarEntry, StudyStatus, VocabEntry } from "@/study/model";
import { buildGrammarQuiz, buildVocabQuiz, type StudyQuizItem, type StudyQuizMode } from "@/study/quiz";
import { buildSrsQueue, type SrsMap, type SrsRating } from "@/study/srs";
import { SpeakButton } from "./SpeakButton";

type StudyQuizPanelProps = {
  kind: "vocab" | "grammar";
  entries: VocabEntry[] | GrammarEntry[];
  srs: SrsMap;
  progress: Record<string, StudyStatus>;
  onGrade: (id: string, rating: SrsRating) => void;
};

export function StudyQuizPanel({
  kind,
  entries,
  srs,
  progress,
  onGrade,
}: StudyQuizPanelProps) {
  const t = useTranslations("studyLoop");
  const studyT = useTranslations("study");
  const locale = useLocale() as LanguageCode;
  const [quizMode, setQuizMode] = useState<StudyQuizMode>("mixed");
  const [roundSeed, setRoundSeed] = useState(1);
  const [roundNowMs, setRoundNowMs] = useState(() => Date.now());
  const [retryIds, setRetryIds] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);

  const priorityIds = useMemo(() => {
    if (retryIds && retryIds.length > 0) return retryIds;
    const { due, learning } = buildSrsQueue(entries as readonly { id: string }[], srs, progress, roundNowMs);
    return [...due, ...learning].map((entry) => entry.id);
  }, [entries, srs, progress, retryIds, roundNowMs]);

  const items: StudyQuizItem[] = useMemo(() => {
    const targetCount = retryIds && retryIds.length > 0 ? retryIds.length : 10;
    if (kind === "vocab") {
      return buildVocabQuiz(entries as VocabEntry[], locale, {
        count: targetCount,
        mode: quizMode,
        seed: roundSeed * 97 + entries.length,
        priorityIds,
      });
    }
    const grammarMode = quizMode === "listening" ? "mixed" : quizMode;
    return buildGrammarQuiz(entries as GrammarEntry[], locale, {
      count: targetCount,
      mode: grammarMode,
      seed: roundSeed * 97 + entries.length,
      priorityIds,
    });
  }, [kind, entries, locale, quizMode, roundSeed, priorityIds, retryIds]);

  const current = items[index] ?? null;

  const resetRound = useCallback((nextMode: StudyQuizMode, nextRetryIds: string[] | null = null) => {
    setQuizMode(nextMode);
    setRetryIds(nextRetryIds);
    setRoundNowMs(Date.now());
    setRoundSeed((prev) => prev + 1);
    setIndex(0);
    setPicked(null);
    setCorrectCount(0);
    setStreak(0);
    setBestStreak(0);
    setMissedIds([]);
    setFinished(false);
  }, []);

  const handleChoose = useCallback(
    (choiceIndex: number) => {
      if (!current || picked !== null) return;
      setPicked(choiceIndex);
      const isCorrect = choiceIndex === current.answerIndex;
      if (isCorrect) {
        setCorrectCount((prev) => prev + 1);
        setStreak((prev) => {
          const next = prev + 1;
          setBestStreak((best) => Math.max(best, next));
          return next;
        });
        onGrade(current.entryId, "good");
      } else {
        setStreak(0);
        setMissedIds((prev) => (prev.includes(current.entryId) ? prev : [...prev, current.entryId]));
        onGrade(current.entryId, "again");
      }
    },
    [current, picked, onGrade],
  );

  const handleNext = useCallback(() => {
    if (index + 1 >= items.length) {
      setFinished(true);
      return;
    }
    setIndex((prev) => prev + 1);
    setPicked(null);
  }, [index, items.length]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (finished || !current) return;
      if (picked === null) {
        const num = Number(event.key);
        if (num >= 1 && num <= 4) handleChoose(num - 1);
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handleNext();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [finished, current, picked, handleChoose, handleNext]);

  const modeOptions: { id: StudyQuizMode; label: string }[] =
    kind === "vocab"
      ? [
          { id: "mixed", label: t("quizModeMixed") },
          { id: "listening", label: t("quizModeListening") },
          { id: "meaning", label: t("quizModeMeaning") },
          { id: "reverse", label: t("quizModeReverse") },
        ]
      : [
          { id: "mixed", label: t("quizModeMixed") },
          { id: "meaning", label: t("quizModeMeaning") },
          { id: "reverse", label: t("quizModeReverse") },
        ];

  if (items.length === 0) {
    return <p className="card p-8 text-center text-sm text-[var(--text-secondary)]">{t("quizNotEnough")}</p>;
  }

  if (finished) {
    const accuracy = Math.round((correctCount / items.length) * 100);
    return (
      <section className="card flex flex-col items-center gap-5 p-6 text-center sm:p-8">
        <span className="grid size-14 place-items-center rounded-2xl border border-brand-500/40 bg-brand-500/15 text-brand-500">
          <Trophy className="size-7" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-extrabold">{t("quizDoneTitle")}</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("quizDoneSummary", { correct: correctCount, total: items.length, accuracy })}
          </p>
        </div>
        <div className="grid w-full max-w-sm grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
            <p className="text-xs font-bold text-[var(--text-muted)]">{t("quizStatAccuracy")}</p>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-brand-500">{accuracy}%</p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
            <p className="text-xs font-bold text-[var(--text-muted)]">{t("quizStatStreak")}</p>
            <p className="mt-1 text-xl font-extrabold tabular-nums">{bestStreak}</p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
            <p className="text-xs font-bold text-[var(--text-muted)]">{t("quizStatMissed")}</p>
            <p className="mt-1 text-xl font-extrabold tabular-nums">{missedIds.length}</p>
          </div>
        </div>
        <p className="text-xs font-medium text-[var(--text-muted)]">{t("quizSrsSyncedNote")}</p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {missedIds.length > 0 && (
            <button
              type="button"
              onClick={() => resetRound(quizMode, missedIds)}
              className="pressable inline-flex h-11 items-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/15 px-4 text-sm font-bold text-amber-700 dark:text-amber-300"
            >
              <RotateCcw className="size-4" aria-hidden />
              {t("quizRetryMissed", { count: missedIds.length })}
            </button>
          )}
          <button
            type="button"
            onClick={() => resetRound(quizMode, null)}
            className="pressable pop inline-flex h-11 items-center gap-1.5 rounded-xl bg-brand-500 px-5 text-sm font-bold text-white"
          >
            {t("quizNewRound")}
            <ArrowRight className="size-4" aria-hidden />
          </button>
        </div>
      </section>
    );
  }

  if (!current) return null;

  const promptHint =
    current.promptType === "audioToWord"
      ? t("promptAudioToWord")
      : current.promptType === "wordToMeaning"
        ? t("promptWordToMeaning")
        : current.promptType === "meaningToWord"
          ? t("promptMeaningToWord")
          : current.promptType === "patternToMeaning"
            ? t("promptPatternToMeaning")
            : current.promptType === "connectionToPattern"
              ? t("promptConnectionToPattern")
              : t("promptMeaningToPattern");

  const progressPercent = Math.round(((index + (picked !== null ? 1 : 0)) / items.length) * 100);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {modeOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => resetRound(option.id, null)}
              className={`pressable rounded-full border px-3 py-1 text-xs font-bold ${
                quizMode === option.id
                  ? "border-brand-500 bg-brand-500 text-white"
                  : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs font-extrabold tabular-nums">
          {streak >= 2 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-500/15 px-2.5 py-0.5 text-brand-500">
              <Flame className="size-3.5" aria-hidden />
              {streak}
            </span>
          )}
          <span className="text-[var(--text-muted)]">
            {index + 1} / {items.length}
          </span>
        </div>
      </div>

      <article className="card flex flex-col gap-5 p-5 sm:p-6">
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div
            className="h-full rounded-full bg-brand-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-bold text-[var(--text-secondary)]">
            {current.promptType === "audioToWord" && <Headphones className="size-3.5 text-brand-500" aria-hidden />}
            {promptHint}
          </span>

          {current.promptType === "audioToWord" ? (
            <div className="flex flex-col items-center gap-2 py-2">
              <SpeakButton
                audioId={current.audioId}
                fallbackText={current.fallbackAudioText ?? current.revealPrimary}
                label={studyT("listenWord")}
              />
              <p className="text-xs font-medium text-[var(--text-muted)]">{t("quizTapToListen")}</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <p
                lang={current.promptLang}
                className="font-[family-name:var(--font-heading)] text-2xl font-extrabold sm:text-3xl"
              >
                {current.prompt}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {current.subPrompt && (
                  <span lang="ja" className="rounded-lg bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-bold text-[var(--text-secondary)]">
                    {current.subPrompt}
                  </span>
                )}
                {current.audioId && (
                  <SpeakButton
                    audioId={current.audioId}
                    fallbackText={current.fallbackAudioText ?? current.revealPrimary}
                    label={studyT("listenWord")}
                    size="sm"
                  />
                )}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {current.choices.map((choice, choiceIdx) => {
            const isPicked = picked === choiceIdx;
            const isCorrectChoice = choiceIdx === current.answerIndex;
            let stateStyle =
              "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-brand-500";
            if (picked !== null) {
              if (isCorrectChoice) {
                stateStyle =
                  "border-success-500 bg-success-500/15 text-[var(--text-primary)]";
              } else if (isPicked) {
                stateStyle =
                  "border-danger-500 bg-danger-500/15 text-[var(--text-primary)]";
              } else {
                stateStyle =
                  "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] opacity-60";
              }
            }
            return (
              <button
                key={`${current.id}-c-${choiceIdx}`}
                type="button"
                disabled={picked !== null}
                onClick={() => handleChoose(choiceIdx)}
                className={`pressable flex min-h-14 items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-bold transition-colors ${stateStyle}`}
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-extrabold tabular-nums">
                  {choiceIdx + 1}
                </span>
                <span lang={current.choicesLang} className="min-w-0 flex-1 leading-snug">
                  {choice}
                </span>
                {picked !== null && isCorrectChoice && (
                  <CheckCircle2 className="size-5 shrink-0 text-success-600 dark:text-success-500" aria-hidden />
                )}
                {picked !== null && isPicked && !isCorrectChoice && (
                  <XCircle className="size-5 shrink-0 text-[var(--text-danger)]" aria-hidden />
                )}
              </button>
            );
          })}
        </div>

        {picked !== null && (
          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <span lang="ja" className="text-lg font-extrabold text-[var(--text-primary)]">
                  {current.revealPrimary}
                </span>
                {current.revealSecondary && (
                  <span lang="ja" className="text-xs font-bold text-[var(--text-secondary)]">
                    {current.revealSecondary}
                  </span>
                )}
              </div>
              <span
                className={`text-xs font-extrabold ${
                  picked === current.answerIndex
                    ? "text-success-600 dark:text-success-500"
                    : "text-[var(--text-danger)]"
                }`}
              >
                {picked === current.answerIndex ? t("quizCorrect") : t("quizWrong")}
              </span>
            </div>
            <p className="text-sm font-semibold text-[var(--text-secondary)]">{current.revealMeaning}</p>
            {current.revealExampleJa && (
              <div className="flex items-start gap-2.5 border-t border-[var(--border-subtle)] pt-3">
                <SpeakButton
                  audioId={current.revealExampleAudioId}
                  fallbackText={current.revealExampleJa}
                  label={studyT("listenExample")}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <Markup text={current.revealExampleJa} className="block text-sm font-medium leading-relaxed" />
                  {current.revealExampleTranslation && (
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{current.revealExampleTranslation}</p>
                  )}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="pressable pop mt-1 inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-5 text-sm font-bold text-white"
            >
              {index + 1 >= items.length ? t("quizFinish") : t("quizNext")}
              <ArrowRight className="size-4" aria-hidden />
            </button>
          </div>
        )}
      </article>
    </div>
  );
}
