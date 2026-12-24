import { NextStepCard } from "@/components/exams/NextStepCard";
import { getSignedInUser } from "@/server/access";
import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { levelFaq } from "@/seo/jlptFaq";
import { SITE_NAME, SITE_URL, absoluteUrl } from "@/seo/site";
import type { Metadata } from "next";
import {
  ArrowRight,
  BookMarked,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  Compass,
  ListChecks,
  Timer,
} from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ExamCountdown } from "@/components/ExamCountdown";
import { Faq } from "@/components/Faq";
import { LevelAbout } from "@/components/LevelAbout";
import { SECTION_ICONS, SECTION_TINTS } from "@/components/SectionIcon";
import { LEVELS, SECTIONS, parseLevel, type Level } from "@/domain/jlpt";
import { EXAM_STRUCTURE, totalMinutes } from "@/domain/jlptExam";
import { checkerAnchor } from "@/domain/jlptPassCheck";
import { SCORING_RULES } from "@/domain/jlptScore";
import { LEVEL_COLORS, LEVEL_STAGE } from "@/domain/jlptStage";
import { LANGUAGES } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { listMocks } from "@/server/mockContent";
import { countQuestions } from "@/server/practiceContent";
import { countStudyItems } from "@/server/studyContent";

export function generateStaticParams() {
  return LEVELS.map((level) => ({ level }));
}

function levelSeoValues(level: Level) {
  return {
    level: level.toUpperCase(),
    mark: SCORING_RULES[level].totalPassMark,
    minutes: totalMinutes(level),
  };
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/jlpt/[level]">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const level = parseLevel((await params).level);
  if (!level) return {};
  const t = await getTranslations({ locale, namespace: "seo.level" });
  return pageMetadata({
    locale,
    path: `/jlpt/${level}`,
    title: t("title", { level: level.toUpperCase() }),
    description: t("description", levelSeoValues(level)),
  });
}

export default async function LevelPage({
  params,
}: PageProps<"/[locale]/jlpt/[level]">) {
  const locale = await resolveLocale(params);
  const level = parseLevel((await params).level);
  if (!level) notFound();
  const t = await getTranslations({ locale, namespace: "level" });
  const jlpt = await getTranslations({ locale, namespace: "jlpt" });
  const stages = await getTranslations({ locale, namespace: "stages" });
  const sections = await getTranslations({ locale, namespace: "sections" });
  const studyLoop = await getTranslations({ locale, namespace: "studyLoop" });

  const faq = await getTranslations({ locale, namespace: "faq" });

  const [counts, mocks, studyCounts, faqItems, user] = await Promise.all([
    countQuestions(level),
    listMocks({ exam: "jlpt", level }),
    countStudyItems(level),
    levelFaq(locale, level),
    getSignedInUser(),
  ]);
  const seo = await getTranslations({ locale, namespace: "seo.level" });
  const name = level.toUpperCase();

  return (
    <div className="flex flex-col gap-6">
      <JsonLd
        data={{
          "@type": "Course",
          name: seo("title", { level: name }),
          description: seo("description", levelSeoValues(level)),
          url: absoluteUrl(locale, `/jlpt/${level}`),
          inLanguage: LANGUAGES[locale].hreflang,
          provider: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
        }}
      />
      <header className="flex items-center gap-4">
        <Link
          href="/jlpt"
          aria-label={t("back")}
          title={t("back")}
          className="pressable grid size-10 shrink-0 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <span
          className={`grid size-16 shrink-0 place-items-center rounded-2xl border-[length:var(--pop-border-width)] border-[var(--pop-border-color)] font-[family-name:var(--font-heading)] text-2xl font-extrabold shadow-[var(--pop-shadow)] ${LEVEL_COLORS[level].tile}`}
        >
          {level.toUpperCase()}
        </span>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {jlpt("level", { level: level.toUpperCase() })}
          </h1>
          <p className="text-[var(--text-secondary)]">
            {stages(LEVEL_STAGE[level])}
          </p>
        </div>
      </header>

      <NextStepCard exam="jlpt" level={level} sections={SECTIONS.filter((section) => counts[section] > 0)} userId={user?.id ?? null} />

      {level === "n2" && (
        <Link
          href="/jlpt/n2/diagnostic"
          className="card pressable group flex items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-500/15 text-brand-500">
            <Compass className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-extrabold text-[var(--text-primary)]">{studyLoop("diagN2EntryTitle")}</span>
            <span className="block text-xs text-[var(--text-secondary)]">{studyLoop("diagN2EntryDesc")}</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      )}

      <section aria-labelledby="practice-title" className="flex flex-col gap-4">
        <h2 id="practice-title" className="text-lg font-bold tracking-tight">
          {t("practiceTitle")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {SECTIONS.map((section, index) => {
            const Icon = SECTION_ICONS[section];
            const count = counts[section];
            const body = (
              <>
                <span
                  className={`grid size-12 shrink-0 place-items-center rounded-2xl ${count > 0 ? SECTION_TINTS[section] : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"}`}
                >
                  <Icon className="size-6" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {sections(`${section}.name`)}
                  </span>
                  <span
                    lang="ja"
                    className="text-sm text-[var(--text-muted)]"
                  >
                    {sections(`${section}.official`)}
                  </span>
                </span>
                {count > 0 ? (
                  <>
                    <span className="shrink-0 rounded-full bg-brand-500/15 px-2.5 py-1 text-xs font-semibold tabular-nums text-brand-700 dark:text-brand-200">
                      {t("questionCount", { count })}
                    </span>
                    <ChevronRight
                      className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </>
                ) : (
                  <span className="shrink-0 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--text-muted)]">
                    {t("comingSoon")}
                  </span>
                )}
              </>
            );
            return (
              <li
                key={section}
                className="animate-rise"
                style={{ animationDelay: `${index * 50}ms` }}
              >
                {count > 0 ? (
                  <Link
                    href={`/jlpt/${level}/practice/${section.toLowerCase()}`}
                    className="card pressable group flex min-h-20 items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
                  >
                    {body}
                  </Link>
                ) : (
                  <div
                    aria-disabled="true"
                    className="card flex min-h-20 items-center gap-4 p-4 opacity-70 shadow-none"
                  >
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
        <div className="flex flex-col gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
          <span className="text-xs font-semibold text-[var(--text-muted)]">{t("passMarkLabel")}</span>
          <span className="text-lg font-extrabold tabular-nums">
            {SCORING_RULES[level].totalPassMark} / {SCORING_RULES[level].totalMax}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
          <span className="text-xs font-semibold text-[var(--text-muted)]">{t("sectionalMinLabel")}</span>
          <span className="text-sm font-extrabold tabular-nums">
            {SCORING_RULES[level].categories.map((cat) => `${cat.passMark}/${cat.maxScore}`).join(" · ")}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
          <span className="text-xs font-semibold text-[var(--text-muted)]">{t("durationLabel")}</span>
          <span className="text-sm font-extrabold tabular-nums">
            {EXAM_STRUCTURE[level].map((part) => t("minutes", { minutes: part.minutes })).join(" + ")}
          </span>
        </div>
        <Link
          href={`/jlpt/scoring#${checkerAnchor(level)}`}
          className="inline-flex min-h-11 items-center gap-1.5 justify-self-start text-sm font-semibold text-brand-500 underline-offset-4 hover:underline sm:col-span-3"
        >
          {t("checkScores", { level: name })}
          <ArrowRight className="size-4 shrink-0" aria-hidden />
        </Link>
      </section>

      <ExamCountdown />

      <section aria-labelledby="study-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="study-title" className="text-lg font-bold tracking-tight">
            {t("studyTitle")}
          </h2>
          <Link
            href="/jlpt/textbooks"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-500 underline-offset-4 hover:underline"
          >
            <BookMarked className="size-3.5" aria-hidden />
            {t("textbooksLink")}
          </Link>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2">
          <li>
            <Link
              href={`/jlpt/${level}/vocab`}
              className="card pressable group flex min-h-20 items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
                <BookOpenText className="size-6" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t("vocabTitle")}</span>
                <span className="text-xs text-[var(--text-muted)]">{t("vocabDesc")}</span>
              </span>
              {studyCounts.vocab > 0 && (
                <span className="shrink-0 rounded-full bg-brand-500/15 px-2.5 py-1 text-xs font-semibold tabular-nums text-brand-500">
                  {t("itemCount", { count: studyCounts.vocab })}
                </span>
              )}
              <ChevronRight
                className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </Link>
          </li>
          <li>
            <Link
              href={`/jlpt/${level}/grammar`}
              className="card pressable group flex min-h-20 items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-success-500/15 text-success-600 dark:text-success-500">
                <ListChecks className="size-6" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t("grammarTitle")}</span>
                <span className="text-xs text-[var(--text-muted)]">{t("grammarDesc")}</span>
              </span>
              {studyCounts.grammar > 0 && (
                <span className="shrink-0 rounded-full bg-success-500/15 px-2.5 py-1 text-xs font-semibold tabular-nums text-success-600 dark:text-success-500">
                  {t("itemCount", { count: studyCounts.grammar })}
                </span>
              )}
              <ChevronRight
                className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </Link>
          </li>
        </ul>
      </section>

      <section aria-labelledby="mocks-title" className="flex flex-col gap-4">
        <h2 id="mocks-title" className="text-lg font-bold tracking-tight">
          {t("mocksTitle")}
        </h2>
        {mocks.length > 0 ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {mocks.map((mock) => (
              <li key={mock.mockId}>
                <Link
                  href={`/jlpt/${level}/mock/${mock.mockId}`}
                  className="card pressable group flex min-h-20 items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
                >
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
                    <Timer className="size-6" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      {t("mockTitle", { id: mock.mockId.toUpperCase() })}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">
                      {t("questionCount", { count: mock.questionCount })} · {t("minutes", { minutes: mock.totalMinutes })}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                      mock.isFree
                        ? "bg-success-500/15 text-success-600 dark:text-success-500"
                        : "bg-brand-500/15 text-brand-500"
                    }`}
                  >
                    {mock.isFree ? t("mockFree") : t("mockMember")}
                  </span>
                  <ChevronRight
                    className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="card flex items-center gap-4 border-dashed p-5 shadow-none">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[var(--surface-subtle)] text-[var(--text-muted)]">
              <Timer className="size-6" aria-hidden />
            </span>
            <p className="text-[var(--text-secondary)]">{t("mocksEmpty")}</p>
          </div>
        )}
      </section>

      <LevelAbout level={level} questionCounts={counts} mockId={mocks[0]?.mockId ?? null} />

      <Faq title={faq("title")} items={faqItems} />
    </div>
  );
}
