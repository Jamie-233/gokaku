"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  bulkUpdateQuestions,
  bulkUpdateStudy,
  type BulkActionResult,
  type BulkQuestionAction,
} from "@/admin/actions";

type BulkAccessBarProps =
  | {
      kind: "questions";
      exam: string;
      level: string | null;
      section: string | null;
      scopeLabel: string | null;
    }
  | {
      kind: "study";
      table: "vocab_entries" | "grammar_entries";
      level: string | null;
      scopeLabel: string | null;
    };

export function BulkAccessBar(props: BulkAccessBarProps) {
  const t = useTranslations("admin.bulk");
  const router = useRouter();
  const [freeCount, setFreeCount] = useState(5);
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const run = (executor: () => Promise<BulkActionResult>) => {
    setFeedback(null);
    startTransition(async () => {
      const result = await executor();
      if (result.ok) {
        setFeedback({ ok: true, text: t("done", { count: result.updated }) });
        router.refresh();
      } else {
        setFeedback({ ok: false, text: t("failed") });
      }
    });
  };

  const runQuestionAction = (action: BulkQuestionAction) => {
    if (props.kind !== "questions") return;
    run(() =>
      bulkUpdateQuestions({
        exam: props.exam,
        level: props.level,
        section: props.section,
        action,
        freeCount: action === "keepFirstFree" ? freeCount : undefined,
      }),
    );
  };

  const runStudyAction = (action: "setFree" | "setPaid" | "setActive" | "setInactive") => {
    if (props.kind !== "study") return;
    run(() => bulkUpdateStudy({ table: props.table, level: props.level, action }));
  };

  const btnBase =
    "pressable h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-50";

  return (
    <section className="card flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold">{t("title")}</h2>
        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-secondary)]">
          {props.scopeLabel ? t("scopeFiltered", { scope: props.scopeLabel }) : t("scopeAll")}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => (props.kind === "questions" ? runQuestionAction("setFree") : runStudyAction("setFree"))}
          className="pressable h-9 rounded-xl border border-success-500/40 bg-success-500/15 px-3 text-xs font-bold text-success-600 disabled:opacity-50 dark:text-success-500"
        >
          {t("setFree")}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => (props.kind === "questions" ? runQuestionAction("setPaid") : runStudyAction("setPaid"))}
          className={btnBase}
        >
          {t("setPaid")}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => (props.kind === "questions" ? runQuestionAction("setActive") : runStudyAction("setActive"))}
          className={btnBase}
        >
          {t("setActive")}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => (props.kind === "questions" ? runQuestionAction("setInactive") : runStudyAction("setInactive"))}
          className={btnBase}
        >
          {t("setInactive")}
        </button>

        {props.kind === "questions" && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">{t("keepFirstPrefix")}</span>
            <input
              type="number"
              min={0}
              max={200}
              value={freeCount}
              onChange={(event) => setFreeCount(Math.max(0, Math.min(200, Number(event.target.value) || 0)))}
              aria-label={t("keepFirstPrefix")}
              className="h-7 w-14 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-input)] px-2 text-center text-xs font-bold tabular-nums"
            />
            <span className="text-xs font-semibold text-[var(--text-secondary)]">{t("keepFirstSuffix")}</span>
            <button
              type="button"
              disabled={pending}
              onClick={() => runQuestionAction("keepFirstFree")}
              className="pressable h-7 rounded-lg bg-brand-500 px-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {t("keepFirstApply")}
            </button>
          </div>
        )}
      </div>

      {(pending || feedback) && (
        <p
          role="status"
          className={`text-xs font-bold ${
            pending
              ? "text-[var(--text-muted)]"
              : feedback?.ok
                ? "text-success-600 dark:text-success-500"
                : "text-danger-600"
          }`}
        >
          {pending ? t("working") : feedback?.text}
        </p>
      )}
    </section>
  );
}
