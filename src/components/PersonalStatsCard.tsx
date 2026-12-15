"use client";

import { BarChart3, CheckCircle2, CloudUpload, Target } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { formatJstDate } from "@/billing/plans";
import { parseContentId, type ExamId } from "@/domain/exams";
import { buildLocalExamStats, type ExamPersonalStats } from "@/domain/personalStats";
import { Link } from "@/i18n/navigation";
import { useProgress } from "@/practice/useLearner";
import { syncLocalStudyProgress } from "@/server/studyActions";
import { useLocalStudyProgress } from "@/study/useStudyProgress";

function DailyBars({ days, label }: { days: { day: string; count: number }[]; label: string }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">{label}</h3>
      <div className="grid grid-cols-7 items-end gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
        {days.map((item) => {
          const heightPct = item.count > 0 ? Math.max(14, Math.round((item.count / max) * 100)) : 6;
          return (
            <div key={item.day} className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-bold tabular-nums text-[var(--text-muted)]">
                {item.count > 0 ? item.count : ""}
              </span>
              <div className="flex h-14 w-full items-end justify-center">
                <div
                  className={`w-full max-w-6 rounded-t-md transition-all ${
                    item.count > 0 ? "bg-brand-500" : "bg-[var(--border-subtle)]"
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
              </div>
              <span className="text-[10px] font-semibold tabular-nums text-[var(--text-muted)]">
                {item.day.slice(5)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PersonalStatsCard({ exam, cloudStats }: { exam: ExamId; cloudStats: ExamPersonalStats | null }) {
  const t = useTranslations("stats");
  const toeicT = useTranslations("toeic");
  const locale = useLocale();
  const router = useRouter();
  const [learner] = useProgress();
  const localVocab = useLocalStudyProgress("vocab");
  const localGrammar = useLocalStudyProgress("grammar");
  const [syncing, startSync] = useTransition();
  const [synced, setSynced] = useState(false);

  const localPendingEntries = [
    ...Object.entries(localVocab)
      .filter(([itemId]) => parseContentId(itemId)?.exam === exam)
      .map(([itemId, status]) => ({ itemType: "vocab" as const, itemId, status })),
    ...Object.entries(localGrammar)
      .filter(([itemId]) => parseContentId(itemId)?.exam === exam)
      .map(([itemId, status]) => ({ itemType: "grammar" as const, itemId, status })),
  ];

  const handleSyncLocal = () => {
    startSync(async () => {
      const res = await syncLocalStudyProgress(localPendingEntries);
      if (res.ok) {
        try {
          window.localStorage.removeItem("gokaku:study:vocab");
          window.localStorage.removeItem("gokaku:study:grammar");
          window.dispatchEvent(new Event("gokaku:study-progress-change"));
        } catch {
          return;
        }
        setSynced(true);
        router.refresh();
      }
    });
  };

  const breakdownTitle = exam === "toeic" ? t("byPartTitle") : t("byLevelTitle");

  if (!cloudStats) {
    const local = buildLocalExamStats(exam, Object.keys(learner.solved), Object.values(learner.reviews), localVocab, localGrammar);
    const hasLocal = local.practiced > 0 || local.vocabMastered > 0 || local.grammarMastered > 0;

    return (
      <section className="card flex flex-col gap-4 p-5">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
            <BarChart3 className="size-4" aria-hidden />
          </span>
          <div>
            <h2 className="text-base font-extrabold">{t("title")}</h2>
            <p className="text-xs text-[var(--text-muted)]">{t("localHint")}</p>
          </div>
        </div>
        {hasLocal ? (
          <>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                <Target className="size-3.5 text-brand-500" aria-hidden />
                {t("totalAttempts")}
              </div>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">{local.practiced}</p>
            </div>
            {local.breakdown.length > 0 && (
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">{breakdownTitle}</h3>
                <ul className="grid gap-1.5 text-xs">
                  {local.breakdown.map((row) => (
                    <li
                      key={row.kind === "level" ? row.level : row.part}
                      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2"
                    >
                      <span className="font-extrabold">
                        {row.kind === "level" ? row.level.toUpperCase() : toeicT(`parts.${row.part}.name`)}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums text-[var(--text-secondary)]">
                        {row.practiced > 0 && <span>{t("questionsDone", { count: row.practiced })}</span>}
                        {row.kind === "level" && row.vocabMastered > 0 && <span>{t("wordsDone", { count: row.vocabMastered })}</span>}
                        {row.kind === "level" && row.grammarMastered > 0 && <span>{t("grammarDone", { count: row.grammarMastered })}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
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

      {localPendingEntries.length > 0 && !synced && (
        <button
          type="button"
          disabled={syncing}
          onClick={handleSyncLocal}
          className="pressable inline-flex items-center justify-center gap-2 rounded-xl border border-brand-500/40 bg-brand-500/10 px-4 py-2.5 text-xs font-bold text-brand-500 disabled:opacity-50"
        >
          <CloudUpload className="size-4" aria-hidden />
          {t("syncLocal", { count: localPendingEntries.length })}
        </button>
      )}
      {synced && (
        <p role="status" className="rounded-xl bg-success-500/15 px-3 py-2 text-center text-xs font-bold text-success-600 dark:text-success-500">
          {t("synced")}
        </p>
      )}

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
          </div>

          {cloudStats.totalAttempts > 0 && (
            <DailyBars days={cloudStats.dailyActivity} label={t("last7Days")} />
          )}

          {cloudStats.breakdown.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">{breakdownTitle}</h3>
              <ul className="grid gap-1.5 text-xs">
                {cloudStats.breakdown.map((row) => (
                  <li
                    key={row.kind === "level" ? row.level : row.part}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2"
                  >
                    <span className="font-extrabold">
                      {row.kind === "level" ? row.level.toUpperCase() : toeicT(`parts.${row.part}.name`)}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums text-[var(--text-secondary)]">
                      {row.attempts > 0 && <span>{t("questionsDone", { count: row.attempts })}</span>}
                      {row.attempts > 0 && <span>{t("accuracyShort", { percent: Math.round((row.correct / row.attempts) * 100) })}</span>}
                      {row.kind === "level" && row.vocabMastered > 0 && <span>{t("wordsDone", { count: row.vocabMastered })}</span>}
                      {row.kind === "level" && row.grammarMastered > 0 && <span>{t("grammarDone", { count: row.grammarMastered })}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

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
                      {mock.exam === "jlpt" ? (
                        <>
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
                        </>
                      ) : (
                        <span className="font-extrabold tabular-nums">
                          {t("mockCorrect", { correct: mock.correct, total: mock.total })}
                        </span>
                      )}
                      <Link href={mock.href} className="font-bold text-brand-500 underline-offset-2 hover:underline">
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
