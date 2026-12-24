"use client";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Sparkles,
  Target,
  XCircle,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { track } from "@/analytics/client";
import { Markup } from "@/components/Markup";
import { AudioPlayer } from "@/components/practice/AudioPlayer";
import { parseQuestionType } from "@/content/questionTypes";
import type { Level, Section } from "@/domain/jlpt";
import { Link } from "@/i18n/navigation";
import {
  highlightEvidence,
  parseMastered,
  readMastered,
  subscribeMastered,
  writeMastered,
} from "@/practice/mastered";
import { useProgress } from "@/practice/useLearner";
import { checkAnswer } from "@/server/practiceActions";
import type { GradedAnswer } from "@/server/practiceContent";
import {
  summarizeDailyTask,
  type DailyTaskBucket,
  type DailyTaskQuestion,
  type DailyTaskRecord,
} from "@/study/dailyTask";

type DailyTaskRunnerProps = {
  level: Level;
  record: DailyTaskRecord;
  questionsById: ReadonlyMap<string, DailyTaskQuestion>;
  userId: string | null;
  initialView: "running" | "complete";
  onSaveRecord: (next: DailyTaskRecord) => void;
  onExit: () => void;
};

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function DailyTaskRunner({
  level,
  record,
  questionsById,
  userId,
  initialView,
  onSaveRecord,
  onExit,
}: DailyTaskRunnerProps) {
  const t = useTranslations("studyLoop");
  const sectionT = useTranslations("sections");
  const practiceT = useTranslations("practice");
  const locale = useLocale();
  const [, recordProgress] = useProgress();

  const questions = useMemo(
    () =>
      record.questionIds
        .map((id) => questionsById.get(id))
        .filter((item): item is DailyTaskQuestion => Boolean(item)),
    [questionsById, record.questionIds],
  );

  const initialIndex = useMemo(() => {
    const firstUnanswered = questions.findIndex((item) => record.outcomes[item.id] === undefined);
    if (firstUnanswered !== -1) return firstUnanswered;
    return Math.min(record.currentIndex, Math.max(0, questions.length - 1));
  }, [questions, record.currentIndex, record.outcomes]);

  const [view, setView] = useState<"running" | "complete">(initialView);
  const [index, setIndex] = useState(initialIndex);
  const [elapsedSeconds, setElapsedSeconds] = useState(record.elapsedSeconds);
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [graded, setGraded] = useState<GradedAnswer | null>(null);
  const [latestRecord, setLatestRecord] = useState<DailyTaskRecord>(record);
  const startedAtRef = useRef<number>(0);

  const masteredRaw = useSyncExternalStore(
    subscribeMastered,
    () => readMastered("jlpt", userId),
    () => "[]",
  );
  const mastered = useMemo(() => new Set(parseMastered(masteredRaw)), [masteredRaw]);

  useEffect(() => {
    startedAtRef.current = Date.now() - record.elapsedSeconds * 1000;
  }, [record.elapsedSeconds]);

  useEffect(() => {
    if (view !== "running") return;
    if (startedAtRef.current === 0) {
      startedAtRef.current = Date.now() - elapsedSeconds * 1000;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [elapsedSeconds, view]);

  const current = questions[index];
  const levelUpper = level.toUpperCase();

  const bucketLabel = (bucket: DailyTaskBucket) => {
    if (bucket === "weak") return t("dailyBucketWeak");
    if (bucket === "due") return t("dailyBucketDue");
    return t("dailyBucketSupplement");
  };

  const sectionLabel = (section: Section) => sectionT(`${section}.name`);
  const questionTypeLabel = (type: string) => {
    const parsed = parseQuestionType(type);
    return parsed ? practiceT(`types.${parsed}`) : type;
  };

  const toggleMastered = useCallback(
    (id: string) => {
      const ids = parseMastered(readMastered("jlpt", userId));
      writeMastered("jlpt", userId, ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
    },
    [userId],
  );

  const choose = useCallback(
    async (choiceIndex: number) => {
      if (!current || graded || submitting) return;
      setSubmitting(true);
      setFailed(false);
      try {
        const result = await checkAnswer(current.id, choiceIndex + 1, locale, "practice");
        if (!result) {
          setFailed(true);
          return;
        }
        const elapsed =
          startedAtRef.current > 0
            ? Math.max(latestRecord.elapsedSeconds, Math.floor((Date.now() - startedAtRef.current) / 1000))
            : latestRecord.elapsedSeconds;
        const nextOutcomes = { ...latestRecord.outcomes, [current.id]: result.correct };
        const nextRecord: DailyTaskRecord = {
          ...latestRecord,
          outcomes: nextOutcomes,
          currentIndex: index,
          elapsedSeconds: elapsed,
          startedAt: latestRecord.startedAt ?? Date.now(),
        };
        setGraded(result);
        setLatestRecord(nextRecord);
        recordProgress({
          questionId: current.id,
          level: current.level,
          section: current.section,
          questionType: current.questionType,
          correct: result.correct,
          snapshot: {
            stem: current.stem,
            choices: result.choices ?? current.choices,
            answer: result.answer,
            explanation: result.explanation,
            explanationLanguage: result.explanationLanguage,
            passage: current.passage,
            audioId: current.audioId,
            transcript: result.transcript,
          },
        });
        onSaveRecord(nextRecord);
      } catch {
        setFailed(true);
      } finally {
        setSubmitting(false);
      }
    },
    [current, graded, index, latestRecord, locale, onSaveRecord, recordProgress, submitting],
  );

  const advance = useCallback(() => {
    if (!graded || !current) return;
    const elapsed =
      startedAtRef.current > 0
        ? Math.max(1, Math.floor((Date.now() - startedAtRef.current) / 1000))
        : Math.max(1, latestRecord.elapsedSeconds);
    const nextIndex = index + 1;
    if (nextIndex < questions.length) {
      const nextRecord: DailyTaskRecord = {
        ...latestRecord,
        currentIndex: nextIndex,
        elapsedSeconds: elapsed,
      };
      setLatestRecord(nextRecord);
      onSaveRecord(nextRecord);
      setIndex(nextIndex);
      setGraded(null);
      setFailed(false);
      return;
    }

    const completedRecord: DailyTaskRecord = {
      ...latestRecord,
      currentIndex: questions.length - 1,
      elapsedSeconds: elapsed,
      completedAt: latestRecord.completedAt ?? Date.now(),
    };
    const summary = summarizeDailyTask(completedRecord, questionsById);
    setLatestRecord(completedRecord);
    onSaveRecord(completedRecord);
    setView("complete");
    track("daily_task_completed", {
      exam: "jlpt",
      level,
      locale,
      task_date: completedRecord.dateIso,
      question_count: summary.total,
      correct_count: summary.correct,
      accuracy: summary.accuracy,
      elapsed_seconds: completedRecord.elapsedSeconds,
    });
  }, [current, graded, index, latestRecord, level, locale, onSaveRecord, questions.length, questionsById]);

  useEffect(() => {
    if (view !== "running" || !current) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (!graded && ["1", "2", "3", "4"].includes(event.key)) {
        const idx = Number(event.key) - 1;
        if (idx < current.choices.length) {
          event.preventDefault();
          void choose(idx);
        }
      } else if (graded && event.key === "Enter") {
        event.preventDefault();
        advance();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [advance, choose, current, graded, view]);

  if (view === "complete") {
    const summary = summarizeDailyTask(latestRecord, questionsById);
    return (
      <section className="card flex flex-col gap-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-success-500/15 text-success-600 dark:text-success-500">
              <CheckCircle2 className="size-6" aria-hidden />
            </span>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-success-600 dark:text-success-500">
                {t("dailyDoneEyebrow", { level: levelUpper, date: latestRecord.dateIso })}
              </p>
              <h2 className="mt-0.5 text-2xl font-extrabold tracking-tight">{t("dailyDoneTitle")}</h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {t("dailyDoneSummary", {
                  correct: summary.correct,
                  total: summary.total,
                  accuracy: summary.accuracy,
                })}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-xs font-bold tabular-nums text-[var(--text-secondary)]">
            <Clock className="size-3.5" aria-hidden />
            {formatClock(latestRecord.elapsedSeconds)}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-center">
            <p className="text-xs font-bold text-[var(--text-secondary)]">{t("dailyBucketWeak")}</p>
            <p className="mt-1 text-lg font-extrabold tabular-nums">{summary.bucketCounts.weak}</p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-center">
            <p className="text-xs font-bold text-[var(--text-secondary)]">{t("dailyBucketDue")}</p>
            <p className="mt-1 text-lg font-extrabold tabular-nums">{summary.bucketCounts.due}</p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-center">
            <p className="text-xs font-bold text-[var(--text-secondary)]">{t("dailyBucketSupplement")}</p>
            <p className="mt-1 text-lg font-extrabold tabular-nums">{summary.bucketCounts.supplement}</p>
          </div>
        </div>

        {summary.missed > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)]">
              <BookOpen className="size-4 shrink-0 text-brand-500" aria-hidden />
              <span>{t("diagMistakesSavedNote", { count: summary.missed })}</span>
            </div>
            <Link
              href="/jlpt/mistakes"
              className="pressable inline-flex items-center gap-1 text-xs font-extrabold text-brand-500 hover:underline"
            >
              {t("diagOpenMistakesCta")}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        )}

        <p className="text-xs font-semibold text-[var(--text-muted)]">{t("dailyNextRefreshNote")}</p>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onExit}
            className="pressable pop inline-flex h-11 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-extrabold text-white"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {t("dailyBackToPlan")}
          </button>
          <Link
            href={`/jlpt/${level}/mock/${level}-01`}
            className="pressable inline-flex h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 text-sm font-bold text-[var(--text-primary)]"
          >
            <Sparkles className="size-4 text-brand-500" aria-hidden />
            {t("diagTryMockCta", { level: levelUpper })}
          </Link>
        </div>
      </section>
    );
  }

  if (!current) {
    return (
      <section className="card flex flex-col gap-3 p-6">
        <p className="text-sm text-[var(--text-secondary)]">{t("dailyEmptyPool")}</p>
        <button
          type="button"
          onClick={onExit}
          className="pressable inline-flex h-10 w-fit items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 text-xs font-bold"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          {t("dailyBackToPlan")}
        </button>
      </section>
    );
  }

  const progressPercent = Math.round(((index + (graded ? 1 : 0)) / questions.length) * 100);
  const bucket = latestRecord.buckets[current.id] ?? "supplement";
  const shownChoices = graded?.choices ?? current.choices;
  const optionNotes = graded?.optionNotes ? Object.entries(graded.optionNotes).sort(([a], [b]) => Number(a) - Number(b)) : [];
  const evidence = graded?.evidence ?? [];
  const isMastered = mastered.has(current.id);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExit}
              className="pressable inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-bold text-[var(--text-secondary)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              {t("dailyPauseCta")}
            </button>
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-500/15 px-2.5 py-0.5 text-brand-500">
              <Target className="size-3" aria-hidden />
              {bucketLabel(bucket)}
            </span>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-0.5 text-[var(--text-secondary)]">
              {sectionLabel(current.section)}
            </span>
            <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[var(--text-muted)]">
              {questionTypeLabel(current.questionType)}
            </span>
            <span className="tabular-nums text-[var(--text-muted)]">
              {index + 1} / {questions.length}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 tabular-nums text-[var(--text-muted)]">
            <Clock className="size-3.5" aria-hidden />
            {formatClock(elapsedSeconds)}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div
            className="h-full rounded-full bg-brand-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      <div className="card flex flex-col gap-5 p-6">
        {current.passage && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-sm leading-relaxed whitespace-pre-line text-[var(--text-primary)]">
            {evidence.length > 0 ? (
              highlightEvidence(current.passage, evidence).map((part, partIdx) => (
                <Fragment key={partIdx}>
                  {part.evidence ? (
                    <mark className="rounded-sm bg-[var(--evidence)] px-0.5 text-inherit">
                      <Markup text={part.text} lang="ja" />
                    </mark>
                  ) : (
                    <Markup text={part.text} lang="ja" />
                  )}
                </Fragment>
              ))
            ) : (
              <Markup text={current.passage} lang="ja" />
            )}
          </div>
        )}

        {current.readingAudioId && <AudioPlayer audioId={current.readingAudioId} variant="reading" />}
        {current.audioId && <AudioPlayer audioId={current.audioId} />}

        <Markup text={current.stem} lang="ja" className="block text-base leading-relaxed font-bold text-[var(--text-primary)] sm:text-lg" />

        <div className="flex flex-col gap-2.5">
          {shownChoices.map((choice, idx) => {
            const choiceNumber = idx + 1;
            const isPicked = graded?.choice === choiceNumber;
            const isAnswer = graded?.answer === choiceNumber;
            let stateStyle =
              "border-[var(--border-subtle)] bg-[var(--surface-subtle)] hover:border-brand-500 text-[var(--text-primary)]";
            if (graded) {
              if (isAnswer) {
                stateStyle = "border-success-500 bg-success-500/15 text-[var(--text-primary)]";
              } else if (isPicked && !graded.correct) {
                stateStyle = "border-danger-500 bg-danger-500/10 text-[var(--text-primary)]";
              } else {
                stateStyle = "border-[var(--border-subtle)] bg-[var(--surface-subtle)] opacity-60";
              }
            }
            return (
              <button
                key={idx}
                type="button"
                disabled={Boolean(graded) || submitting}
                onClick={() => void choose(idx)}
                className={`pressable flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm font-semibold ${stateStyle}`}
              >
                <span className="flex items-center gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-extrabold tabular-nums">
                    {choiceNumber}
                  </span>
                  <Markup text={choice} lang="ja" />
                </span>
                {graded && isAnswer && <CheckCircle2 className="size-4 shrink-0 text-success-600 dark:text-success-500" aria-hidden />}
                {graded && isPicked && !graded.correct && <XCircle className="size-4 shrink-0 text-danger-500" aria-hidden />}
              </button>
            );
          })}
        </div>

        {failed && (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-danger-500/40 bg-danger-500/10 px-4 py-3 text-xs font-bold text-danger-600 dark:text-danger-400">
            <AlertCircle className="size-4 shrink-0" aria-hidden />
            <span>{t("diagGradeError")}</span>
          </div>
        )}

        {graded && (
          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold">
                {graded.correct ? (
                  <>
                    <CheckCircle2 className="size-4 text-success-600 dark:text-success-500" aria-hidden />
                    <span className="text-success-600 dark:text-success-500">{t("diagCorrectBadge")}</span>
                  </>
                ) : (
                  <>
                    <XCircle className="size-4 text-danger-500" aria-hidden />
                    <span className="text-danger-500">{t("diagWrongBadge")}</span>
                  </>
                )}
              </div>
              <button
                type="button"
                aria-pressed={isMastered}
                onClick={() => toggleMastered(current.id)}
                className={`pressable inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-bold ${
                  isMastered
                    ? "border-success-500 bg-success-500/15 text-success-600 dark:text-success-500"
                    : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
                }`}
              >
                <Check className="size-3.5" aria-hidden />
                {isMastered ? practiceT("unmaster") : practiceT("master")}
              </button>
            </div>

            {graded.explanation && (
              <p className="text-xs leading-relaxed whitespace-pre-line text-[var(--text-secondary)]">
                {graded.explanation}
              </p>
            )}

            {optionNotes.length > 0 && (
              <div className="flex flex-col gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                <p className="text-xs font-extrabold text-[var(--text-primary)]">{practiceT("otherOptions")}</p>
                <ul className="flex flex-col gap-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {optionNotes.map(([choiceNumber, reason]) => (
                    <li key={choiceNumber}>
                      <span className="font-bold text-[var(--text-primary)]">{choiceNumber}. </span>
                      <Markup text={reason} lang={graded.explanationLanguage} />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {graded.transcript && (
              <p className="border-t border-[var(--border-subtle)] pt-2.5 text-xs leading-relaxed whitespace-pre-line text-[var(--text-muted)]">
                {graded.transcript}
              </p>
            )}

            <button
              type="button"
              onClick={advance}
              className="pressable pop inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-extrabold text-white"
            >
              {index + 1 < questions.length ? t("diagNextCta") : t("dailyFinishCta")}
              <ArrowRight className="size-4" aria-hidden />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
