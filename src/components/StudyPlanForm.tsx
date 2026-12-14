"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { EXAMS, type ExamId } from "@/domain/exams";
import { jstDateIso } from "@/domain/jlptSchedule";
import { isValidPlanDate, latestPlanDate, type StudyPlan } from "@/practice/plan";
import { updateProgress } from "@/practice/useLearner";
import { pushPlan } from "@/practice/usePlanSync";

const PLAN_EXAM: ExamId = "jlpt";

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 text-sm font-semibold text-[var(--text-primary)]";

export function StudyPlanForm({
  plan,
  defaultLevel,
  defaultDate,
  now,
  onDone,
}: {
  plan: StudyPlan | null;
  defaultLevel: string | null;
  defaultDate: string | null;
  now: number;
  onDone: () => void;
}) {
  const t = useTranslations("plan");
  const levels = EXAMS[PLAN_EXAM].levels;
  const [level, setLevel] = useState(plan?.level ?? defaultLevel ?? levels[0]);
  const [examDate, setExamDate] = useState(plan?.examDate ?? defaultDate ?? "");
  const valid = isValidPlanDate(examDate, now);

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    const saved: StudyPlan = { exam: PLAN_EXAM, level, examDate, createdAt: Date.now() };
    updateProgress((current) => ({ ...current, plan: saved }));
    pushPlan(saved);
    onDone();
  };

  const remove = () => {
    updateProgress((current) => ({ ...current, plan: null }));
    pushPlan(null);
    onDone();
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-3 border-t border-[var(--border-nav)] pt-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs font-bold text-[var(--text-muted)]">
          {t("level")}
          <select value={level} onChange={(event) => setLevel(event.target.value)} className={`${fieldClass} uppercase`}>
            {levels.map((item) => (
              <option key={item} value={item}>
                {item.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-[var(--text-muted)]">
          {t("examDate")}
          <input
            type="date"
            required
            value={examDate}
            min={jstDateIso(now)}
            max={latestPlanDate(now)}
            onChange={(event) => setExamDate(event.target.value)}
            className={fieldClass}
          />
        </label>
      </div>
      <p className="text-xs text-[var(--text-muted)]">{t("hint")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={!valid}
          className="pressable pop h-10 rounded-xl bg-brand-500 px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t("save")}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="pressable pop h-10 rounded-xl bg-[var(--surface-card)] px-4 text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
        >
          {t("cancel")}
        </button>
        {plan && (
          <button type="button" onClick={remove} className="ms-auto h-10 px-2 text-sm font-semibold text-[var(--text-muted)] underline-offset-4 hover:underline">
            {t("remove")}
          </button>
        )}
      </div>
    </form>
  );
}
