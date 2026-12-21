"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { storeGoal, useStudyGoal } from "@/components/exams/StudyGoalPanel";
import type { ExamId } from "@/domain/exams";
import { jstDateIso } from "@/domain/jlptSchedule";
import { parseLevel } from "@/domain/jlpt";
import { Link } from "@/i18n/navigation";
import { daysUntil, isValidPlanDate, latestPlanDate } from "@/practice/plan";
import { GOAL_OPTIONS, supportsGoal, type StudyGoal } from "@/practice/studyGoal";
import { useNow, useProgress } from "@/practice/useLearner";
import { savePlan } from "@/practice/usePlanSync";

const EMPTY: StudyGoal = { target: null, stage: null, focus: null };

export function GoalFollowup({ exam, level, userId }: { exam: ExamId; level: string; userId: string | null }) {
  const t = useTranslations("nextStep");
  const goalText = useTranslations("studyGoal");
  const sections = useTranslations("toeic.sections");
  const stored = useStudyGoal(exam, userId);
  const [progress] = useProgress();
  const now = useNow();
  const [unsaved, setUnsaved] = useState(false);
  const [focusSkipped, setFocusSkipped] = useState(false);
  const [answeredHere, setAnsweredHere] = useState(false);
  if (now === null || !supportsGoal(exam) || stored === "skip" || unsaved) return null;
  const goal = stored ?? EMPTY;
  if (goal.asked && !answeredHere) return null;

  const save = (change: Partial<StudyGoal>) => {
    setAnsweredHere(true);
    if (!storeGoal(exam, userId, JSON.stringify({ ...goal, ...change }))) setUnsaved(true);
  };
  const saveDate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const examDate = String(new FormData(event.currentTarget).get("examDate"));
    if (!isValidPlanDate(examDate, now)) return;
    save({ examDate, asked: true });
    const planLevel = exam === "jlpt" ? parseLevel(level) : null;
    if (planLevel && (!progress.plan || progress.plan.level === planLevel)) savePlan({ exam: "jlpt", level: planLevel, examDate, createdAt: now });
  };

  const box = "card flex w-full flex-col gap-3 p-5 text-start";
  const option = "min-h-11 cursor-pointer rounded-full border-2 border-[var(--guide-line)] px-4 text-sm font-bold hover:bg-[var(--highlight-bg)]";
  if (!goal.focus && !focusSkipped && !goal.asked) {
    return (
      <section className={box} aria-labelledby="followup-title">
        <h2 id="followup-title" className="text-lg font-extrabold">{goalText("focus")}</h2>
        <div className="flex flex-wrap gap-2">
          {GOAL_OPTIONS[exam].focus.map((focus) => (
            <button key={focus} type="button" className={option} onClick={() => save({ focus })}>
              {exam === "toeic" ? sections(focus === "lis" ? "LIS" : "REA") : goalText(focus)}
            </button>
          ))}
          <button type="button" className={option} onClick={() => setFocusSkipped(true)}>{goalText("unsure")}</button>
        </div>
      </section>
    );
  }
  if (!goal.examDate && !goal.asked) {
    return (
      <form className={box} aria-labelledby="followup-title" onSubmit={saveDate}>
        <h2 id="followup-title" className="text-lg font-extrabold">{t("askDate")}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            name="examDate"
            required
            aria-labelledby="followup-title"
            min={jstDateIso(now)}
            max={latestPlanDate(now)}
            className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-input)] px-3 text-base font-semibold"
          />
          <button type="submit" className="pressable pop h-11 rounded-xl bg-brand-600 px-5 font-bold text-white">{t("saveDate")}</button>
        </div>
        <button type="button" className="min-h-11 cursor-pointer self-start text-sm font-semibold text-[var(--text-secondary)] underline underline-offset-4" onClick={() => save({ asked: true })}>
          {t("dateUnsure")}
        </button>
      </form>
    );
  }
  if (!answeredHere) return null;
  const planHref = exam === "jlpt" && goal.examDate && parseLevel(level) ? `/jlpt/${level}/plan` : null;
  return (
    <section className={box} role="status">
      <p className="font-extrabold">{goal.examDate ? t("daysLeft", { count: daysUntil(goal.examDate, now) }) : t("saved")}</p>
      <Link href={planHref ?? `/${exam}`} className="inline-flex min-h-11 items-center gap-2 font-bold underline decoration-brand-500 decoration-2 underline-offset-4">
        {t(planHref ? "seePlan" : "seeNext")}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}
