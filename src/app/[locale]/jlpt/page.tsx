import { StudyGoalPanel } from "@/components/exams/StudyGoalPanel";
import { getSignedInUser } from "@/server/access";
import { BookMarked, CalendarDays, ChevronLeft, ChevronRight, Scale } from "lucide-react";
import { pageMetadata } from "@/seo/metadata";
import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { DailyCard } from "@/components/DailyCard";
import { EXAM_ICONS } from "@/components/exams/examIcons";
import { ExamWorkspaceBar } from "@/components/exams/ExamWorkspaceBar";
import { Faq } from "@/components/Faq";
import { LevelCard } from "@/components/LevelCard";
import { LEVELS } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { jlptOverviewFaq } from "@/seo/jlptFaq";
import { countAllQuestions } from "@/server/practiceContent";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/jlpt">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "seo.jlpt" });
  return pageMetadata({
    locale,
    path: "/jlpt",
    title: t("title"),
    description: t("description"),
  });
}

export default async function JlptPage({
  params,
}: PageProps<"/[locale]/jlpt">) {
  const locale = await resolveLocale(params);
  const [t, levelT, homeT, totals, goalT, user, faq, faqItems] = await Promise.all([
    getTranslations({ locale, namespace: "jlpt" }),
    getTranslations({ locale, namespace: "level" }),
    getTranslations({ locale, namespace: "home" }),
    countAllQuestions(),
    getTranslations({ locale, namespace: "studyGoal" }),
    getSignedInUser(),
    getTranslations({ locale, namespace: "faq" }),
    jlptOverviewFaq(locale),
  ]);

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <header className="flex items-center gap-4">
        <Link
          href="/#exams"
          aria-label={homeT("switchExam")}
          title={homeT("switchExam")}
          className="pressable grid size-10 shrink-0 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <Image
          src={EXAM_ICONS.jlpt}
          alt=""
          aria-hidden
          unoptimized
          className="size-14 shrink-0 rounded-2xl border-2 border-[var(--border-strong)] sm:size-16"
        />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {t("title")}
          </h1>
          <p className="mt-0.5 hidden min-[360px]:block text-sm text-[var(--text-secondary)]">
            {t("description")}
          </p>
        </div>
      </header>
      <StudyGoalPanel exam="jlpt" totals={totals} userId={user?.id ?? null} />
      <section aria-labelledby="levels-title">
        <h2 id="levels-title" className="mb-3 text-lg font-bold">{goalT("chooseLevel")}</h2>
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-5 sm:gap-3">
          {LEVELS.map((level, index) => (
            <LevelCard key={level} level={level} index={index} />
          ))}
        </div>
      </section>
      <ExamWorkspaceBar exam="jlpt" locale={locale} />
      <DailyCard exam="jlpt" totals={totals} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/jlpt/textbooks"
          className="card pressable group flex items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
            <BookMarked className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 font-semibold">{levelT("textbooksLink")}</span>
          <ChevronRight
            className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
        <Link
          href="/jlpt/schedule"
          className="card pressable group flex items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--surface-subtle)] text-brand-500">
            <CalendarDays className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 font-semibold">{levelT("scheduleLink")}</span>
          <ChevronRight
            className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
        <Link
          href="/jlpt/scoring"
          className="card pressable group flex items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--surface-subtle)] text-brand-500">
            <Scale className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 font-semibold">{levelT("scoringLink")}</span>
          <ChevronRight
            className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
      </div>
      <Faq title={faq("title")} items={faqItems} />
    </div>
  );
}
