"use client";

import { ArrowRight, CheckCircle2, ChevronRight, CircleDashed, EyeOff, Info, Lock, RotateCcw, Undo2, XCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect } from "react";
import { track } from "@/analytics/client";
import { WasureArt } from "@/components/wasure/WasureArt";
import { WasureSays } from "@/components/wasure/WasureSays";
import { Markup } from "@/components/Markup";
import { QuestionStem } from "@/components/QuestionStem";
import { SceneImage } from "@/components/practice/SceneImage";
import { ShareCardButton } from "@/components/ShareCardModal";
import { EXAMS } from "@/domain/exams";
import { recommendedPracticeSections, type MockScoreResult } from "@/domain/jlptScore";
import type { MockGrade, MockTarget } from "@/domain/mockExam";
import type { MockMode } from "@/domain/mockMode";
import type { BreakdownView } from "@/domain/questionTypeBreakdown";
import { LANGUAGES } from "@/i18n/languages";
import { Link } from "@/i18n/navigation";
import type { MockPaperSource, MockQuestionReview, MockReviewTally } from "@/server/mockContent";
import { ToeicResultSummary } from "./ToeicResultSummary";

type MockResultViewProps = {
  target: MockTarget;
  mode: MockMode | null;
  grade: MockGrade;
  review: MockQuestionReview[];
  tally: MockReviewTally;
  paper: MockPaperSource;
  onRetake?: () => void;
};

export function MockResultView({ target, mode, grade, review, tally, paper, onRetake }: MockResultViewProps) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      {grade.exam === "toeic" ? (
        <ToeicResultSummary target={target} mode={mode} grade={grade} onRetake={onRetake} />
      ) : (
        <JlptResultSummary mockId={target.mockId} mode={mode} score={grade.score} breakdown={grade.breakdown} onRetake={onRetake} />
      )}
      <MockReviewList target={target} review={review} tally={tally} paper={paper} />
    </div>
  );
}

type JlptResultSummaryProps = {
  mockId: string;
  mode: MockMode | null;
  score: MockScoreResult;
  breakdown: BreakdownView;
  onRetake?: () => void;
};

function JlptResultSummary({ mockId, mode, score, breakdown, onRetake }: JlptResultSummaryProps) {
  const t = useTranslations("mock.result");
  const mockT = useTranslations("mock");
  const practiceT = useTranslations("practice");
  const shareT = useTranslations("shareCard");
  const sectionsT = useTranslations("sections");
  const wasure = useTranslations("wasure");
  const levelName = score.level.toUpperCase();
  const mockLabel = mockId.toUpperCase();
  const focusSections = recommendedPracticeSections(score);

  useEffect(() => {
    track("mock_result_viewed", { exam: "jlpt", mock: mockId, mode, level: score.level, passed: score.passed });
  }, [mockId, mode, score.level, score.passed]);

  const shareData = {
    eyebrow: score.passed ? shareT("passedLabel") : t("estimatedBadge").toUpperCase(),
    headline: mockT("title", { level: levelName, id: mockLabel }),
    scoreText: `${score.totalScore} / ${score.totalMax}`,
    subline: t("passLine", { mark: score.passMark, max: score.totalMax }),
    passed: score.passed,
    details: score.categories
      .filter((category) => category.assessed)
      .map((category) => ({
        label: t(`categories.${category.key}`),
        value: `${category.score}/${category.maxScore}`,
      })),
  };

  return (
    <>
      <section className="card flex flex-col items-center gap-5 p-6 text-center sm:p-8">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="rounded-full border border-[var(--border-strong)] bg-[var(--highlight-bg)] px-3 py-1 text-xs font-extrabold text-[var(--highlight-text)]">
            {t("estimatedBadge")}
          </span>
          {mode && (
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-extrabold text-[var(--text-secondary)]">
              {t("mode")}: {mockT(`modes.${mode}.name`)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-4">
          <WasureArt
            scene={score.passed ? "passed" : "body-fat"}
            className={`size-24 shrink-0 origin-bottom ${score.passed ? "animate-wasure-deflate" : "animate-wasure-idle"}`}
          />
          <div className="text-start">
            <h1 className={`text-2xl font-extrabold sm:text-3xl ${score.passed ? "text-success-600 dark:text-success-500" : "text-brand-500"}`}>
              {score.passed ? t("passed") : t("failed")}
            </h1>
            <p className="mt-1 text-sm font-semibold text-[var(--text-secondary)]">
              {mockT("title", { level: levelName, id: mockLabel })}
            </p>
            {score.passed && <WasureSays line={wasure("passed")} className="mt-2" />}
          </div>
        </div>

        <div className="flex flex-col items-center gap-1">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">{t("totalScore")}</p>
          <p className="font-[family-name:var(--font-heading)] text-5xl font-extrabold tabular-nums">
            {score.totalScore}
            <span className="text-2xl font-bold text-[var(--text-muted)]"> / {score.totalMax}</span>
          </p>
          <p className="text-sm font-semibold text-[var(--text-secondary)]">
            {t("passLine", { mark: score.passMark, max: score.totalMax })}
          </p>
        </div>

        <div className="grid w-full gap-3 sm:grid-cols-2 md:grid-cols-3">
          {score.categories.map((category) => (
            <div key={category.key} className="flex flex-col gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-start">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-secondary)]">{t(`categories.${category.key}`)}</span>
                <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                  {category.assessed ? t("sectionPassLine", { mark: category.passMark }) : t("notAssessed")}
                </span>
              </div>
              {category.assessed ? (
                <>
                  <p className="text-2xl font-extrabold tabular-nums">
                    {category.score}
                    <span className="text-sm font-semibold text-[var(--text-muted)]"> / {category.maxScore}</span>
                  </p>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[var(--surface-card)]">
                    <div
                      className={`h-full ${category.passed ? "bg-success-500" : "bg-brand-500"}`}
                      style={{ width: `${Math.min(100, (category.score / category.maxScore) * 100)}%` }}
                    />
                  </div>
                  <p className="text-xs tabular-nums text-[var(--text-muted)]">
                    {category.correctCount} / {category.questionCount}
                  </p>
                </>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">—</p>
              )}
            </div>
          ))}
        </div>

        {focusSections.length > 0 && (
          <div className="flex w-full flex-col gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-start">
            <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--text-secondary)]">
              {t("focusTitle")}
            </p>
            <div className="flex flex-wrap gap-2">
              {focusSections.map((section) => (
                <Link
                  key={section}
                  href={`/jlpt/${score.level}/practice/${section.toLowerCase()}`}
                  className="pressable inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--highlight-bg)] hover:text-[var(--highlight-text)]"
                >
                  {t("practiceSection", { section: sectionsT(`${section}.name`) })}
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              ))}
            </div>
          </div>
        )}

        {score.partial && (
          <p className="flex items-start gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start text-xs text-[var(--text-secondary)]">
            <Info className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
            <span>{t("partialNote", { assessed: score.totalMax })}</span>
          </p>
        )}

        <p className="max-w-xl text-xs leading-relaxed text-[var(--text-muted)]">{t("disclaimer")}</p>

        <div className="grid w-full max-w-md gap-3 sm:grid-cols-2">
          <ShareCardButton data={shareData} filename={`gokaku-${mockId}`} />
          {onRetake ? (
            <button
              type="button"
              onClick={onRetake}
              className="pressable pop inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand-500 px-5 font-bold text-white"
            >
              <RotateCcw className="size-4" aria-hidden />
              {t("retake")}
            </button>
          ) : (
            <Link
              href={`/jlpt/${score.level}/mock/${mockId}`}
              className="pressable pop inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand-500 px-5 font-bold text-white"
            >
              <RotateCcw className="size-4" aria-hidden />
              {t("retake")}
            </Link>
          )}
        </div>
        <Link
          href={`/jlpt/${score.level}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <Undo2 className="size-4" aria-hidden />
          {t("backToLevel", { level: levelName })}
        </Link>
      </section>

      {breakdown.kind === "full" && breakdown.rows.length > 0 && (
        <section aria-labelledby="breakdown-title" className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="breakdown-title" className="text-xl font-extrabold">
              {t("breakdownTitle")}
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">{t("breakdownBody")}</p>
          </div>
          <ul className="card flex flex-col divide-y divide-[var(--border-subtle)] overflow-hidden p-0">
            {breakdown.rows.map((row) => {
              const ratio = row.correct / row.total;
              const sectionName = sectionsT(`${row.section}.name`);
              return (
                <li key={row.type}>
                  <Link
                    href={`/jlpt/${score.level}/practice/${row.section.toLowerCase()}`}
                    aria-label={`${row.name} · ${t("typeScore", { correct: row.correct, total: row.total })} · ${t("practiceSection", { section: sectionName })}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-[var(--surface-subtle)]"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-bold" lang="ja">
                          {row.name}
                        </span>
                        <span
                          className={`shrink-0 text-sm font-extrabold tabular-nums ${
                            row.correct === row.total ? "text-success-600 dark:text-success-500" : "text-brand-500"
                          }`}
                        >
                          {t("typeScore", { correct: row.correct, total: row.total })}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <div
                          className={`h-full ${row.correct === row.total ? "bg-success-500" : "bg-brand-500"}`}
                          style={{ width: `${ratio * 100}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-[var(--text-muted)]">
                        {t("practiceSection", { section: sectionName })}
                      </span>
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-[var(--text-muted)]" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {breakdown.kind === "teaser" && breakdown.typeCount > 0 && (
        <section aria-labelledby="breakdown-title" className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <h2 id="breakdown-title" className="inline-flex items-center gap-2 text-lg font-extrabold">
              <Lock className="size-4 text-brand-500" aria-hidden />
              {t("breakdownTitle")}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {t("breakdownLockedBody", { count: breakdown.typeCount })}
            </p>
          </div>
          <Link
            href="/pricing"
            className="pressable pop inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-2xl bg-brand-500 px-5 text-sm font-bold text-white"
          >
            <Lock className="size-4" aria-hidden />
            {practiceT("unlockCta")}
          </Link>
        </section>
      )}

    </>
  );
}

function MockReviewList({
  target,
  review,
  tally,
  paper,
}: {
  target: MockTarget;
  review: MockQuestionReview[];
  tally: MockReviewTally;
  paper: MockPaperSource;
}) {
  const t = useTranslations("mock.result");
  const practiceT = useTranslations("practice");
  const locale = useLocale();
  const { questionLanguage, choiceMarkers } = EXAMS[target.exam];
  const choiceText = (item: MockQuestionReview, choice: number) => {
    const marker = choiceMarkers[choice - 1] ?? String(choice);
    const text = item.choices[choice - 1];
    return text ? `${marker}. ${text}` : marker;
  };

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-extrabold">{t("reviewTitle")}</h2>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(
          [
            ["correct", tally.correct, "text-success-600 dark:text-success-500"],
            ["wrong", tally.wrong, "text-brand-500"],
            ["unanswered", tally.unanswered, "text-[var(--text-secondary)]"],
            ["unrecoverable", tally.unrecoverable, "text-[var(--text-muted)]"],
          ] as const
        )
          .filter(([key, count]) => key !== "unrecoverable" || count > 0 || paper === "legacy")
          .map(([key, count, tone]) => (
            <div key={key} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5">
              <dt className="text-xs font-bold text-[var(--text-secondary)]">{t(`tally.${key}`)}</dt>
              <dd className={`text-2xl font-extrabold tabular-nums ${tone}`}>{count}</dd>
            </div>
          ))}
      </dl>
      {paper === "legacy" && (
        <p className="flex items-start gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          <Info className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
          <span>{t("legacyNote", { count: tally.unrecoverable })}</span>
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {review.map((item) => (
          <li key={item.questionId} className="card flex flex-col gap-3 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-xs font-bold">
              {item.position !== null && (
                <span className="rounded-lg bg-[var(--surface-subtle)] px-2 py-0.5 tabular-nums">#{item.position}</span>
              )}
              <span className="font-mono text-[var(--text-muted)]">{item.questionId}</span>
              <span className="ms-auto inline-flex items-center gap-1">
                {item.outcome === "correct" ? (
                  <CheckCircle2 className="size-4 text-success-500" aria-label={t("tally.correct")} />
                ) : item.outcome === "wrong" ? (
                  <XCircle className="size-4 text-brand-500" aria-label={t("tally.wrong")} />
                ) : (
                  <CircleDashed className="size-4 text-[var(--text-muted)]" aria-label={t("tally.unanswered")} />
                )}
              </span>
            </div>
            {item.withheld && (
              <p className="flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                <EyeOff className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{t(`withheld.${item.withheld}`)}</span>
              </p>
            )}
            {item.currentVersion && <p className="text-xs font-semibold text-[var(--text-muted)]">{t("currentVersion")}</p>}
            {item.imageId && (
              <SceneImage
                key={item.questionId}
                imageId={item.imageId}
                questionId={item.questionId}
                scene={item.passage}
                lang={questionLanguage}
              />
            )}
            {item.passage && !item.imageId && (
              <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
                <summary className="cursor-pointer text-xs font-bold text-[var(--text-secondary)]">
                  {practiceT("passage")}
                </summary>
                <Markup text={item.passage} lang={questionLanguage} className="mt-2 block text-base leading-relaxed" />
              </details>
            )}
            {item.transcript && (
              <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
                <summary className="cursor-pointer text-xs font-bold text-[var(--text-secondary)]">
                  {practiceT("transcript")}
                </summary>
                <Markup
                  text={item.transcript}
                  lang={questionLanguage}
                  className={`mt-2 block whitespace-pre-line text-sm leading-relaxed ${questionLanguage === "ja" ? "font-jp" : ""}`}
                />
              </details>
            )}
            {item.stem && (
              <QuestionStem
                stem={item.stem}
                lang={questionLanguage}
                className="block text-lg leading-relaxed font-medium"
              />
            )}
            <div className="flex flex-wrap gap-3 text-xs font-bold">
              <span className={item.correct ? "text-success-600 dark:text-success-500" : "text-brand-500"}>
                {item.choice === null
                  ? t("unanswered")
                  : t("yourAnswer", { choice: choiceText(item, item.choice) })}
              </span>
              {!item.correct && item.answer !== null && (
                <span className="text-success-600 dark:text-success-500">
                  {t("correctAnswer", { answer: choiceText(item, item.answer) })}
                </span>
              )}
            </div>
            {item.explanation && (
              <p className="rounded-xl bg-[var(--surface-subtle)] p-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                {item.explanationLanguage !== locale && (
                  <span className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    {practiceT("explanationIn", { language: LANGUAGES[item.explanationLanguage].nativeName })}
                  </span>
                )}
                <Markup text={item.explanation} lang={item.explanationLanguage} />
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
