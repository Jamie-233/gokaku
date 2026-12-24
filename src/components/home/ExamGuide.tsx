"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { track } from "@/analytics/client";
import { EXAM_ICONS } from "@/components/exams/examIcons";
import { GoalSummary, readGoal, storeGoal, useStudyGoal } from "@/components/exams/StudyGoalPanel";
import { isFreeExam, type ExamId } from "@/domain/exams";
import { Link, useRouter } from "@/i18n/navigation";
import { clearActiveExam, saveActiveExam } from "@/practice/examContext";
import { readPracticeResume } from "@/practice/resume";
import { GOAL_OPTIONS, goalDestination, goalMatchesResume, supportsGoal, type GoalExam, type LevelTotals } from "@/practice/studyGoal";
import { useActiveExam } from "@/practice/useActiveExam";


type ExamGuideProps = { choices: ExamId[]; aside: ExamId | null; userId: string | null; totals: LevelTotals };

const TOEIC_TARGETS = ["500", "600", "700", "800", "900"] as const;

function subscribeResume(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("pageshow", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("pageshow", notify);
  };
}

function Question({ text }: { text: string }) {
  return <h2 id="exam-heading" tabIndex={-1} className="text-xl leading-snug font-extrabold outline-none sm:text-2xl">{text}</h2>;
}

function PickExam({ choices, aside, onPick }: Pick<ExamGuideProps, "choices" | "aside"> & { onPick: (exam: ExamId) => void }) {
  const locale = useLocale();
  const t = useTranslations("home");
  const names = useTranslations("play.exams");
  const studyLoop = useTranslations("studyLoop");
  return (
    <>
      <Question text={t("askExam")} />
      <ul className="mt-4 flex flex-col gap-2.5 sm:mt-5 sm:gap-3">
        {choices.map((exam) => (
          <li key={exam}>
            <button
              type="button"
              onClick={() => onPick(exam)}
              className="group flex w-full cursor-pointer items-center gap-4 rounded-2xl border-2 border-[var(--guide-line)] px-4 py-3.5 text-start transition-colors hover:bg-[var(--highlight-bg)]"
            >
              <Image src={EXAM_ICONS[exam]} alt="" unoptimized loading="eager" className="size-12 shrink-0 rounded-xl" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-xl leading-tight font-extrabold">{names(exam)}</span>
                  {isFreeExam(exam) && <span className="rounded-full bg-[var(--field)] px-2 py-0.5 text-xs font-extrabold text-[var(--field-text)]">{t("freeBadge")}</span>}
                </span>
                <span className="block text-sm text-[var(--text-secondary)]">{names(`${exam}Sub`)}</span>
                {(exam === "jlpt" || exam === "toeic") && <span className="mt-0.5 block text-sm font-semibold">{t(`examInfo.${exam}`)}</span>}
              </span>
              <ArrowRight className="size-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {(locale === "zh" || locale === "vi") && (
        <p className="mt-3 text-sm font-semibold text-[var(--text-secondary)]">
          <Link href="/jlpt/n2/diagnostic" className="inline-flex min-h-11 items-center gap-1 text-brand-600 underline underline-offset-4 hover:text-brand-500 dark:text-brand-400">
            {studyLoop("diagN2HomeLink")}
            <ArrowRight className="size-4 shrink-0" aria-hidden />
          </Link>
        </p>
      )}
      {aside && (
        <p className="mt-4 text-sm text-[var(--text-secondary)]">
          <Link href={`/${aside}`} className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-[var(--text-primary)]">
            {t("asideJlpt")}
          </Link>
        </p>
      )}
    </>
  );
}

function PickTarget({ exam, onPick, onBack }: { exam: GoalExam; onPick: (target: string | null) => void; onBack: () => void }) {
  const t = useTranslations("home");
  const goal = useTranslations("studyGoal");
  const names = useTranslations("play.exams");
  const targets = exam === "jlpt" ? GOAL_OPTIONS.jlpt.targets : TOEIC_TARGETS;
  const option = "min-h-14 cursor-pointer rounded-2xl border-2 border-[var(--guide-line)] px-3 text-lg font-extrabold transition-colors hover:bg-[var(--highlight-bg)]";
  return (
    <>
      <button type="button" onClick={onBack} className="-ms-1 mb-1 inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-bold text-[var(--text-secondary)]">
        <ArrowLeft className="size-4" aria-hidden />
        {names(exam)}
      </button>
      <Question text={goal(exam === "jlpt" ? "level" : "score")} />
      <div className="mt-5 grid grid-cols-2 gap-3">
        {targets.map((target) => (
          <button key={target} type="button" onClick={() => onPick(target)} className={option}>
            {exam === "jlpt" ? target.toUpperCase() : goal("points", { n: target })}
          </button>
        ))}
        <button type="button" onClick={() => onPick(null)} className={`${option} text-base`}>
          {t("undecided")}
        </button>
      </div>
    </>
  );
}

function WelcomeBack({ exam, userId, totals }: { exam: ExamId } & Pick<ExamGuideProps, "userId" | "totals">) {
  const t = useTranslations("home");
  const goalText = useTranslations("studyGoal");
  const names = useTranslations("play.exams");
  const plan = useTranslations("studyLoop");
  const goal = useStudyGoal(exam, userId);
  const raw = useSyncExternalStore(subscribeResume, () => JSON.stringify(readPracticeResume(exam, userId)), () => "null");
  const resume: ReturnType<typeof readPracticeResume> = JSON.parse(raw);
  const destination = goalDestination(exam, goal, totals);
  const resumeFirst = resume !== null && goalMatchesResume(exam, goal, resume.href);
  const path = resume?.href.split("?")[0].split("/");
  const section = path?.at(-1);
  const subject =
    section === "voc" || section === "gra" || section === "rea" || section === "lis"
      ? `${path?.[2].toUpperCase()} · ${goalText(section)}`
      : section && goalText("part", { n: section.slice(5) });
  const topic = resume?.href.includes("?daily=") ? `${plan("planShortcut")} · ${subject}` : subject;
  const resumeLabel = resume && goalText("resume", { position: resume.index + 1, total: resume.total });
  return (
    <>
      <div className="flex items-center gap-4">
        <Image src={EXAM_ICONS[exam]} alt="" unoptimized className="size-14 shrink-0 rounded-xl" />
        <div className="min-w-0">
          <Question text={names(exam)} />
          <p className="text-sm text-[var(--text-secondary)]">{goal && goal !== "skip" && (goal.target || goal.stage || goal.focus || goal.examDate) ? <GoalSummary exam={exam} goal={goal} /> : names(`${exam}Sub`)}</p>
        </div>
      </div>
      <Link
        href={resumeFirst ? resume.href : destination}
        className="pressable pop mt-5 flex min-h-16 items-center justify-between gap-4 rounded-2xl bg-brand-600 px-5 py-3 text-lg font-bold text-white"
      >
        <span>
          {resumeFirst && <span className="block">{topic}</span>}
          <span className={resumeFirst ? "block text-sm font-medium" : ""}>{resumeFirst ? resumeLabel : goalText("practice")}</span>
        </span>
        <ArrowRight className="size-5 shrink-0" aria-hidden />
      </Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-5 text-sm font-bold">
        {resume && !resumeFirst && (
          <Link href={resume.href} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{topic} · {resumeLabel}</Link>
        )}
        {supportsGoal(exam) && (
          <Link href={`/${exam}#goal`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{goalText("title")}</Link>
        )}
        <button type="button" onClick={clearActiveExam} className="min-h-11 cursor-pointer text-[var(--text-secondary)] underline-offset-4 hover:underline">{t("switchExam")}</button>
      </div>
    </>
  );
}

export function ExamGuide({ choices, aside, userId, totals }: ExamGuideProps) {
  const router = useRouter();
  const active = useActiveExam();
  const [picked, setPicked] = useState<GoalExam | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (moved.current) panel.current?.querySelector<HTMLElement>("#exam-heading")?.focus({ preventScroll: true });
  }, [picked]);

  const choose = (exam: ExamId) => {
    track("exam_selected", { exam, kind: "live", source: "home_guide" });
    if (supportsGoal(exam)) {
      moved.current = true;
      setPicked(exam);
      return;
    }
    saveActiveExam(exam);
    router.push(`/${exam}`);
  };

  const finish = (exam: GoalExam, target: string | null) => {
    const known = readGoal(exam, userId);
    if (target) storeGoal(exam, userId, JSON.stringify({ ...(known !== "skip" && known), target }));
    saveActiveExam(exam);
    router.push(exam === "jlpt" && target ? `/jlpt/${target}` : `/${exam}`);
  };

  return (
    <div ref={panel} id="exams" role="region" aria-labelledby="exam-heading" className="guide-panel relative scroll-mt-24 rounded-3xl p-5 sm:p-7">
      {picked ? (
        <PickTarget
          exam={picked}
          onPick={(target) => finish(picked, target)}
          onBack={() => setPicked(null)}
        />
      ) : active ? (
        <WelcomeBack exam={active} userId={userId} totals={totals} />
      ) : (
        <PickExam choices={choices} aside={aside} onPick={choose} />
      )}
    </div>
  );
}
