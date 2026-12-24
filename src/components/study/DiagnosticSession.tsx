"use client";

import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  RotateCcw,
  Sparkles,
  Target,
  XCircle,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { track } from "@/analytics/client";
import { Markup } from "@/components/Markup";
import { AudioPlayer } from "@/components/practice/AudioPlayer";
import { parseQuestionType } from "@/content/questionTypes";
import type { Level, Section } from "@/domain/jlpt";
import { Link } from "@/i18n/navigation";
import { freshestRound } from "@/practice/dailySet";
import { buildLocalSyncEntries, buildSyncSignature, syncMarkerKey } from "@/practice/localSync";
import { highlightEvidence } from "@/practice/mastered";
import { SHORT_SET_SIZE, shortSetQuery } from "@/practice/shortSet";
import { readProgress, useProgress } from "@/practice/useLearner";
import { checkAnswer, syncLocalProgress } from "@/server/practiceActions";
import type { GradedAnswer } from "@/server/practiceContent";
import {
  diagnosticVersion,
  evaluateDiagnostic,
  selectDiagnosticQuestions,
  type DiagnosticDraft,
  type DiagnosticExperience,
  type DiagnosticQuestion,
  type DiagnosticResult,
  type SectionRating,
} from "@/study/diagnostic";
import { useArrivedFrom } from "@/study/useArrivedFrom";
import { useSessionTop } from "@/study/useSessionTop";
import {
  clearDiagnosticDraft,
  readRecentDiagnosticIds,
  recordRecentDiagnosticIds,
  useDiagnosticDraft,
  useDiagnosticPretest,
  useDiagnosticResult,
  useHasStudyPlan,
  writeDiagnosticDraft,
} from "@/study/useStudySrs";

type DiagnosticSessionProps = {
  level: Level;
  pool: Partial<Record<Section, DiagnosticQuestion[]>>;
  initialQuestions: DiagnosticQuestion[];
  practiceRounds: Partial<Record<Section, string[][]>>;
  userId: string | null;
  showLandingDetails?: boolean;
  faq?: ReactNode;
};

const SAMPLE_REPORT_ROWS: readonly { section: Section; correct: number; total: number; rating: SectionRating; preliminary: boolean }[] = [
  { section: "VOC", correct: 5, total: 6, rating: "strong", preliminary: false },
  { section: "GRA", correct: 2, total: 6, rating: "weak", preliminary: false },
  { section: "REA", correct: 1, total: 2, rating: "borderline", preliminary: true },
  { section: "LIS", correct: 3, total: 4, rating: "borderline", preliminary: true },
];

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function ratingBadgeClass(rating: SectionRating): string {
  if (rating === "strong") return "border-success-500/40 bg-success-500/15 text-success-600 dark:text-success-500";
  if (rating === "borderline") return "border-brand-500/40 bg-brand-500/15 text-brand-600 dark:text-brand-400";
  return "border-danger-500/40 bg-danger-500/15 text-danger-600 dark:text-danger-500";
}

function ratingBarClass(rating: SectionRating): string {
  if (rating === "strong") return "bg-success-500";
  if (rating === "borderline") return "bg-brand-500";
  return "bg-danger-500";
}

export function DiagnosticSession({
  level,
  pool,
  initialQuestions,
  practiceRounds,
  userId,
  showLandingDetails = false,
  faq = null,
}: DiagnosticSessionProps) {
  const locale = useLocale();
  const t = useTranslations("studyLoop");
  const sectionT = useTranslations("sections");
  const practiceT = useTranslations("practice");
  const [savedResult, saveResult] = useDiagnosticResult(level);
  const [progress, recordProgress] = useProgress();
  const planHref = `/jlpt/${level}/plan`;
  const arrivedFromPlan = useArrivedFrom(planHref);
  const hasStudyPlan = useHasStudyPlan(level);
  const showPlanLink =
    arrivedFromPlan || hasStudyPlan || (progress.plan?.exam === "jlpt" && progress.plan.level === level);

  const version = diagnosticVersion(level);
  const levelUpper = level.toUpperCase();

  const poolById = useMemo(() => {
    const map = new Map<string, DiagnosticQuestion>();
    for (const items of Object.values(pool)) {
      if (!items) continue;
      for (const item of items) map.set(item.id, item);
    }
    for (const item of initialQuestions) map.set(item.id, item);
    return map;
  }, [pool, initialQuestions]);

  const [stage, setStage] = useState<"intro" | "running" | "report">("intro");
  const [questions, setQuestions] = useState<DiagnosticQuestion[]>(initialQuestions);
  const [index, setIndex] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [graded, setGraded] = useState<GradedAnswer | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, boolean>>({});
  const [activeResult, setActiveResult] = useState<DiagnosticResult | null>(null);
  const rawDraft = useDiagnosticDraft(level);
  const savedDraft = useMemo(
    () => (rawDraft && rawDraft.questionIds.every((id) => poolById.has(id)) ? rawDraft : null),
    [poolById, rawDraft],
  );
  const [pretest, updatePretest] = useDiagnosticPretest(level);
  const startedAtRef = useRef<number>(0);
  const viewedRef = useRef(false);
  const reportedRef = useRef<number | null>(null);
  const syncingRef = useRef(false);

  const current = questions[index];
  const sessionTopRef = useSessionTop(`${stage}:${index}`);

  const syncSignedInProgress = useCallback(() => {
    if (!userId || syncingRef.current) return;
    const entries = buildLocalSyncEntries(readProgress());
    if (entries.length === 0) return;
    const marker = syncMarkerKey(userId);
    const signature = buildSyncSignature(entries);
    try {
      if (window.localStorage.getItem(marker) === signature) return;
    } catch {
      return;
    }
    syncingRef.current = true;
    void syncLocalProgress(entries)
      .then((result) => {
        if (!result.ok) return;
        try {
          window.localStorage.setItem(marker, signature);
        } catch {
          return;
        }
      })
      .catch(() => undefined)
      .finally(() => {
        syncingRef.current = false;
      });
  }, [userId]);

  useEffect(() => {
    if (rawDraft && !savedDraft) {
      clearDiagnosticDraft(level);
    }
    syncSignedInProgress();
  }, [level, rawDraft, savedDraft, syncSignedInProgress]);

  useEffect(() => {
    if (viewedRef.current) return;
    viewedRef.current = true;
    track("diagnostic_viewed", { exam: "jlpt", level, locale, diagnostic_version: version });
  }, [level, locale, version]);

  useEffect(() => {
    if (stage !== "report" || !activeResult) return;
    if (reportedRef.current === activeResult.completedAt) return;
    reportedRef.current = activeResult.completedAt;
    track("diagnostic_report_viewed", {
      exam: "jlpt",
      level,
      locale,
      diagnostic_version: activeResult.version,
      has_weak_section: activeResult.weakestSections.length > 0,
      missed_type_count: activeResult.missedTypes.length,
    });
  }, [activeResult, level, locale, stage]);

  useEffect(() => {
    if (stage !== "running") return;
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage]);

  const persistDraft = useCallback(
    (nextQuestions: readonly DiagnosticQuestion[], nextIndex: number, nextOutcomes: Record<string, boolean>) => {
      const elapsed = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000));
      const draft: DiagnosticDraft = {
        version,
        level,
        questionIds: nextQuestions.map((item) => item.id),
        index: nextIndex,
        outcomes: nextOutcomes,
        startedAt: startedAtRef.current,
        elapsedSeconds: elapsed,
      };
      writeDiagnosticDraft(level, draft);
    },
    [level, version],
  );

  const startDiagnostic = useCallback(
    (rotate = false) => {
      const recentIds = readRecentDiagnosticIds(level);
      const picked =
        rotate || recentIds.length > 0
          ? selectDiagnosticQuestions(pool, { level, seed: Date.now(), excludeIds: recentIds })
          : initialQuestions;
      const nextQuestions = picked.length > 0 ? picked : initialQuestions;
      clearDiagnosticDraft(level);
      startedAtRef.current = Date.now();
      setQuestions(nextQuestions);
      setElapsedSeconds(0);
      setIndex(0);
      setGraded(null);
      setFailed(false);
      setOutcomes({});
      setActiveResult(null);
      setStage("running");
      persistDraft(nextQuestions, 0, {});
      track("diagnostic_started", {
        exam: "jlpt",
        level,
        locale,
        diagnostic_version: version,
        question_count: nextQuestions.length,
        resumed: false,
      });
    },
    [initialQuestions, level, locale, persistDraft, pool, version],
  );

  const resumeDiagnostic = useCallback(() => {
    if (!savedDraft) return;
    const restored = savedDraft.questionIds
      .map((id) => poolById.get(id))
      .filter((item): item is DiagnosticQuestion => Boolean(item));
    if (restored.length !== savedDraft.questionIds.length) {
      clearDiagnosticDraft(level);
      startDiagnostic(false);
      return;
    }
    const nextUnanswered = restored.findIndex((item) => savedDraft.outcomes[item.id] === undefined);
    const resumeIndex = nextUnanswered === -1 ? restored.length - 1 : nextUnanswered;
    startedAtRef.current = Date.now() - savedDraft.elapsedSeconds * 1000;
    setQuestions(restored);
    setIndex(resumeIndex);
    setOutcomes(savedDraft.outcomes);
    setElapsedSeconds(savedDraft.elapsedSeconds);
    setGraded(null);
    setFailed(false);
    setActiveResult(null);
    setStage("running");
    track("diagnostic_started", {
      exam: "jlpt",
      level,
      locale,
      diagnostic_version: version,
      question_count: restored.length,
      resumed: true,
    });
  }, [level, locale, poolById, savedDraft, startDiagnostic, version]);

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
        const nextOutcomes = { ...outcomes, [current.id]: result.correct };
        setGraded(result);
        setOutcomes(nextOutcomes);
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
        persistDraft(questions, index, nextOutcomes);
      } catch {
        setFailed(true);
      } finally {
        setSubmitting(false);
      }
    },
    [current, graded, index, locale, outcomes, persistDraft, questions, recordProgress, submitting],
  );

  const advance = useCallback(() => {
    if (!graded || !current) return;
    const nextIndex = index + 1;
    if (nextIndex < questions.length) {
      setIndex(nextIndex);
      setGraded(null);
      setFailed(false);
      persistDraft(questions, nextIndex, outcomes);
      return;
    }
    const elapsed = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    const mergedOutcomes = { ...outcomes, [current.id]: graded.correct };
    const report = evaluateDiagnostic(level, questions, mergedOutcomes, elapsed, Date.now());
    clearDiagnosticDraft(level);
    recordRecentDiagnosticIds(
      level,
      questions.map((item) => item.id),
    );
    saveResult(report);
    setActiveResult(report);
    setStage("report");
    syncSignedInProgress();
    track("diagnostic_completed", {
      exam: "jlpt",
      level,
      locale,
      diagnostic_version: report.version,
      question_count: report.total,
      correct_count: report.correct,
      accuracy: report.accuracy,
      elapsed_seconds: report.elapsedSeconds,
    });
  }, [current, graded, index, level, locale, outcomes, persistDraft, questions, saveResult, syncSignedInProgress]);

  useEffect(() => {
    if (stage !== "running" || !current) return;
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
  }, [advance, choose, current, graded, stage]);

  const sectionLabel = (section: Section) => sectionT(`${section}.name`);
  const ratingLabel = (rating: SectionRating) => {
    if (rating === "strong") return t("diagRatingStrong");
    if (rating === "borderline") return t("diagRatingBorderline");
    return t("diagRatingWeak");
  };
  const questionTypeLabel = (type: string) => {
    const parsed = parseQuestionType(type);
    return parsed ? practiceT(`types.${parsed}`) : type;
  };

  if (stage === "intro") {
    const distinctSections = Array.from(new Set(initialQuestions.map((q) => q.section)));
    const draftAnswered = savedDraft ? Object.keys(savedDraft.outcomes).length : 0;
    const experiences: DiagnosticExperience[] = ["first", "retake", "review"];

    return (
      <div className="flex flex-col gap-5">
        <section className="card flex flex-col gap-5 p-6">
          <div className="flex items-start gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-500/15 text-brand-500">
              <Compass className="size-6" aria-hidden />
            </span>
            <div>
              <h2 className="text-xl font-extrabold tracking-tight">
                {level === "n2" ? t("diagN2IntroTitle") : t("diagIntroTitle", { level: levelUpper })}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {level === "n2"
                  ? t("diagN2IntroDesc", { count: initialQuestions.length })
                  : t("diagIntroDesc", { count: initialQuestions.length })}
              </p>
              {level === "n2" && (
                <p className="mt-2 inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-bold text-[var(--text-secondary)]">
                  {t("diagExamCycleNote")}
                </p>
              )}
            </div>
          </div>

          {savedDraft && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-500/40 bg-brand-500/10 px-4 py-3 text-xs font-bold">
              <span className="text-[var(--text-primary)]">
                {t("diagDraftFound", { done: draftAnswered, total: savedDraft.questionIds.length })}
              </span>
              <button
                type="button"
                onClick={resumeDiagnostic}
                className="pressable rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-extrabold text-white"
              >
                {t("diagResumeCta")}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => startDiagnostic(false)}
              className="pressable pop inline-flex h-12 items-center gap-2 rounded-xl bg-brand-500 px-6 text-sm font-extrabold text-white"
            >
              <Sparkles className="size-4" aria-hidden />
              {level === "n2" ? t("diagN2StartCta") : t("diagStartCta")}
            </button>
            {showPlanLink && (
              <Link
                href={planHref}
                className="pressable inline-flex h-12 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 text-sm font-bold text-[var(--text-secondary)]"
              >
                {t("studyPlanLink")}
              </Link>
            )}
          </div>

          {savedResult && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-xs font-bold">
              <span className="text-[var(--text-primary)]">
                {savedResult.weakestSection
                  ? t("diagLastSummary", {
                      accuracy: savedResult.accuracy,
                      section: savedResult.weakestSections.map(sectionLabel).join(" / "),
                    })
                  : t("diagLastSummaryPerfect", { accuracy: savedResult.accuracy })}
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveResult(savedResult);
                  setStage("report");
                }}
                className="text-brand-500 underline underline-offset-2"
              >
                {t("diagViewLast")}
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {distinctSections.map((section) => {
              const count = initialQuestions.filter((q) => q.section === section).length;
              return (
                <div
                  key={section}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5 text-center"
                >
                  <p className="text-xs font-bold text-[var(--text-secondary)]">{sectionLabel(section)}</p>
                  <p className="mt-0.5 text-sm font-extrabold tabular-nums text-[var(--text-primary)]">
                    {t("diagSectionCount", { count })}
                  </p>
                </div>
              );
            })}
          </div>

          {level === "n2" && (
            <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
              <div>
                <p className="text-xs font-extrabold text-[var(--text-primary)]">{t("diagPretestTitle")}</p>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">{t("diagPretestPrivacy")}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {experiences.map((item) => {
                  const selected = pretest.experience === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => updatePretest({ experience: selected ? null : item })}
                      className={`pressable rounded-full border px-3.5 py-1.5 text-xs font-bold ${
                        selected
                          ? "border-brand-500 bg-brand-500 text-white"
                          : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {t(`diagPretestExp.${item}`)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {showLandingDetails && (
          <section className="card flex flex-col gap-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold">{t("diagSampleTitle")}</h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{t("diagSampleDesc")}</p>
              </div>
              <span className="rounded-full border border-[var(--border-strong)] bg-[var(--highlight-bg)] px-3 py-1 text-xs font-extrabold text-[var(--highlight-text)]">
                {t("diagSampleBadge")}
              </span>
            </div>
            <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
              {SAMPLE_REPORT_ROWS.map((row) => {
                const percent = Math.round((row.correct / row.total) * 100);
                return (
                  <div key={row.section} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                      <span>{sectionLabel(row.section)}</span>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-[var(--text-secondary)]">
                          {row.correct}/{row.total} ({percent}%)
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${
                            row.preliminary
                              ? "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
                              : ratingBadgeClass(row.rating)
                          }`}
                        >
                          {row.preliminary ? t("diagPreliminaryBadge") : ratingLabel(row.rating)}
                        </span>
                      </div>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-card)]">
                      <div
                        className={`h-full rounded-full ${ratingBarClass(row.rating)}`}
                        style={{ width: `${Math.max(8, percent)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              <p className="pt-1 text-xs text-[var(--text-muted)]">{t("diagSampleFootnote")}</p>
            </div>
          </section>
        )}
        {faq}
      </div>
    );
  }

  if (stage === "report" && activeResult) {
    const primaryWeak = activeResult.weakestSection;
    const weakestNames = activeResult.weakestSections.map(sectionLabel).join(" / ");
    const missedCount = activeResult.total - activeResult.correct;
    const weakestIsPreliminary = activeResult.sections.some(
      (item) => item.section === primaryWeak && item.sampleConfidence === "preliminary",
    );
    const answeredIds = readRecentDiagnosticIds(level).slice(0, activeResult.total);
    const practiceSetFor = (section: Section) => {
      const rounds = practiceRounds[section] ?? [];
      const round = freshestRound(rounds, answeredIds);
      return {
        count: rounds[round]?.length ?? SHORT_SET_SIZE,
        href: `/jlpt/${level}/practice/${section.toLowerCase()}${shortSetQuery(null, round)}`,
      };
    };
    const weakestSet = primaryWeak ? practiceSetFor(primaryWeak) : null;

    return (
      <div className="flex flex-col gap-5">
        <section
          ref={sessionTopRef}
          tabIndex={-1}
          aria-labelledby="diagnostic-report-title"
          className="card flex scroll-mt-20 flex-col gap-4 p-6 outline-none"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-brand-500">
                {t("diagReportEyebrow", { level: levelUpper })}
              </p>
              <h2 id="diagnostic-report-title" className="mt-1 text-2xl font-extrabold tracking-tight">
                {t("diagReportHeadline", {
                  correct: activeResult.correct,
                  total: activeResult.total,
                  accuracy: activeResult.accuracy,
                })}
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-bold tabular-nums text-[var(--text-secondary)]">
              <Clock className="size-3.5" aria-hidden />
              {formatClock(activeResult.elapsedSeconds)}
            </span>
          </div>

          <div
            className={`rounded-2xl border p-4 ${
              primaryWeak
                ? "border-brand-500/40 bg-brand-500/10"
                : "border-success-500/40 bg-success-500/10"
            }`}
          >
            <p className={`text-xs font-extrabold uppercase tracking-wider ${primaryWeak ? "text-brand-500" : "text-success-600 dark:text-success-500"}`}>
              {primaryWeak
                ? weakestIsPreliminary
                  ? t("diagPreliminaryBadge")
                  : t("diagWeakestLabel")
                : t("diagPerfectLabel")}
            </p>
            <p className="mt-1 text-base font-extrabold text-[var(--text-primary)]">
              {primaryWeak
                ? weakestIsPreliminary
                  ? t("diagWeakestPreliminaryAdvice", { sections: weakestNames })
                  : activeResult.weakestSections.length > 1
                    ? t("diagWeakestTiedAdvice", { sections: weakestNames })
                    : t("diagWeakestAdvice", { section: weakestNames })
                : t("diagPerfectAdvice")}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{t("diagSampleDisclaimer")}</p>
          </div>

          <div className="flex flex-col gap-3">
            {activeResult.sections.map((item) => (
              <div key={item.section} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="text-[var(--text-primary)]">{sectionLabel(item.section)}</span>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-[var(--text-secondary)]">
                      {item.correct}/{item.total} ({item.accuracy}%)
                    </span>
                    {item.sampleConfidence === "preliminary" ? (
                      <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--text-secondary)]">
                        {t("diagPreliminaryBadge")}
                      </span>
                    ) : (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${ratingBadgeClass(item.rating)}`}
                      >
                        {ratingLabel(item.rating)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                  <div
                    className={`h-full rounded-full transition-all ${ratingBarClass(item.rating)}`}
                    style={{ width: `${Math.max(6, item.accuracy)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {activeResult.missedTypes.length > 0 && (
            <div className="flex flex-col gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
              <p className="text-xs font-extrabold text-[var(--text-primary)]">{t("diagMissedTypesTitle")}</p>
              <ul className="flex flex-col gap-1.5">
                {activeResult.missedTypes.map((item) => (
                  <li key={`${item.section}:${item.questionType}`} className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {sectionLabel(item.section)} · {questionTypeLabel(item.questionType)}
                    </span>
                    <Link
                      href={practiceSetFor(item.section).href}
                      className="shrink-0 font-bold tabular-nums text-brand-500 hover:underline"
                    >
                      {t("diagMissedTypeCount", { missed: item.missed, total: item.total })}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {missedCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]">
              <span>{t("diagMistakesSavedNote", { count: missedCount })}</span>
              <Link href="/jlpt/mistakes" className="inline-flex items-center gap-1 font-extrabold text-brand-500 hover:underline">
                <BookOpen className="size-3.5" aria-hidden />
                {t("diagOpenMistakesCta")}
              </Link>
            </div>
          )}

          <div className="mt-2 flex flex-wrap gap-3">
            {primaryWeak && weakestSet ? (
              <Link
                href={weakestSet.href}
                className="pressable pop inline-flex h-12 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-extrabold text-white"
              >
                <Target className="size-4" aria-hidden />
                {t("diagPracticeWeakestCta", { section: sectionLabel(primaryWeak), count: weakestSet.count })}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            ) : (
              <Link
                href={`/jlpt/${level}/mock/${level}-01`}
                className="pressable pop inline-flex h-12 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-extrabold text-white"
              >
                <Target className="size-4" aria-hidden />
                {t("diagTryMockCta", { level: levelUpper })}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            )}
            <Link
              href={planHref}
              className="pressable inline-flex h-12 items-center gap-2 rounded-xl border border-brand-500/40 bg-brand-500/10 px-5 text-sm font-extrabold text-brand-500"
            >
              {t("diagOpenPlanCta")}
            </Link>
            <button
              type="button"
              onClick={() => startDiagnostic(true)}
              className="pressable inline-flex h-12 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 text-sm font-bold text-[var(--text-secondary)]"
            >
              <RotateCcw className="size-4" aria-hidden />
              {t("diagRetakeCta")}
            </button>
          </div>
        </section>
        {faq}
      </div>
    );
  }

  if (!current) return null;

  const progressPercent = Math.round(((index + (graded ? 1 : 0)) / questions.length) * 100);
  const evidenceQuotes = graded?.evidence ?? [];
  const optionNotes = graded?.optionNotes ?? null;

  return (
    <section
      ref={sessionTopRef}
      tabIndex={-1}
      aria-labelledby="diagnostic-question-label"
      className="flex scroll-mt-20 flex-col gap-4 outline-none"
    >
      <div className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--text-secondary)]">
        <div id="diagnostic-question-label" className="flex items-center gap-2">
          <span className="rounded-full bg-brand-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-brand-500">
            {sectionLabel(current.section)}
          </span>
          <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold">
            {questionTypeLabel(current.questionType)}
          </span>
          <span className="tabular-nums">
            {index + 1} / {questions.length}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Clock className="size-3.5" aria-hidden />
          {formatClock(elapsedSeconds)}
        </span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
        <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${progressPercent}%` }} />
      </div>

      <div className="card flex flex-col gap-4 p-5 sm:p-6">
        {current.audioId && <AudioPlayer audioId={current.audioId} />}
        {current.readingAudioId && <AudioPlayer audioId={current.readingAudioId} variant="reading" />}
        {current.passage && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-sm leading-relaxed whitespace-pre-wrap text-[var(--text-primary)]">
            {evidenceQuotes.length > 0 ? (
              highlightEvidence(current.passage, evidenceQuotes).map((part, idx) => (
                <Fragment key={idx}>
                  {part.evidence ? (
                    <mark className="rounded bg-[var(--highlight-bg)] px-0.5 text-[var(--highlight-text)]">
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
        <Markup
          text={current.stem}
          lang="ja"
          className="block text-base font-bold leading-relaxed whitespace-pre-wrap text-[var(--text-primary)]"
        />

        <div className="flex flex-col gap-2.5">
          {current.choices.map((choiceText, choiceIdx) => {
            const number = choiceIdx + 1;
            const isPicked = graded?.choice === number;
            const isAnswer = graded?.answer === number;
            let style =
              "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-brand-500";
            if (graded) {
              if (isAnswer) {
                style = "border-success-500 bg-success-500/15 text-[var(--text-primary)]";
              } else if (isPicked && !graded.correct) {
                style = "border-danger-500 bg-danger-500/15 text-[var(--text-primary)]";
              } else {
                style = "border-[var(--border-subtle)] bg-[var(--surface-subtle)] opacity-60";
              }
            }
            return (
              <button
                key={number}
                type="button"
                disabled={Boolean(graded) || submitting}
                onClick={() => void choose(choiceIdx)}
                className={`pressable flex min-h-12 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-start text-sm font-bold transition-colors ${style}`}
              >
                <span className="flex items-center gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-extrabold tabular-nums">
                    {number}
                  </span>
                  <Markup text={choiceText} lang="ja" />
                </span>
                {graded && isAnswer && <CheckCircle2 className="size-5 shrink-0 text-success-500" aria-hidden />}
                {graded && isPicked && !graded.correct && (
                  <XCircle className="size-5 shrink-0 text-danger-500" aria-hidden />
                )}
              </button>
            );
          })}
        </div>

        {failed && (
          <p role="alert" className="flex items-center gap-2 rounded-xl bg-danger-500/15 px-4 py-3 text-sm font-semibold text-[var(--text-danger)]">
            <AlertCircle className="size-4 shrink-0" aria-hidden />
            {t("diagGradeError")}
          </p>
        )}

        {graded && (
          <div className="mt-1 flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-brand-500">
              {graded.correct ? t("diagCorrectBadge") : t("diagWrongBadge")}
            </p>
            <Markup
              text={graded.explanation}
              lang={graded.explanationLanguage}
              className="block text-sm leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]"
            />
            {optionNotes && (
              <div className="flex flex-col gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-xs">
                <p className="font-extrabold text-[var(--text-primary)]">{practiceT("otherOptions")}</p>
                <ul className="flex flex-col gap-1 text-[var(--text-secondary)]">
                  {Object.entries(optionNotes).map(([num, note]) => (
                    <li key={num} className="leading-relaxed">
                      <span className="font-bold text-[var(--text-primary)]">{num}. </span>
                      <Markup text={note} lang={graded.explanationLanguage} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {graded.transcript && (
              <Markup
                text={graded.transcript}
                lang="ja"
                className="block rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]"
              />
            )}
            <button
              type="button"
              onClick={advance}
              className="pressable pop inline-flex h-11 items-center justify-center gap-2 self-end rounded-xl bg-brand-500 px-5 text-sm font-extrabold text-white"
            >
              {index + 1 < questions.length ? t("diagNextCta") : t("diagFinishCta")}
              <ArrowRight className="size-4" aria-hidden />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
