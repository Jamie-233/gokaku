"use client";

import { BarChart3, BookOpenCheck, CheckCircle2, FileCheck2, Target } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatJstDate } from "@/billing/plans";
import { LEVELS } from "@/domain/jlpt";
import { Link } from "@/i18n/navigation";
import { useProgress } from "@/practice/useLearner";
import type { PersonalLearningStats } from "@/server/studyContent";
import { useLocalStudyProgress } from "@/study/useStudyProgress";

export function PersonalStatsCard({ cloudStats }: { cloudStats: PersonalLearningStats | null }) {
  const t = useTranslations("stats");
  const locale = useLocale();
  const [learner] = useProgress();
  const localVocab = useLocalStudyProgress("vocab");
  const localGrammar = useLocalStudyProgress("grammar");

  if (!cloudStats) {
    const answered = Object.values(learner.days).reduce((sum, count) => sum + count, 0);
    const vocabMastered = Object.values(localVocab).filter((status) => status === "mastered").length;
    const grammarMastered = Object.values(localGrammar).filter((status) => status === "mastered").length;
    const hasLocal = answered > 0 || vocabMastered > 0 || grammarMastered > 0;

    return (
      <section className="card flex flex-col gap-4 p-5">
        <div className="flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
            <BarChart3 className="size-4" aria-hidden />
          </span>
          <div>
            <h2 className="text-base font-extrabold">{t("title")}</h2>
            <p className="text-xs text-[var(--text-muted)]">{t("localHint")}</p>
          </div>
        </div>
        {hasLocal ? (
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
              <p className="text-xl font-extrabold tabular-nums">{answered}</p>
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">{t("totalAttempts")}</p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
              <p className="text-xl font-extrabold tabular-nums">{vocabMastered}</p>
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">{t("vocabMastered")}</p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
              <p className="text-xl font-extrabold tabular-nums">{grammarMastered}</p>
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">{t("grammarMastered")}</p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[var(--text-secondary)]">{t("empty")}</p>
        )}
      </section>
    );
  }

  const hasActivity =
    cloudStats.totalAttempts > 0 ||
    cloudStats.vocabMastered > 0 ||
    cloudStats.grammarMastered > 0 ||
    cloudStats.recentMocks.length > 0;

  return (
    <section className="card flex flex-col gap-5 p-5">
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
          <BarChart3 className="size-4" aria-hidden />
        </span>
        <div>
          <h2 className="text-base font-extrabold">{t("title")}</h2>
          <p className="text-xs text-[var(--text-muted)]">{t("subtitle")}</p>
        </div>
      </div>

      {!hasActivity ? (
        <p className="text-sm text-[var(--text-secondary)]">{t("empty")}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                <Target className="size-3.5 text-brand-500" aria-hidden />
                {t("totalAttempts")}
              </div>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">{cloudStats.totalAttempts}</p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                <CheckCircle2 className="size-3.5 text-success-500" aria-hidden />
                {t("accuracy")}
              </div>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">{cloudStats.accuracyPercent}%</p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                <BookOpenCheck className="size-3.5 text-brand-500" aria-hidden />
                {t("vocabMastered")}
              </div>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">{cloudStats.vocabMastered}</p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                <FileCheck2 className="size-3.5 text-success-500" aria-hidden />
                {t("grammarMastered")}
              </div>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">{cloudStats.grammarMastered}</p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">{t("byLevelTitle")}</h3>
            <ul className="grid gap-1.5 text-xs">
              {LEVELS.map((level) => {
                const row = cloudStats.byLevel[level];
                if (row.attempts === 0 && row.vocabMastered === 0 && row.grammarMastered === 0) return null;
                return (
                  <li
                    key={level}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2"
                  >
                    <span className="font-extrabold">{level.toUpperCase()}</span>
                    <span className="flex items-center gap-3 tabular-nums text-[var(--text-secondary)]">
                      <span>{t("questionsDone", { count: row.attempts })}</span>
                      <span>{t("wordsDone", { count: row.vocabMastered })}</span>
                      <span>{t("grammarDone", { count: row.grammarMastered })}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {cloudStats.recentMocks.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">
                {t("recentMocksTitle")}
              </h3>
              <ul className="flex flex-col gap-2 text-xs">
                {cloudStats.recentMocks.map((mock) => (
                  <li
                    key={mock.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5"
                  >
                    <div>
                      <p className="font-extrabold">{mock.mockId.toUpperCase()}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {formatJstDate(mock.submittedAt, locale)} JST
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold tabular-nums">
                        {mock.totalScore}/{mock.totalMax}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          mock.passed
                            ? "bg-success-500/15 text-success-600 dark:text-success-500"
                            : "bg-brand-500/15 text-brand-500"
                        }`}
                      >
                        {mock.passed ? t("mockPass") : t("mockFail")}
                      </span>
                      <Link
                        href={`/jlpt/${mock.level}/mock/${mock.mockId}/result/${mock.id}`}
                        className="font-bold text-brand-500 underline-offset-2 hover:underline"
                      >
                        {t("viewResult")}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
