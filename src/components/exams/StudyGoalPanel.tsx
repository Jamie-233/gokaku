"use client";

import { ArrowRight, Pencil, Target } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import type { ExamId } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { daysUntil } from "@/practice/plan";
import { useNow } from "@/practice/useLearner";
import { GOAL_OPTIONS, goalDestination, goalKey, parseGoal, type GoalExam, type LevelTotals, type StudyGoal } from "@/practice/studyGoal";

const EVENT = "gokaku:goal-change";

function subscribe(notify: () => void) {
  window.addEventListener(EVENT, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(EVENT, notify);
    window.removeEventListener("storage", notify);
  };
}

export function storeGoal(exam: ExamId, userId: string | null, value: string): boolean {
  try {
    localStorage.setItem(goalKey(exam, userId), value);
    window.dispatchEvent(new Event(EVENT));
    return true;
  } catch {
    return false;
  }
}

export function readGoal(exam: ExamId, userId: string | null) {
  try {
    return parseGoal(exam, localStorage.getItem(goalKey(exam, userId)));
  } catch {
    return null;
  }
}

export function useStudyGoal(exam: ExamId, userId: string | null) {
  const key = goalKey(exam, userId);
  const raw = useSyncExternalStore(subscribe, () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }, () => null);
  return parseGoal(exam, raw);
}

export function GoalSummary({ exam, goal }: { exam: ExamId; goal: StudyGoal }) {
  const t = useTranslations("studyGoal");
  const sections = useTranslations("toeic.sections");
  const now = useNow();
  const daysLeft = goal.examDate && now !== null ? daysUntil(goal.examDate, now) : null;
  return <span>{[
    goal.target && t("targetValue", { target: exam === "jlpt" ? goal.target.toUpperCase() : t("points", { n: goal.target }) }),
    goal.stage && t(goal.stage),
    daysLeft !== null && daysLeft >= 0 && t("daysLeft", { count: daysLeft }),
    goal.focus && (exam === "toeic" ? sections(goal.focus === "lis" ? "LIS" : "REA") : t(goal.focus)),
  ].filter(Boolean).join(" · ")}</span>;
}

export function StudyGoalPanel({ exam, userId, totals }: { exam: GoalExam; userId: string | null; totals?: LevelTotals }) {
  const t = useTranslations("studyGoal");
  const sections = useTranslations("toeic.sections");
  const [dismissed, setDismissed] = useState(false);
  const current = useStudyGoal(exam, userId) ?? (dismissed ? "skip" : null);
  const goal = current && current !== "skip" && (current.target || current.stage || current.focus || current.examDate) ? current : null;
  const options = GOAL_OPTIONS[exam];
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<"storageError" | "empty" | null>(null);
  const inputClass = "mt-1 block min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-2 text-base font-medium";
  function store(value: string) {
    const saved = storeGoal(exam, userId, value);
    const skipping = value === "skip" && !goal;
    if (!saved && !skipping) return setError("storageError");
    if (!saved) setDismissed(true);
    setError(null);
    setEditing(false);
  }
  const href = goalDestination(exam, goal, totals);
  return (
    <section id="goal" className="scroll-mt-20" aria-label={t("title")}>
      {!editing && current !== null ? (
        <div className={goal ? "card flex flex-wrap items-center gap-x-4 gap-y-1 p-4" : "flex"}>
          {goal && (
            <div className="flex min-w-0 flex-1 basis-48 items-center gap-3">
              <Target className="size-6 shrink-0 text-brand-500" aria-hidden />
              <div role="status">
                <h2 className="font-bold">{t("title")}</h2>
                <p className="text-sm text-[var(--text-secondary)]"><GoalSummary exam={exam} goal={goal} /></p>
              </div>
            </div>
          )}
          {goal && href !== `/${exam}` && (
            <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-[var(--highlight-text)]">
              {t("practice")}<ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
          <button type="button" onClick={() => setEditing(true)} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--text-secondary)]">
            <Pencil className="size-4" aria-hidden />{goal ? t("edit") : t("title")}
          </button>
        </div>
      ) : (
        <form className="card flex flex-col gap-3 p-4 sm:p-5" onSubmit={event => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const value = parseGoal(exam, JSON.stringify({ ...Object.fromEntries(form), ...(current !== "skip" && current?.asked && { asked: true }) }));
          if (!value) return setError("empty");
          store(JSON.stringify(value));
        }}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-extrabold"><Target className="size-5 shrink-0 text-brand-500" aria-hidden />{t("title")}</h2>
            <button type="button" className="min-h-11 px-2 text-sm font-semibold text-[var(--text-secondary)]" onClick={() => {
              if (!editing) return store("skip");
              setEditing(false);
              setError(null);
            }}>{editing ? t("cancel") : t("skip")}</button>
          </div>
          <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
            <label className="min-w-0 text-sm font-semibold">{t(exam === "jlpt" ? "level" : "score")}
              <select name="target" defaultValue={goal?.target ?? ""} className={inputClass}>
                <option value="">{t("unsure")}</option>
                {options.targets.map(value => <option key={value} value={value}>{exam === "jlpt" ? value.toUpperCase() : t("points", { n: value })}</option>)}
              </select>
            </label>
            <details className="group min-w-0" open={editing || undefined}>
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-[var(--text-secondary)] before:content-['+'] md:mt-6 group-open:before:content-['−']">{t("more")}</summary>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="min-w-0 text-sm font-semibold">{t(exam === "jlpt" ? "stage" : "lastScore")}
                  <select name="stage" defaultValue={goal?.stage ?? ""} className={inputClass}>
                    <option value="">{t("unsure")}</option>
                    {options.stages.map(value => <option key={value} value={value}>{t(value)}</option>)}
                  </select>
                </label>
                <label className="min-w-0 text-sm font-semibold">{t("focus")}
                  <select name="focus" defaultValue={goal?.focus ?? ""} className={inputClass}>
                    <option value="">{t("unsure")}</option>
                    {options.focus.map(value => <option key={value} value={value}>{exam === "toeic" ? sections(value === "lis" ? "LIS" : "REA") : t(value)}</option>)}
                  </select>
                </label>
                <label className="min-w-0 text-sm font-semibold">{t("examDate")}
                  <input type="date" name="examDate" defaultValue={goal?.examDate ?? ""} className={inputClass} />
                </label>
              </div>
            </details>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="grow basis-44 text-xs text-[var(--text-secondary)]">{t("local")}</p>
            {goal && <button type="button" className="min-h-11 px-2 text-sm text-[var(--text-danger)]" onClick={() => store("skip")}>{t("clear")}</button>}
            <button type="submit" className="pressable pop min-h-11 rounded-xl bg-brand-600 px-5 font-bold text-white">{t("save")}</button>
          </div>
          {error && <p role="alert" className="text-sm text-[var(--text-danger)]">{t(error)}</p>}
        </form>
      )}
    </section>
  );
}
