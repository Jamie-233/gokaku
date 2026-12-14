"use client";

import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  RotateCcw,
  Sparkles,
  Target,
  XCircle,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { AudioPlayer } from "@/components/practice/AudioPlayer";
import type { Level, Section } from "@/domain/jlpt";
import { Link } from "@/i18n/navigation";
import { checkAnswer } from "@/server/practiceActions";
import type { GradedAnswer } from "@/server/practiceContent";
import {
  evaluateDiagnostic,
  type DiagnosticQuestion,
  type DiagnosticResult,
  type SectionRating,
} from "@/study/diagnostic";
import { useDiagnosticResult } from "@/study/useStudySrs";

type DiagnosticSessionProps = {
  level: Level;
  questions: DiagnosticQuestion[];
};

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

export function DiagnosticSession({ level, questions }: DiagnosticSessionProps) {
  const locale = useLocale();
  const t = useTranslations("studyLoop");
  const sectionT = useTranslations("sections");
  const [savedResult, saveResult] = useDiagnosticResult(level);

  const [stage, setStage] = useState<"intro" | "running" | "report">("intro");
  const [index, setIndex] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [graded, setGraded] = useState<GradedAnswer | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, boolean>>({});
  const [activeResult, setActiveResult] = useState<DiagnosticResult | null>(null);
  const startedAtRef = useRef<number>(0);

  const current = questions[index];
  const levelUpper = level.toUpperCase();

  useEffect(() => {
    if (stage !== "running") return;
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage]);

  const startDiagnostic = useCallback(() => {
    startedAtRef.current = Date.now();
    setElapsedSeconds(0);
    setIndex(0);
    setGraded(null);
    setOutcomes({});
    setActiveResult(null);
    setStage("running");
  }, []);

  const choose = useCallback(
    async (choiceIndex: number) => {
      if (!current || graded || submitting) return;
      setSubmitting(true);
      try {
        const result = await checkAnswer(current.id, choiceIndex + 1, locale, "practice");
        if (result) {
          setGraded(result);
          setOutcomes((prev) => ({ ...prev, [current.id]: result.correct }));
        }
      } finally {
        setSubmitting(false);
      }
    },
    [current, graded, locale, submitting],
  );

  const advance = useCallback(() => {
    if (!graded || !current) return;
    const nextIndex = index + 1;
    if (nextIndex < questions.length) {
      setIndex(nextIndex);
      setGraded(null);
      return;
    }
    const elapsed = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    const mergedOutcomes = { ...outcomes, [current.id]: graded.correct };
    const report = evaluateDiagnostic(level, questions, mergedOutcomes, elapsed, Date.now());
    saveResult(report);
    setActiveResult(report);
    setStage("report");
  }, [current, graded, index, level, outcomes, questions, saveResult]);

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

  if (stage === "intro") {
    const distinctSections = Array.from(new Set(questions.map((q) => q.section)));
    return (
      <div className="flex flex-col gap-5">
        <section className="card flex flex-col gap-5 p-6">
          <div className="flex items-start gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-500/15 text-brand-500">
              <Compass className="size-6" aria-hidden />
            </span>
            <div>
              <h2 className="text-xl font-extrabold tracking-tight">
                {t("diagIntroTitle", { level: levelUpper })}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {t("diagIntroDesc", { count: questions.length })}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {distinctSections.map((section) => {
              const count = questions.filter((q) => q.section === section).length;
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

          {savedResult && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-500/30 bg-brand-500/10 px-4 py-3 text-xs font-bold">
              <span className="text-[var(--text-primary)]">
                {t("diagLastSummary", {
                  accuracy: savedResult.accuracy,
                  section: sectionLabel(savedResult.weakestSection),
                })}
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

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={startDiagnostic}
              className="pressable pop inline-flex h-12 items-center gap-2 rounded-xl bg-brand-500 px-6 text-sm font-extrabold text-white"
            >
              <Sparkles className="size-4" aria-hidden />
              {t("diagStartCta")}
            </button>
            <Link
              href={`/jlpt/${level}/plan`}
              className="pressable inline-flex h-12 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 text-sm font-bold text-[var(--text-secondary)]"
            >
              {t("studyPlanLink")}
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (stage === "report" && activeResult) {
    const weakestSlug = activeResult.weakestSection.toLowerCase();
    return (
      <div className="flex flex-col gap-5">
        <section className="card flex flex-col gap-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-brand-500">
                {t("diagReportEyebrow", { level: levelUpper })}
              </p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight">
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

          <div className="rounded-2xl border border-brand-500/40 bg-brand-500/10 p-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-brand-500">
              {t("diagWeakestLabel")}
            </p>
            <p className="mt-1 text-base font-extrabold text-[var(--text-primary)]">
              {t("diagWeakestAdvice", { section: sectionLabel(activeResult.weakestSection) })}
            </p>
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
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${ratingBadgeClass(item.rating)}`}
                    >
                      {ratingLabel(item.rating)}
                    </span>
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

          <div className="mt-2 flex flex-wrap gap-3">
            <Link
              href={`/jlpt/${level}/practice/${weakestSlug}`}
              className="pressable pop inline-flex h-12 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-extrabold text-white"
            >
              <Target className="size-4" aria-hidden />
              {t("diagPracticeWeakestCta", { section: sectionLabel(activeResult.weakestSection) })}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link
              href={`/jlpt/${level}/plan`}
              className="pressable inline-flex h-12 items-center gap-2 rounded-xl border border-brand-500/40 bg-brand-500/10 px-5 text-sm font-extrabold text-brand-500"
            >
              {t("diagOpenPlanCta")}
            </Link>
            <button
              type="button"
              onClick={startDiagnostic}
              className="pressable inline-flex h-12 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 text-sm font-bold text-[var(--text-secondary)]"
            >
              <RotateCcw className="size-4" aria-hidden />
              {t("diagRetakeCta")}
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (!current) return null;

  const progressPercent = Math.round(((index + (graded ? 1 : 0)) / questions.length) * 100);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--text-secondary)]">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-brand-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-brand-500">
            {sectionLabel(current.section)}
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
            {current.passage}
          </div>
        )}
        <p className="text-base font-bold leading-relaxed whitespace-pre-wrap text-[var(--text-primary)]">
          {current.stem}
        </p>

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
                  <span>{choiceText}</span>
                </span>
                {graded && isAnswer && <CheckCircle2 className="size-5 shrink-0 text-success-500" aria-hidden />}
                {graded && isPicked && !graded.correct && (
                  <XCircle className="size-5 shrink-0 text-danger-500" aria-hidden />
                )}
              </button>
            );
          })}
        </div>

        {graded && (
          <div className="mt-1 flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-brand-500">
              {graded.correct ? t("diagCorrectBadge") : t("diagWrongBadge")}
            </p>
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]">
              {graded.explanation}
            </p>
            {graded.transcript && (
              <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]">
                {graded.transcript}
              </p>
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
    </div>
  );
}
