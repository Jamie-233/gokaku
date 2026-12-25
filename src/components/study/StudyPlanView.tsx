"use client";

import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  Play,
  Sparkles,
  Target,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { track } from "@/analytics/client";
import type { Level } from "@/domain/jlpt";
import { formatJstDate, nextJlptExam } from "@/domain/jlptSchedule";
import { LANGUAGES } from "@/i18n/languages";
import { Link } from "@/i18n/navigation";
import { buildLocalSyncEntries, buildSyncSignature, syncMarkerKey } from "@/practice/localSync";
import { mergeGuestMastered, parseMastered, readMastered, subscribeMastered } from "@/practice/mastered";
import { isValidPlanDate, latestPlanDate } from "@/practice/plan";
import { dueReviewsForExam } from "@/practice/progress";
import { readProgress, useProgress } from "@/practice/useLearner";
import { savePlan, usePlanSync } from "@/practice/usePlanSync";
import { syncLocalProgress } from "@/server/practiceActions";
import {
  createDailyTaskRecord,
  inferWeakSections,
  summarizeDailyTask,
  type DailyTaskQuestion,
  type DailyTaskRecord,
} from "@/study/dailyTask";
import { pullDailyTask, recordDailyTask, type DailyTaskContext } from "@/study/dailyTaskSync";
import type { StudyStatus } from "@/study/model";
import {
  advanceToJstDay,
  computeDailyStudyPlan,
  DAILY_MINUTE_OPTIONS,
  jstTodayIso,
  resolvePlanDate,
  type DailyMinutes,
} from "@/study/plan";
import { buildSrsQueue } from "@/study/srs";
import { useStudyProgress } from "@/study/useStudyProgress";
import {
  useDailyTaskLocal,
  useDiagnosticResult,
  useStudyPlanSettings,
  useStudySrs,
} from "@/study/useStudySrs";
import { DailyTaskRunner } from "./DailyTaskRunner";

type StudyPlanViewProps = {
  level: Level;
  vocabIds: string[];
  grammarIds: string[];
  initialVocabProgress: Record<string, StudyStatus>;
  initialGrammarProgress: Record<string, StudyStatus>;
  signedIn: boolean;
  userId: string | null;
  questionPool: DailyTaskQuestion[];
  mockQuestionIds?: readonly string[];
};

const subscribeNoop = () => () => {};
const DAY_CHECK_INTERVAL_MS = 15_000;

export function StudyPlanView({
  level,
  vocabIds,
  grammarIds,
  initialVocabProgress,
  initialGrammarProgress,
  signedIn,
  userId,
  questionPool,
  mockQuestionIds = [],
}: StudyPlanViewProps) {
  const t = useTranslations("studyLoop");
  const sectionT = useTranslations("sections");
  const goalT = useTranslations("plan");
  const countdownT = useTranslations("countdown");
  const locale = useLocale();
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [settings, updateSettings] = useStudyPlanSettings(level);
  const [vocabProgress] = useStudyProgress("vocab", initialVocabProgress, signedIn);
  const [grammarProgress] = useStudyProgress("grammar", initialGrammarProgress, signedIn);
  const [vocabSrs] = useStudySrs("vocab", signedIn);
  const [grammarSrs] = useStudySrs("grammar", signedIn);
  const [diagnostic] = useDiagnosticResult(level);
  const [progress] = useProgress();
  usePlanSync();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const todayIso = useMemo(() => jstTodayIso(new Date(nowMs)), [nowMs]);
  const storedDailyTask = useDailyTaskLocal(level, todayIso, userId);
  const [runnerMode, setRunnerMode] = useState<"idle" | "running" | "complete">("idle");

  const refreshDay = useCallback(() => setNowMs((current) => advanceToJstDay(current, Date.now())), []);

  useEffect(() => {
    if (runnerMode !== "idle") return;
    const timer = window.setInterval(refreshDay, DAY_CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", refreshDay);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshDay);
    };
  }, [refreshDay, runnerMode]);

  const masteredRaw = useSyncExternalStore(
    subscribeMastered,
    () => readMastered("jlpt", userId),
    () => "[]",
  );
  const masteredIds = useMemo(() => parseMastered(masteredRaw), [masteredRaw]);

  const questionsById = useMemo(
    () => new Map(questionPool.map((item) => [item.id, item])),
    [questionPool],
  );

  const syncedRef = useRef(false);
  const viewedDateRef = useRef<string | null>(null);
  const cloudLoadedRef = useRef<string | null>(null);

  const [draftDate, setDraftDate] = useState<string | null>(null);
  const sharedDate = progress.plan?.exam === "jlpt" && progress.plan.level === level ? progress.plan.examDate : null;
  const planDate = useMemo(
    () => resolvePlanDate({ sharedDate, settings, todayIso }),
    [settings, sharedDate, todayIso],
  );
  const examDate = planDate.kind === "set" ? planDate.date : null;
  const scheduleUnannounced = nextJlptExam(nowMs) === null;

  useEffect(() => {
    if (!hydrated || !userId || syncedRef.current) return;
    syncedRef.current = true;
    mergeGuestMastered("jlpt", userId);
    const entries = buildLocalSyncEntries(readProgress());
    if (entries.length === 0) return;
    const marker = syncMarkerKey(userId);
    const signature = buildSyncSignature(entries);
    try {
      if (window.localStorage.getItem(marker) === signature) return;
    } catch {
      return;
    }
    void syncLocalProgress(entries)
      .then((result) => {
        if (!result.ok) return;
        try {
          window.localStorage.setItem(marker, signature);
        } catch {
          return;
        }
      })
      .catch(() => undefined);
  }, [hydrated, userId]);

  const dueReviewIds = useMemo(() => {
    const due = dueReviewsForExam(progress, "jlpt", nowMs);
    return due.filter((item) => item.level === level).map((item) => item.questionId);
  }, [level, nowMs, progress]);

  const weakSections = useMemo(
    () => inferWeakSections(diagnostic, progress.reviews, level),
    [diagnostic, level, progress.reviews],
  );

  const previewTask = useMemo(() => {
    if (storedDailyTask) return storedDailyTask;
    if (!hydrated || questionPool.length === 0) return null;
    return createDailyTaskRecord({
      level,
      dateIso: todayIso,
      dailyMinutes: settings.dailyMinutes,
      pool: questionPool,
      dueReviewIds,
      weakSections,
      solvedIds: progress.solved,
      masteredIds,
      mockQuestionIds,
    });
  }, [
    dueReviewIds,
    hydrated,
    level,
    masteredIds,
    mockQuestionIds,
    progress.solved,
    questionPool,
    settings.dailyMinutes,
    storedDailyTask,
    todayIso,
    weakSections,
  ]);

  const taskContext = useMemo<DailyTaskContext>(
    () => ({
      userId,
      onCompleted: (completed) => {
        const summary = summarizeDailyTask(completed, questionsById);
        track("daily_task_completed", {
          exam: "jlpt",
          level,
          locale,
          task_date: completed.dateIso,
          question_count: summary.total,
          correct_count: summary.correct,
          accuracy: summary.accuracy,
          elapsed_seconds: completed.elapsedSeconds,
        });
      },
    }),
    [level, locale, questionsById, userId],
  );

  const persistTask = useCallback(
    (next: DailyTaskRecord) => recordDailyTask(next, taskContext, (id) => questionsById.has(id)),
    [questionsById, taskContext],
  );

  useEffect(() => {
    if (!hydrated || !userId) return;
    const key = `${userId}:${level}:${todayIso}`;
    if (cloudLoadedRef.current === key) return;
    cloudLoadedRef.current = key;
    void pullDailyTask(level, todayIso, taskContext).catch(() => undefined);
  }, [hydrated, level, taskContext, todayIso, userId]);

  const activeTaskSummary = useMemo(
    () => (previewTask ? summarizeDailyTask(previewTask, questionsById) : null),
    [previewTask, questionsById],
  );

  useEffect(() => {
    if (!hydrated || viewedDateRef.current === todayIso || !previewTask || !activeTaskSummary) return;
    viewedDateRef.current = todayIso;
    track("daily_task_viewed", {
      exam: "jlpt",
      level,
      locale,
      task_date: todayIso,
      question_count: activeTaskSummary.total,
      weak_count: activeTaskSummary.bucketCounts.weak,
      due_count: activeTaskSummary.bucketCounts.due,
      supplement_count: activeTaskSummary.bucketCounts.supplement,
      is_completed: activeTaskSummary.isCompleted,
    });
  }, [activeTaskSummary, hydrated, level, locale, previewTask, todayIso]);

  const handleTargetDateChange = (nextDate: string) => {
    setDraftDate(nextDate);
    if (!isValidPlanDate(nextDate, nowMs)) return;
    updateSettings({ targetDate: nextDate, targetDateConfirmed: true });
    savePlan({ exam: "jlpt", level, examDate: nextDate, createdAt: Date.now() });
  };

  const confirmTargetDate = (date: string) => {
    updateSettings({ targetDate: date, targetDateConfirmed: true });
    if (!progress.plan) savePlan({ exam: "jlpt", level, examDate: date, createdAt: Date.now() });
  };

  const clearTargetDate = () => {
    updateSettings({ targetDate: null, targetDateConfirmed: false });
  };

  const handleDailyMinutesChange = (minutes: DailyMinutes) => {
    updateSettings({ dailyMinutes: minutes });
  };

  const startOrResumeDailyTask = () => {
    if (!previewTask) return;
    const isCompleted = summarizeDailyTask(previewTask, questionsById).isCompleted;
    if (isCompleted) {
      setRunnerMode("complete");
      return;
    }
    const resumed = Boolean(storedDailyTask && (storedDailyTask.startedAt !== null || Object.keys(storedDailyTask.outcomes).length > 0));
    const lockedRecord: DailyTaskRecord = storedDailyTask
      ? { ...storedDailyTask, startedAt: storedDailyTask.startedAt ?? Date.now() }
      : { ...previewTask, startedAt: Date.now() };
    persistTask(lockedRecord);
    track("daily_task_started", {
      exam: "jlpt",
      level,
      locale,
      task_date: lockedRecord.dateIso,
      question_count: lockedRecord.questionIds.length,
      daily_minutes: lockedRecord.dailyMinutes,
      resumed,
    });
    setRunnerMode("running");
  };

  const vocabEntries = useMemo(() => vocabIds.map((id) => ({ id })), [vocabIds]);
  const grammarEntries = useMemo(() => grammarIds.map((id) => ({ id })), [grammarIds]);

  const vocabMastered = vocabIds.filter((id) => vocabProgress[id] === "mastered").length;
  const grammarMastered = grammarIds.filter((id) => grammarProgress[id] === "mastered").length;

  const vocabDue = useMemo(
    () => buildSrsQueue(vocabEntries, vocabSrs, vocabProgress, nowMs).due.length,
    [vocabEntries, vocabSrs, vocabProgress, nowMs],
  );
  const grammarDue = useMemo(
    () => buildSrsQueue(grammarEntries, grammarSrs, grammarProgress, nowMs).due.length,
    [grammarEntries, grammarSrs, grammarProgress, nowMs],
  );

  const plan = useMemo(
    () =>
      computeDailyStudyPlan({
        targetDate: examDate,
        dailyMinutes: settings.dailyMinutes,
        todayIso,
        vocabTotal: vocabIds.length,
        vocabMastered,
        vocabDue,
        grammarTotal: grammarIds.length,
        grammarMastered,
        grammarDue,
      }),
    [
      examDate,
      settings.dailyMinutes,
      todayIso,
      vocabIds.length,
      vocabMastered,
      vocabDue,
      grammarIds.length,
      grammarMastered,
      grammarDue,
    ],
  );

  const vocabPercent = vocabIds.length > 0 ? Math.round((vocabMastered / vocabIds.length) * 100) : 0;
  const grammarPercent = grammarIds.length > 0 ? Math.round((grammarMastered / grammarIds.length) * 100) : 0;
  const levelUpper = level.toUpperCase();
  const weakestSection = diagnostic?.weakestSection ?? null;
  const focusSection = weakestSection ?? "VOC";
  const focusSectionName = sectionT(`${focusSection}.name`);
  const minutesChangeTomorrow = Boolean(storedDailyTask && storedDailyTask.dailyMinutes !== settings.dailyMinutes);

  if (runnerMode !== "idle" && (storedDailyTask ?? previewTask)) {
    const activeRecord = storedDailyTask ?? previewTask!;
    return (
      <DailyTaskRunner
        key={`${activeRecord.dateIso}:${runnerMode}:${activeRecord.questionIds.join()}`}
        level={level}
        record={activeRecord}
        questionsById={questionsById}
        userId={userId}
        initialView={runnerMode}
        onSaveRecord={persistTask}
        onExit={() => {
          refreshDay();
          setRunnerMode("idle");
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="card flex flex-col gap-4 border-brand-500/35 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-500 text-white">
              {activeTaskSummary?.isCompleted ? (
                <CheckCircle2 className="size-6" aria-hidden />
              ) : (
                <Play className="size-5" aria-hidden />
              )}
            </span>
            <div>
              <p className="text-xs font-extrabold text-brand-500">
                {t("dailyTaskDateBadge", { date: todayIso })}
              </p>
              <h2 className="mt-0.5 text-lg font-extrabold tracking-tight">
                {activeTaskSummary?.isCompleted
                  ? t("dailyCardDoneTitle", { level: levelUpper })
                  : t("dailyCardTitle", { level: levelUpper })}
              </h2>
              <p className="mt-1 text-xs font-semibold text-[var(--text-secondary)]">
                {t("dailyCardSubtitle")}
              </p>
            </div>
          </div>
          {activeTaskSummary && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-bold tabular-nums text-[var(--text-secondary)]">
              <Clock className="size-3.5" aria-hidden />
              {t("dailyEstimateBadge", {
                count: activeTaskSummary.total,
                minutes: activeTaskSummary.estimatedMinutes,
              })}
            </span>
          )}
        </div>

        {activeTaskSummary && activeTaskSummary.total > 0 ? (
          <>
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              <span className="rounded-full bg-brand-500/15 px-3 py-1 text-brand-500">
                {t("dailyBucketWeakCount", { count: activeTaskSummary.bucketCounts.weak })}
              </span>
              <span className="rounded-full bg-amber-500/15 px-3 py-1 text-amber-700 dark:text-amber-300">
                {t("dailyBucketDueCount", { count: activeTaskSummary.bucketCounts.due })}
              </span>
              <span className="rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-[var(--text-secondary)]">
                {t("dailyBucketSupplementCount", { count: activeTaskSummary.bucketCounts.supplement })}
              </span>
            </div>

            {(activeTaskSummary.answered > 0 || activeTaskSummary.isCompleted) && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[var(--text-secondary)]">
                    {activeTaskSummary.isCompleted
                      ? t("dailyProgressDone", {
                          correct: activeTaskSummary.correct,
                          total: activeTaskSummary.total,
                          accuracy: activeTaskSummary.accuracy,
                        })
                      : t("dailyProgressInFlight", {
                          done: activeTaskSummary.answered,
                          total: activeTaskSummary.total,
                        })}
                  </span>
                  <span className="tabular-nums text-[var(--text-muted)]">
                    {Math.round((activeTaskSummary.answered / activeTaskSummary.total) * 100)}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                  <div
                    className={`h-full rounded-full ${activeTaskSummary.isCompleted ? "bg-success-500" : "bg-brand-500"}`}
                    style={{ width: `${Math.round((activeTaskSummary.answered / activeTaskSummary.total) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {minutesChangeTomorrow && (
              <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)]">
                {t("dailyMinutesNextDayNote", { minutes: settings.dailyMinutes })}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={startOrResumeDailyTask}
                className="pressable pop inline-flex h-11 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-extrabold text-white"
              >
                {activeTaskSummary.isCompleted
                  ? t("dailyViewCompleteCta")
                  : activeTaskSummary.answered > 0
                    ? t("dailyResumeCta")
                    : t("dailyStartCta")}
                <ArrowRight className="size-4" aria-hidden />
              </button>
              <span className="text-xs font-semibold text-[var(--text-muted)]">{t("dailyFixedTodayNote")}</span>
            </div>
          </>
        ) : (
          <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]">
            {t("dailyEmptyPool")}
          </p>
        )}
      </section>

      <section className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-500/15 text-brand-500">
            <Compass className="size-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-base font-extrabold">{t("planDiagBannerTitle")}</h2>
            <p className="mt-0.5 text-xs font-semibold text-[var(--text-secondary)]">
              {diagnostic
                ? weakestSection
                  ? t("planDiagBannerDone", {
                      accuracy: diagnostic.accuracy,
                      section: focusSectionName,
                    })
                  : t("planDiagBannerPerfect", { accuracy: diagnostic.accuracy })
                : t("planDiagBannerEmpty", { level: levelUpper })}
            </p>
          </div>
        </div>
        <Link
          href={`/jlpt/${level}/diagnostic`}
          className="pressable pop inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-4 text-xs font-extrabold text-white"
        >
          {diagnostic ? t("diagRetakeCta") : t("planDiagBannerCta")}
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </section>

      <section className="card flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-xl bg-brand-500/15 text-brand-500">
              <Target className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="text-base font-extrabold">{t("planSettingsTitle")}</h2>
              {hydrated && planDate.kind === "set" && (
                <p className="text-xs text-[var(--text-secondary)]">
                  {sharedDate ? t("planJstSyncedNote") : t("planJstNote")}
                </p>
              )}
            </div>
          </div>
          {hydrated && planDate.kind === "set" && (
            <span className="rounded-full border border-brand-500/30 bg-brand-500/15 px-3 py-1 text-xs font-extrabold tabular-nums text-brand-500">
              {planDate.daysLeft === 0 ? countdownT("today") : t("planDaysLeft", { days: planDate.daysLeft })}
            </span>
          )}
          {hydrated && (planDate.kind === "none" || planDate.kind === "unconfirmed") && (
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-bold text-[var(--text-secondary)]">
              {t("planDateUnset")}
            </span>
          )}
        </div>

        {hydrated && planDate.kind !== "set" && (
          <div className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-3 text-xs font-semibold leading-relaxed text-[var(--text-secondary)]">
            {planDate.kind === "none" && <p>{t("planDateUnsetHint")}</p>}
            {planDate.kind === "ended" && <p>{goalT("ended")}</p>}
            {planDate.kind === "unconfirmed" && (
              <>
                <p className="text-[var(--text-primary)]">
                  {t("planDateUnconfirmed", { date: formatJstDate(planDate.date, LANGUAGES[locale].hreflang) })}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => confirmTargetDate(planDate.date)}
                    className="pressable pop min-h-11 rounded-xl bg-brand-500 px-4 text-xs font-extrabold text-white"
                  >
                    {t("planDateConfirmCta")}
                  </button>
                  <button
                    type="button"
                    onClick={clearTargetDate}
                    className="pressable min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 text-xs font-bold text-[var(--text-primary)]"
                  >
                    {t("planDateClearCta")}
                  </button>
                </div>
              </>
            )}
            {scheduleUnannounced && (
              <p>
                {t("planScheduleUnannounced")}{" "}
                <Link href="/jlpt/schedule" className="font-bold text-brand-500 underline-offset-4 hover:underline">
                  {countdownT("scheduleLink")}
                </Link>
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]">
              <Calendar className="size-3.5" aria-hidden />
              {t("planTargetDateLabel")}
            </span>
            <input
              type="date"
              min={todayIso}
              max={latestPlanDate(nowMs)}
              value={draftDate ?? (planDate.kind === "set" || planDate.kind === "ended" ? planDate.date : "")}
              onChange={(event) => handleTargetDateChange(event.target.value)}
              onBlur={() => setDraftDate(null)}
              className="h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 text-sm font-bold text-[var(--text-primary)] outline-none focus:border-brand-500"
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]">
              <Clock className="size-3.5" aria-hidden />
              {t("planDailyMinutesLabel")}
            </span>
            <div className="grid grid-cols-4 gap-2">
              {DAILY_MINUTE_OPTIONS.map((minutes: DailyMinutes) => (
                <button
                  key={minutes}
                  type="button"
                  onClick={() => handleDailyMinutesChange(minutes)}
                  className={`pressable h-11 rounded-xl border text-xs font-extrabold tabular-nums ${
                    settings.dailyMinutes === minutes
                      ? "border-brand-500 bg-brand-500 text-white"
                      : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                  }`}
                >
                  {t("planMinutesOption", { minutes })}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="card flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">{t("planTodayTitle", { level: levelUpper })}</h2>
          {plan.estimatedDaysToFinishDecks > 0 && (
            <span className="text-xs font-bold text-[var(--text-muted)]">
              {t("planPaceEstimate", { days: plan.estimatedDaysToFinishDecks })}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link
            href={`/jlpt/${level}/vocab?mode=review`}
            className="pressable flex items-center justify-between gap-3 rounded-2xl border border-brand-500/40 bg-brand-500/10 p-4"
          >
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-500 text-white">
                <Sparkles className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-extrabold text-[var(--text-primary)]">{t("taskSrsTitle")}</p>
                <p className="mt-0.5 text-xs font-semibold text-[var(--text-secondary)]">
                  {plan.reviewTarget > 0
                    ? t("taskSrsDueDesc", { count: plan.reviewTarget })
                    : t("taskSrsClearDesc")}
                </p>
              </div>
            </div>
            <ArrowRight className="size-4 shrink-0 text-brand-500" aria-hidden />
          </Link>

          <Link
            href={`/jlpt/${level}/vocab?mode=quiz`}
            className="pressable flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 hover:border-brand-500"
          >
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-brand-500">
                <BookOpen className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-extrabold text-[var(--text-primary)]">{t("taskVocabTitle")}</p>
                <p className="mt-0.5 text-xs font-semibold text-[var(--text-secondary)]">
                  {t("taskVocabDesc", { count: plan.newVocabTarget })}
                </p>
              </div>
            </div>
            <ArrowRight className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
          </Link>

          <Link
            href={`/jlpt/${level}/grammar?mode=quiz`}
            className="pressable flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 hover:border-brand-500"
          >
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-brand-500">
                <GraduationCap className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-extrabold text-[var(--text-primary)]">{t("taskGrammarTitle")}</p>
                <p className="mt-0.5 text-xs font-semibold text-[var(--text-secondary)]">
                  {t("taskGrammarDesc", { count: plan.newGrammarTarget })}
                </p>
              </div>
            </div>
            <ArrowRight className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
          </Link>

          <Link
            href={`/jlpt/${level}/practice/${focusSection.toLowerCase()}?daily=${plan.practiceQuestionsTarget}`}
            className="pressable flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 hover:border-brand-500"
          >
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-brand-500">
                <Target className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-extrabold text-[var(--text-primary)]">
                  {weakestSection
                    ? t("taskPracticeFocusTitle", { section: focusSectionName })
                    : t("taskPracticeTitle")}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-[var(--text-secondary)]">
                  {t("taskPracticeDesc", { count: plan.practiceQuestionsTarget })}
                </p>
              </div>
            </div>
            <ArrowRight className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
          </Link>
        </div>
      </section>

      <section className="card grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span>{t("planVocabMastery")}</span>
            <span className="tabular-nums text-[var(--text-muted)]">
              {vocabMastered} / {vocabIds.length} ({vocabPercent}%)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${vocabPercent}%` }} />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span>{t("planGrammarMastery")}</span>
            <span className="tabular-nums text-[var(--text-muted)]">
              {grammarMastered} / {grammarIds.length} ({grammarPercent}%)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
            <div className="h-full rounded-full bg-success-500" style={{ width: `${grammarPercent}%` }} />
          </div>
        </div>
      </section>
    </div>
  );
}
