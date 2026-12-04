import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { SITE_NAME, SITE_URL, absoluteUrl } from "@/seo/site";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import hero from "@/assets/brand/hero.webp";
import { DailyCard } from "@/components/DailyCard";
import { DojoRow } from "@/components/play/DojoRow";
import { GoalDaruma } from "@/components/play/GoalDaruma";
import { OmikujiCard } from "@/components/play/OmikujiCard";
import { TrialQuestion } from "@/components/play/TrialQuestion";
import { LevelCard } from "@/components/LevelCard";
import { PassBurst } from "@/components/PassBurst";
import { SECTION_ICONS, SECTION_TINTS } from "@/components/SectionIcon";
import { LEVELS, SECTIONS } from "@/domain/jlpt";
import { LANGUAGES } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { countAllQuestions, loadTrialQuestion } from "@/server/practiceContent";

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
  const sections = await getTranslations({ locale, namespace: "sections" });
  const [totals, trial] = await Promise.all([countAllQuestions(), loadTrialQuestion()]);

  return (
    <div className="flex flex-col gap-10">
      <JsonLd
        data={{
          "@type": "WebSite",
          name: SITE_NAME,
          url: absoluteUrl(locale, "/"),
          inLanguage: LANGUAGES[locale].hreflang,
          publisher: {
            "@type": "Organization",
            name: SITE_NAME,
            url: SITE_URL,
            logo: `${SITE_URL}/icons/icon-512.png`,
          },
        }}
      />
      <section className="relative isolate overflow-hidden rounded-[2rem] bg-[#fdf8f2] text-ink-900 ring-1 ring-stamp-500/10 sm:grid sm:grid-cols-[1fr_1.1fr] sm:items-center">
        <PassBurst art={hero} mark={t("mark")} replayLabel={t("replay")} />
        <div className="px-6 pt-2 pb-10 sm:px-10 sm:py-14">
          <p className="animate-rise text-sm font-semibold tracking-wide text-stamp-600">
            {t("eyebrow")}
          </p>
          <h1 className="mt-3 max-w-xl animate-rise text-3xl leading-tight font-extrabold tracking-tight [animation-delay:60ms] sm:text-4xl lg:text-5xl">
            {t("title")}
          </h1>
          <p className="mt-4 max-w-lg animate-rise text-base text-ink-600 [animation-delay:120ms] sm:text-lg">
            {t("description")}
          </p>
          <Link
            href="/jlpt"
            className="pressable mt-8 inline-flex h-12 animate-rise items-center gap-2 rounded-full bg-stamp-600 px-6 font-semibold text-white [animation-delay:180ms] hover:bg-stamp-500"
          >
            {t("cta")}
            <ArrowRight className="size-5" aria-hidden />
          </Link>
        </div>
      </section>

      <DailyCard />

      <div className="grid gap-4 sm:grid-cols-2">
        <GoalDaruma totals={totals} />
        <OmikujiCard />
      </div>

      {trial && (
        <TrialQuestion
          question={{
            id: trial.id,
            level: trial.level,
            section: trial.section,
            stem: trial.stem,
            choices: trial.choices,
            passage: null,
            audioId: null,
            known: null,
          }}
        />
      )}

      <DojoRow locale={locale} />

      <section aria-labelledby="levels-title" className="flex flex-col gap-5">
        <h2
          id="levels-title"
          className="text-xl font-bold tracking-tight sm:text-2xl"
        >
          {t("levelsTitle")}
        </h2>
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
          {LEVELS.map((level, index) => (
            <LevelCard key={level} level={level} index={index} />
          ))}
        </div>
      </section>

      <section aria-labelledby="sections-title" className="flex flex-col gap-5">
        <h2
          id="sections-title"
          className="text-xl font-bold tracking-tight sm:text-2xl"
        >
          {t("sectionsTitle")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {SECTIONS.map((section) => {
            const Icon = SECTION_ICONS[section];
            return (
              <li key={section} className="card flex items-center gap-4 p-4">
                <span
                  className={`grid size-12 shrink-0 place-items-center rounded-2xl ${SECTION_TINTS[section]}`}
                >
                  <Icon className="size-6" aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold">
                    {sections(`${section}.name`)}
                  </span>
                  <span className="text-sm text-ink-500 dark:text-ink-400">
                    {sections(`${section}.description`)}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
