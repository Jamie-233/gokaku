import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { BRAND_NAME, OFFICIAL_PROFILES, SITE_NAME, SITE_URL, absoluteUrl } from "@/seo/site";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DailyCard } from "@/components/DailyCard";
import { ExamCountdown } from "@/components/ExamCountdown";
import { DojoRow } from "@/components/play/DojoRow";
import { GoalDaruma } from "@/components/play/GoalDaruma";
import { HeroActions } from "@/components/play/HeroActions";
import { HomePlayArea } from "@/components/play/HomePlayArea";
import { HomeSections } from "@/components/play/HomeSections";
import { LevelCard } from "@/components/LevelCard";
import type { SessionQuestion } from "@/components/practice/types";
import { LEVELS, type Level } from "@/domain/jlpt";
import { LANGUAGES } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
import { countAllQuestions, loadTrialQuestionsByLevel } from "@/server/practiceContent";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "seo.home" });
  return pageMetadata({
    locale,
    path: "/",
    title: t("title"),
    description: t("description"),
  });
}

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "home" });
  const seo = await getTranslations({ locale, namespace: "seo.home" });
  const [totals, trialsByLevel] = await Promise.all([countAllQuestions(), loadTrialQuestionsByLevel()]);
  const trials: Partial<Record<Level, SessionQuestion>> = {};
  for (const level of LEVELS) {
    const item = trialsByLevel[level];
    if (!item) continue;
    trials[level] = {
      id: item.id,
      level: item.level,
      section: item.section,
      stem: item.stem,
      choices: item.choices,
      passage: null,
      audioId: null,
      known: null,
    };
  }

  return (
    <div className="flex flex-col gap-12">
      <JsonLd
        data={{
          "@type": "WebSite",
          name: SITE_NAME,
          url: absoluteUrl(locale, "/"),
          inLanguage: LANGUAGES[locale].hreflang,
          publisher: {
            "@type": "Organization",
            name: SITE_NAME,
            alternateName: BRAND_NAME,
            description: seo("organization"),
            url: SITE_URL,
            logo: `${SITE_URL}/icons/icon-512.png`,
            sameAs: [...OFFICIAL_PROFILES],
          },
        }}
      />
      <section className="grid items-center gap-8 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-7">
          <p className="inline-flex w-fit animate-rise items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3.5 py-1 text-xs font-bold tracking-wide text-[var(--text-secondary)]">
            <span className="size-2 rounded-full bg-pop-teal" aria-hidden />
            {t("eyebrow")}
          </p>
          <h1 className="max-w-xl animate-rise text-3xl leading-[1.35] font-extrabold tracking-tight [animation-delay:60ms] sm:text-[2.65rem]">
            {t.rich("title", {
              mark: (chunks) => (
                <span className="mx-0.5 inline rounded-lg bg-[var(--highlight-bg)] box-decoration-clone px-1.5 py-0.5 text-[var(--highlight-text)]">
                  {chunks}
                </span>
              ),
            })}
          </h1>
          <p className="max-w-lg animate-rise text-base leading-relaxed text-[var(--text-secondary)] [animation-delay:120ms] sm:text-lg">
            {t("description")}
          </p>
          <HeroActions hasTrial={Object.keys(trials).length > 0} />
        </div>
        <div className="lg:col-span-5">
          <GoalDaruma totals={totals} />
        </div>
      </section>

      <ExamCountdown />

      <DailyCard />

      <section aria-labelledby="levels-title" className="flex flex-col gap-4">
        <h2
          id="levels-title"
          className="text-xl font-extrabold tracking-tight sm:text-2xl"
        >
          {t("levelsTitle")}
        </h2>
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
          {LEVELS.map((level, index) => (
            <LevelCard key={level} level={level} index={index} />
          ))}
        </div>
      </section>

      <HomePlayArea trials={trials} />

      <DojoRow locale={locale} />

      <HomeSections />
    </div>
  );
}
