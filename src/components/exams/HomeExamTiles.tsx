"use client";

import { ArrowRight, BookOpenCheck, ChevronDown, CirclePlay, Languages, Pencil, Sparkles, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { track } from "@/analytics/client";
import { WasureAction } from "@/components/wasure/WasureAction";
import { LEVELS, parseLevel, SECTIONS } from "@/domain/jlpt";
import { SECTION_ICONS, SECTION_TINTS } from "@/components/SectionIcon";
import type { ExamId } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { clearActiveExam, saveActiveExam } from "@/practice/examContext";
import { readPracticeResume } from "@/practice/resume";
import { goalDestination, goalMatchesResume, supportsGoal, type LevelTotals } from "@/practice/studyGoal";
import { useActiveExam } from "@/practice/useActiveExam";
import { EXAM_ICONS } from "./examIcons";
import { GoalSummary, useStudyGoal } from "./StudyGoalPanel";

export type HomeExamTile = { exam: ExamId; href: string; questionCount: number | null };

type Learner = { userId: string | null };

function subscribeResume(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("pageshow", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("pageshow", notify);
  };
}

function QuickLinks({ exam, level }: { exam: ExamId; level: string | null }) {
  const t = useTranslations("studyGoal");
  const toeic = useTranslations("toeic");
  if (exam === "jlpt" && !level) {
    return (
      <div className="grid grid-cols-5 gap-2">
        {LEVELS.map(item => (
          <Link key={item} href={`/jlpt/${item}`} className="card pressable grid min-h-12 place-items-center text-base font-bold">
            {item.toUpperCase()}
          </Link>
        ))}
      </div>
    );
  }
  if (exam !== "toeic" && exam !== "jlpt") return null;
  const sections = exam === "toeic" ? (["LIS", "REA"] as const) : SECTIONS;
  return (
    <div className={`grid gap-3 ${exam === "toeic" ? "sm:grid-cols-2" : "grid-cols-2 md:grid-cols-4"}`}>
      {sections.map(section => {
        const Icon = SECTION_ICONS[section];
        const href = exam === "toeic" ? `/toeic#toeic-${section}` : `/jlpt/${level}/practice/${section.toLowerCase()}`;
        const label = exam === "toeic" ? toeic(section === "LIS" ? "listeningTitle" : "readingTitle") : t(FOCUS[section]);
        return (
          <Link key={section} href={href} className="pressable card flex items-center gap-2 p-3 text-sm font-bold hover:bg-[var(--surface-subtle)]">
            <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${SECTION_TINTS[section]}`}><Icon className="size-5" aria-hidden /></span>
            <span className="min-w-0 flex-1">{label}</span>
            <ChevronRight className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
          </Link>
        );
      })}
    </div>
  );
}

const FOCUS = { VOC: "voc", GRA: "gra", REA: "rea", LIS: "lis" } as const;

function CurrentStudy({ exam, userId, totals }: Learner & { exam: ExamId; totals: LevelTotals }) {
  const t = useTranslations("studyGoal");
  const name = useTranslations("play.exams");
  const plan = useTranslations("studyLoop");
  const goal = useStudyGoal(exam, userId);
  const raw = useSyncExternalStore(subscribeResume, () => JSON.stringify(readPracticeResume(exam, userId)), () => "null");
  const resume: ReturnType<typeof readPracticeResume> = JSON.parse(raw);
  const destination = goalDestination(exam, goal, totals);
  const prioritizeResume = resume && goalMatchesResume(exam, goal, resume.href);
  const detail = resume?.href.split("?")[0].split("/");
  const section = detail?.at(-1);
  const subject = section === "voc" || section === "gra" || section === "rea" || section === "lis"
    ? `${detail?.[2].toUpperCase()} · ${t(section)}`
    : section && t("part", { n: section.slice(5) });
  const topic = resume?.href.includes("?daily=") ? `${plan("planShortcut")} · ${subject}` : subject;
  const level = goal && goal !== "skip" ? parseLevel(goal.target ?? "") : null;
  const resumeLabel = resume && t("resume", { position: resume.index + 1, total: resume.total });
  return (
    <section className="flex flex-col gap-3">
      <div className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:gap-8 sm:p-8">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <Image src={EXAM_ICONS[exam]} unoptimized alt="" className="size-16 shrink-0 rounded-2xl sm:size-20" />
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{name(exam)}</h1>
            <div className="mt-1 text-sm text-[var(--text-secondary)]">
              {goal && goal !== "skip" ? <GoalSummary exam={exam} goal={goal} /> : name(`${exam}Sub`)}
            </div>
            {supportsGoal(exam) && (
              <Link href={`/${exam}#goal`} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-bold underline-offset-4 hover:underline">
                <Pencil className="size-3.5" aria-hidden />{t("title")}
              </Link>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Link href={prioritizeResume ? resume.href : destination} className="pressable pop flex min-h-14 items-center justify-between gap-4 rounded-2xl bg-brand-600 px-5 py-3 font-bold text-white">
            <span>
              {prioritizeResume && <span className="block text-sm">{topic}</span>}
              {prioritizeResume ? resumeLabel : t("practice")}
            </span>
            <ArrowRight className="size-5 shrink-0" aria-hidden />
          </Link>
          {resume && !prioritizeResume ? (
            <Link href={resume.href} className="inline-flex min-h-11 items-center justify-center gap-2 text-sm font-semibold">
              {topic} · {resumeLabel}
            </Link>
          ) : resume && destination !== resume.href && destination !== `/${exam}` && (
            <Link href={destination} className="inline-flex min-h-10 items-center justify-center gap-2 text-sm font-bold">
              <CirclePlay className="size-4" aria-hidden />{t("practice")}
            </Link>
          )}
        </div>
      </div>
      <QuickLinks exam={exam} level={level && totals[level] !== 0 ? level : null} />
    </section>
  );
}

function ExamTile({ tile, userId, compact }: Learner & { tile: HomeExamTile; compact: boolean }) {
  const examsT = useTranslations("play.exams");
  const pickerT = useTranslations("examPicker");
  const goal = useStudyGoal(tile.exam, userId);
  return (
    <li>
      <Link
        href={tile.href}
        onClick={() => {
          saveActiveExam(tile.exam);
          track("exam_selected", { exam: tile.exam, kind: "live", source: "home_hero" });
        }}
        className={`card pressable group flex h-full items-center gap-4 transition hover:-translate-y-0.5 hover:ring-2 hover:ring-brand-400 ${compact ? "p-3" : "p-4 sm:gap-5 sm:p-6"}`}
      >
        <Image src={EXAM_ICONS[tile.exam]} alt="" unoptimized loading="eager" className={`shrink-0 rounded-2xl border border-[var(--border-subtle)] ${compact ? "size-10" : "size-16 sm:size-20"}`} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className={`font-extrabold tracking-tight ${compact ? "text-base" : "text-2xl"}`}>{examsT(tile.exam)}</span>
          {!compact && <span className="text-sm text-[var(--text-secondary)]">{examsT(`${tile.exam}Sub`)}</span>}
          {goal && goal !== "skip" ? (
            <span className="text-xs font-bold text-[var(--text-secondary)]"><GoalSummary exam={tile.exam} goal={goal} /></span>
          ) : !compact && tile.questionCount !== null && (
            <span className="text-xs font-bold text-[var(--text-muted)]">{pickerT("questionCount", { count: tile.questionCount })}</span>
          )}
        </span>
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--highlight-bg)] text-[var(--highlight-text)] group-hover:bg-brand-600 group-hover:text-white">
          <ArrowRight className="size-5" aria-hidden />
        </span>
      </Link>
    </li>
  );
}

export function HomeExamTiles({ tiles, userId, totals }: Learner & { tiles: HomeExamTile[]; totals: LevelTotals }) {
  const t = useTranslations("home");
  const goals = useTranslations("studyGoal");
  const names = useTranslations("play.exams");
  const exam = useActiveExam();
  const active = tiles.find(tile => tile.exam === exam);
  const choices = tiles.filter(tile => tile.exam !== active?.exam);
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 sm:gap-9 sm:py-6">
      {active ? (
        <CurrentStudy exam={active.exam} userId={userId} totals={totals} />
      ) : (
        <header className="flex items-center gap-3 pt-2 sm:gap-8 sm:py-4">
          <div className="flex-1">
            <h1 className="text-balance text-[1.65rem] leading-tight font-extrabold tracking-tight sm:text-5xl">{t("title")}</h1>
            <p className="mt-3 text-pretty leading-relaxed text-[var(--text-secondary)] sm:text-lg">{t("description")}</p>
          </div>
          <WasureAction pose="juggle" className="h-28 w-20 shrink-0 sm:h-44 sm:w-36" />
        </header>
      )}
      <section id="exams" aria-labelledby="exam-heading" className="scroll-mt-24">
        <div className={active ? "mb-3 flex items-center justify-between gap-2" : "sr-only"}>
          <h2 id="exam-heading" className="text-lg font-extrabold">{active ? t("switchExam") : goals("pick")}</h2>
          {active && (
            <button className="min-h-11 text-sm text-[var(--text-secondary)] underline-offset-4 hover:underline" onClick={clearActiveExam}>
              {goals("reset")}
            </button>
          )}
        </div>
        <ul aria-label={t("examsLabel")} className={`grid gap-3 sm:gap-5 ${choices.length > 1 ? "sm:grid-cols-2" : ""}`}>
          {choices.map(tile => <ExamTile key={tile.exam} tile={tile} compact={Boolean(active)} userId={userId} />)}
        </ul>
      </section>
      {!active && (
        <>
          <details className="group border-b border-[var(--border-subtle)] pb-3">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-bold">
              {goals("browse")}<ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
            </summary>
            <div className="grid gap-4 py-3 sm:grid-cols-2">
              {tiles.map(({ exam }) => (
                <p key={exam} className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  <strong className="mb-1 block text-[var(--text-primary)]">{names(exam)}</strong>
                  {supportsGoal(exam) ? goals(exam) : names(`${exam}Sub`)}
                </p>
              ))}
            </div>
          </details>
          <ul className="flex flex-wrap justify-center gap-x-5 gap-y-3 text-sm font-medium text-[var(--text-secondary)] sm:gap-x-12">
            {([["noAccount", Sparkles], ["feedback", BookOpenCheck], ["languages", Languages]] as const).map(([key, Icon]) => (
              <li key={key} className="inline-flex items-center gap-1.5"><Icon className="size-4 text-brand-500" aria-hidden />{goals(key)}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
