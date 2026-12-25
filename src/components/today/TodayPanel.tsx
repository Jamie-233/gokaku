"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore, useTransition, type MouseEvent } from "react";
import { track } from "@/analytics/client";
import { RetestMonster } from "@/components/home/monsters";
import { SnackTile } from "@/components/home/snacks";
import { EXAMS, type ExamId } from "@/domain/exams";
import { parseLevel, type Level } from "@/domain/jlpt";
import { Link, useRouter } from "@/i18n/navigation";
import { examHomeHref, saveActiveExam } from "@/practice/examContext";
import { DAILY_GOAL } from "@/practice/progress";
import { readPracticeResume } from "@/practice/resume";
import type { TargetCounts } from "@/practice/shortSet";
import { useActiveExam } from "@/practice/useActiveExam";
import { useNow, useProgress } from "@/practice/useLearner";
import { useStudyGoal } from "@/practice/useStudyGoal";
import { useDiagnosedSection, useHasStudyPlan } from "@/study/useStudySrs";
import { findFreshSet } from "./actions";
import type { CloudStudy } from "./cloudStudyModel";
import { monsterStep, studyTarget, todayView, type TodayView } from "./todayView";

type TodayPanelProps = { exams: ExamId[]; userId: string | null; cloud: CloudStudy | null; counts: TargetCounts };

function subscribeResume(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("pageshow", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("pageshow", notify);
  };
}

function jlptLevel(exam: ExamId | null, target: string | null): Level | null {
  return exam === "jlpt" && target ? parseLevel(target) : null;
}

function ExamChoices({ exams }: { exams: ExamId[] }) {
  const t = useTranslations("today");
  const names = useTranslations("play.exams");
  return (
    <>
      <h1 className="text-[2rem] leading-tight font-extrabold text-balance">{t("pickTitle")}</h1>
      <p className="mt-2 text-lg text-[var(--text-secondary)]">{t("pickBody")}</p>
      <ul className="mt-6 grid w-full gap-3 text-start">
        {exams.map((exam) => (
          <li key={exam}>
            <button
              type="button"
              onClick={() => {
                track("exam_selected", { exam, kind: "live", source: "today" });
                saveActiveExam(exam);
              }}
              className="card pressable flex min-h-18 w-full items-center gap-3 p-3 text-start hover:bg-[var(--surface-subtle)]"
            >
              <SnackTile exam={exam} className="size-14 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-extrabold">{names(exam)}</span>
                <span className="block text-sm text-[var(--text-secondary)]">{names(`${exam}Sub`)}</span>
              </span>
              <ArrowRight className="size-5 shrink-0 text-[var(--text-muted)]" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function StartLink({ href, answeredIds, label }: { href: string; answeredIds: string[] | null; label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const openFreshSet = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!answeredIds || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (pending) return;
    startTransition(async () => {
      const fresh = await findFreshSet(href, answeredIds).catch(() => null);
      router.push(fresh ?? href);
    });
  };
  return (
    <Link
      href={href}
      onClick={openFreshSet}
      aria-busy={pending || undefined}
      className="pressable mt-6 inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-full bg-[var(--field-button)] px-8 text-lg font-extrabold text-[var(--field-button-text)] aria-busy:opacity-70 sm:w-auto"
    >
      {label}
      <ArrowRight className="size-5 shrink-0" aria-hidden />
    </Link>
  );
}

function PlanLink({ level }: { level: Level }) {
  const t = useTranslations("today");
  const planned = useHasStudyPlan(level);
  if (!planned) return null;
  return <Link href={`/jlpt/${level}/plan`} className="inline-flex min-h-11 items-center underline underline-offset-4">{t("plan")}</Link>;
}

function Studying({ view, answeredIds }: { view: Exclude<TodayView, { kind: "pick" }>; answeredIds: string[] }) {
  const t = useTranslations("today");
  const names = useTranslations("play.exams");
  const { exam, target, today, href, kind } = view;
  const left = Math.max(DAILY_GOAL - today, 0);
  const level = jlptLevel(exam, target);
  const examName = target && EXAMS[exam].levels.includes(target) ? `${names(exam)} ${target.toUpperCase()}` : names(exam);
  const status = left === 0 ? t("done", { goal: DAILY_GOAL }) : today === 0 ? t("fresh", { goal: DAILY_GOAL }) : t("left", { left });
  const title = kind === "first" ? t("firstTitle", { goal: DAILY_GOAL }) : kind === "review" ? t("reviewTitle", { count: view.due }) : status;
  const body = kind === "first" ? t("firstBody") : kind === "review" ? t("reviewBody") : left === 0 ? t("doneBody") : t("leftBody");
  const label =
    kind === "first"
      ? t("firstCta", { goal: DAILY_GOAL })
      : kind === "review"
        ? t("reviewCta")
        : kind === "resume"
          ? t("continueCta")
          : left === 0
            ? t("moreCta", { goal: DAILY_GOAL })
            : today === 0
              ? t("startCta")
              : t("continueCta");
  return (
    <>
      <p className="font-bold text-[var(--text-secondary)]">{examName}</p>
      <RetestMonster step={monsterStep(today)} className="mx-auto mt-2 h-48 sm:h-56" />
      <p className="mt-3 text-lg font-bold tabular-nums">{t("progress", { done: Math.min(today, DAILY_GOAL), goal: DAILY_GOAL })}</p>
      <h1 className="mt-1 text-[2rem] leading-tight font-extrabold text-balance">{title}</h1>
      <p className="mt-2 text-lg text-pretty text-[var(--text-secondary)]">{body}</p>
      <StartLink href={href} answeredIds={kind === "set" ? answeredIds : null} label={label} />
      <div className="mt-3 flex flex-wrap justify-center gap-x-6 text-sm font-semibold text-[var(--text-secondary)]">
        {level && <PlanLink level={level} />}
        <Link href={examHomeHref(exam)} className="inline-flex min-h-11 items-center underline underline-offset-4">{t("examHome", { exam: names(exam) })}</Link>
      </div>
    </>
  );
}

function ActiveToday({ exam, userId, cloud, counts, now }: Omit<TodayPanelProps, "exams"> & { exam: ExamId; now: number }) {
  const [progress] = useProgress();
  const goal = useStudyGoal(exam, userId);
  const diagnosed = useDiagnosedSection(jlptLevel(exam, studyTarget(exam, progress, cloud, goal)));
  const resumeHref = useSyncExternalStore(subscribeResume, () => readPracticeResume(exam, userId)?.href ?? null, () => null);
  const view = todayView({ exam, now, progress, cloud, goal, resumeHref, diagnosed, counts });
  if (view.kind === "pick") return null;
  return <Studying view={view} answeredIds={[...Object.keys(progress.solved), ...Object.keys(progress.reviews)]} />;
}

export function TodayPanel({ exams, ...study }: TodayPanelProps) {
  const exam = useActiveExam();
  const now = useNow();
  return (
    <div className="home-type mx-auto flex min-h-[32rem] max-w-md flex-col items-center py-4 text-center sm:py-8">
      {now === null ? null : exam ? <ActiveToday key={exam} exam={exam} now={now} {...study} /> : <ExamChoices exams={exams} />}
    </div>
  );
}
