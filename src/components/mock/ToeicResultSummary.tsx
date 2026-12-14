"use client";

import { ArrowRight, Lock, RotateCcw, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { track } from "@/analytics/client";
import { SECTION_ICONS } from "@/components/SectionIcon";
import { examHomePath, mockPath, type MockGrade, type MockTarget } from "@/domain/mockExam";
import type { MockMode } from "@/domain/mockMode";
import { toeicPartSlug } from "@/domain/toeic";
import { accuracyPercent, weakestToeicPart } from "@/domain/toeicScore";
import { Link } from "@/i18n/navigation";
import { useMockTitle } from "./useMockTitle";

type ToeicResultSummaryProps = {
  target: MockTarget;
  mode: MockMode | null;
  grade: Extract<MockGrade, { exam: "toeic" }>;
  onRetake?: () => void;
};

export function ToeicResultSummary({ target, mode, grade, onRetake }: ToeicResultSummaryProps) {
  const t = useTranslations("mock.result");
  const mockT = useTranslations("mock");
  const toeicT = useTranslations("toeic");
  const practiceT = useTranslations("practice");
  const title = useMockTitle(target);
  const { score, breakdown } = grade;
  const weakestPart = breakdown.kind === "full" ? weakestToeicPart(breakdown.rows) : null;

  useEffect(() => {
    track("mock_result_viewed", { exam: target.exam, mock: target.mockId, mode, level: target.level });
  }, [target.exam, target.mockId, target.level, mode]);

  const retakeClass = "pressable pop inline-flex h-12 w-full max-w-xs items-center justify-center gap-2 rounded-2xl bg-brand-500 px-5 font-bold text-white";

  return (
    <>
      <section className="card flex flex-col items-center gap-5 p-6 text-center sm:p-8">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="rounded-full border border-[var(--border-strong)] bg-[var(--highlight-bg)] px-3 py-1 text-xs font-extrabold text-[var(--highlight-text)]">
            {t("toeic.badge")}
          </span>
          {mode && (
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-extrabold text-[var(--text-secondary)]">
              {t("mode")}: {mockT(`modes.${mode}.name`)}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-extrabold sm:text-3xl">{t("toeic.heading")}</h1>
          <p className="text-sm font-semibold text-[var(--text-secondary)]">{title}</p>
        </div>

        <div className="grid w-full gap-3 sm:grid-cols-2">
          {score.sections.map((section) => {
            const Icon = SECTION_ICONS[section.section];
            const percent = accuracyPercent(section);
            return (
              <div
                key={section.section}
                className="flex flex-col gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-start"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]">
                  <Icon className="size-4 text-brand-500" aria-hidden />
                  {toeicT(`sections.${section.section}`)}
                </span>
                <p className="text-3xl font-extrabold tabular-nums">{t("toeic.percent", { percent })}</p>
                <div className="h-2.5 overflow-hidden rounded-full bg-[var(--surface-card)]">
                  <div className="h-full bg-brand-500" style={{ width: `${percent}%` }} />
                </div>
                <p className="text-xs tabular-nums text-[var(--text-muted)]">
                  {t("toeic.correctCount", { correct: section.correct, total: section.total })}
                </p>
              </div>
            );
          })}
        </div>

        <p className="max-w-xl text-xs leading-relaxed text-[var(--text-muted)]">{t("toeic.disclaimer")}</p>

        {onRetake ? (
          <button type="button" onClick={onRetake} className={retakeClass}>
            <RotateCcw className="size-4" aria-hidden />
            {t("retake")}
          </button>
        ) : (
          <Link href={mockPath(target)} className={retakeClass}>
            <RotateCcw className="size-4" aria-hidden />
            {t("retake")}
          </Link>
        )}
        <Link
          href={examHomePath(target)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <Undo2 className="size-4" aria-hidden />
          {t("toeic.backToHub")}
        </Link>
      </section>

      {breakdown.kind === "full" && breakdown.rows.length > 0 && (
        <section aria-labelledby="breakdown-title" className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="breakdown-title" className="text-xl font-extrabold">
              {t("toeic.partsTitle")}
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">{t("toeic.partsBody")}</p>
          </div>
          <ul className="card flex flex-col divide-y divide-[var(--border-subtle)] overflow-hidden p-0">
            {breakdown.rows.map((row) => {
              const percent = accuracyPercent(row);
              const isWeakest = row.part === weakestPart;
              return (
                <li key={row.part}>
                  <Link
                    href={`/toeic/practice/${toeicPartSlug(row.part)}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-[var(--surface-subtle)]"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-bold">{toeicT(`parts.${row.part}.name`)}</span>
                        <span className="shrink-0 text-sm font-extrabold tabular-nums text-brand-500">
                          {t("toeic.percent", { percent })}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <div className="h-full bg-brand-500" style={{ width: `${percent}%` }} />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                          {t("toeic.correctCount", { correct: row.correct, total: row.total })}
                        </span>
                        <span
                          className={
                            isWeakest
                              ? "inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-500 px-2.5 py-1 text-[11px] font-bold text-white"
                              : "inline-flex shrink-0 items-center gap-1 text-xs font-bold text-brand-500"
                          }
                        >
                          {t("toeic.practicePart")}
                          <ArrowRight className="size-3.5" aria-hidden />
                        </span>
                      </div>
                    </div>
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
              {t("toeic.partsTitle")}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {t("toeic.partsLockedBody", { count: breakdown.typeCount })}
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
