import { NextStepCard } from "@/components/exams/NextStepCard";
import { StudyGoalPanel } from "@/components/exams/StudyGoalPanel";
import { getSignedInUser } from "@/server/access";
import type { Metadata } from "next";
import Image from "next/image";
import { ChevronLeft, ChevronRight, FlaskConical, Sparkles, Timer } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { DailyCard } from "@/components/DailyCard";
import { EXAM_ICONS } from "@/components/exams/examIcons";
import { ExamWorkspaceBar } from "@/components/exams/ExamWorkspaceBar";
import { Faq } from "@/components/Faq";
import { SECTION_ICONS, SECTION_TINTS } from "@/components/SectionIcon";
import { EXAMS } from "@/domain/exams";
import { TOEIC_PART_NUMBERS, TOEIC_PARTS, toeicPartCount, toeicPartSlug, type ToeicPartNumber } from "@/domain/toeic";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { toeicOverviewFaq } from "@/seo/examScoringFaq";
import { PRIVATE_PAGE, pageMetadata } from "@/seo/metadata";
import { listMocks, type MockSummary } from "@/server/mockContent";
import { countQuestionTypes, countToeicTargets } from "@/server/practiceContent";

const TOEIC = EXAMS.toeic;

export async function generateMetadata({ params }: PageProps<"/[locale]/toeic">): Promise<Metadata> {
  if (TOEIC.status !== "live") return PRIVATE_PAGE;
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "seo.toeic" });
  return pageMetadata({ locale, path: "/toeic", title: t("title"), description: t("description") });
}

export default async function ToeicPage({ params }: PageProps<"/[locale]/toeic">) {
  const locale = await resolveLocale(params);
  const [t, levelT, homeT, counts, mocks, goalT, user, targetCounts, faq, faqItems] = await Promise.all([
    getTranslations({ locale, namespace: "toeic" }),
    getTranslations({ locale, namespace: "level" }),
    getTranslations({ locale, namespace: "home" }),
    countQuestionTypes(TOEIC.id, "all"),
    listMocks({ exam: "toeic", level: "all" }),
    getTranslations({ locale, namespace: "studyGoal" }),
    getSignedInUser(),
    countToeicTargets(),
    getTranslations({ locale, namespace: "faq" }),
    toeicOverviewFaq(locale),
  ]);
  const groups = (["LIS", "REA"] as const).map((section) => ({
    section,
    title: section === "LIS" ? t("listeningTitle") : t("readingTitle"),
    parts: TOEIC_PART_NUMBERS.filter((part) => TOEIC_PARTS[part].section === section),
  }));

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-center gap-4">
        <Link
          href="/#exams"
          aria-label={homeT("switchExam")}
          title={homeT("switchExam")}
          className="pressable grid size-10 shrink-0 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <Image src={EXAM_ICONS.toeic} alt="" aria-hidden unoptimized className="size-14 shrink-0 rounded-2xl border-2 border-[var(--border-strong)] sm:size-16" />
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t("title")}</h1>
      </header>

      <p className="-mt-4 text-[var(--text-secondary)]">{t("intro")}</p>

      {TOEIC.status !== "live" ? (
        <p className="inline-flex items-start gap-2 rounded-2xl border-2 border-[var(--border-strong)] bg-[var(--highlight-bg)] px-4 py-3 text-sm font-semibold text-[var(--highlight-text)]">
          <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("preview")}
        </p>
      ) : (
        TOEIC.pricing === "free" && (
          <p className="inline-flex items-start gap-2 rounded-2xl border-2 border-[var(--border-strong)] bg-[var(--highlight-bg)] px-4 py-3 text-sm font-semibold text-[var(--highlight-text)]">
            <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t("freeLaunch")}
          </p>
        )
      )}

      {TOEIC.status === "live" && <NextStepCard exam="toeic" counts={targetCounts} userId={user?.id ?? null} />}
      {TOEIC.status === "live" && <StudyGoalPanel exam="toeic" userId={user?.id ?? null} />}
      <nav aria-label={goalT("choosePart")} className="flex flex-wrap gap-2">
        {groups.map(group => (
          <a key={group.section} href={`#toeic-${group.section}`} className="pressable card inline-flex min-h-12 grow items-center justify-between gap-2 px-4 text-sm font-bold">
            {group.title}<ChevronRight className="size-4 rotate-90" aria-hidden />
          </a>
        ))}
        {mocks.length > 0 && <a href="#toeic-mocks" className="pressable card inline-flex min-h-12 grow items-center justify-between gap-2 px-4 text-sm font-bold">{levelT("mocksTitle")}<ChevronRight className="size-4 rotate-90" aria-hidden /></a>}
      </nav>
      <p className="text-sm text-[var(--text-secondary)]">{t("format")}</p>
      {groups.map((group) => {
        const Icon = SECTION_ICONS[group.section];
        return (
          <section key={group.section} aria-labelledby={`toeic-${group.section}`} className="flex flex-col gap-4">
            <h2 id={`toeic-${group.section}`} className="scroll-mt-20 flex items-center gap-2 text-lg font-bold tracking-tight">
              <span className={`grid size-8 place-items-center rounded-xl ${SECTION_TINTS[group.section]}`}>
                <Icon className="size-4" aria-hidden />
              </span>
              {group.title}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {group.parts.map((part) => (
                <PartCard key={part} part={part} count={toeicPartCount(counts, part)} t={t} />
              ))}
            </ul>
          </section>
        );
      })}

      <ExamWorkspaceBar exam="toeic" locale={locale} />
      <DailyCard exam="toeic" />

      {mocks.length > 0 && <MockList mocks={mocks} t={levelT} />}

      <Faq title={faq("title")} items={faqItems} />

      <p className="text-xs text-[var(--text-muted)]">{t("trademark")}</p>
    </div>
  );
}

type ToeicTranslator = Awaited<ReturnType<typeof getTranslations<"toeic">>>;

function PartCard({ part, count, t }: { part: ToeicPartNumber; count: number; t: ToeicTranslator }) {
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{t(`parts.${part}.name`)}</span>
        <span className="block text-xs text-[var(--text-muted)]">{t(`parts.${part}.description`)}</span>
        <span className="mt-1 block text-xs font-semibold text-[var(--text-secondary)]">
          {t("officialCount", { count: TOEIC_PARTS[part].officialCount })}
        </span>
      </span>
      <span
        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${
          count > 0 ? "bg-brand-500/15 text-brand-500" : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
        }`}
      >
        {count > 0 ? t("practiceCount", { count }) : t("noQuestions")}
      </span>
    </>
  );
  if (count === 0) {
    return <li className="card flex min-h-20 items-center gap-4 p-4 opacity-70">{content}</li>;
  }
  return (
    <li>
      <Link
        href={`/toeic/practice/${toeicPartSlug(part)}`}
        className="card pressable group flex min-h-20 items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
      >
        {content}
        <ChevronRight className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
    </li>
  );
}

type LevelTranslator = Awaited<ReturnType<typeof getTranslations<"level">>>;

function MockList({ mocks, t }: { mocks: MockSummary[]; t: LevelTranslator }) {
  return (
    <section aria-labelledby="toeic-mocks" className="flex flex-col gap-4">
      <h2 id="toeic-mocks" className="scroll-mt-20 text-lg font-bold tracking-tight">
        {t("mocksTitle")}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {mocks.map((mock) => (
          <li key={mock.mockId}>
            <Link
              href={`/toeic/mock/${mock.mockId}`}
              className="card pressable group flex min-h-20 items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
                <Timer className="size-6" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t("mockTitle", { id: mock.mockId.toUpperCase() })}</span>
                <span className="text-xs text-[var(--text-muted)]">
                  {t("questionCount", { count: mock.questionCount })} · {t("minutes", { minutes: mock.totalMinutes })}
                </span>
              </span>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  mock.isFree ? "bg-success-500/15 text-success-600 dark:text-success-500" : "bg-brand-500/15 text-brand-500"
                }`}
              >
                {mock.isFree ? t("mockFree") : t("mockMember")}
              </span>
              <ChevronRight className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
