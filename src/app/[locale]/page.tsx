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
import { OmikujiCard } from "@/components/play/OmikujiCard";
import { TrialQuestion } from "@/components/play/TrialQuestion";
import { LevelCard } from "@/components/LevelCard";
import { SECTION_ICONS, SECTION_TINTS } from "@/components/SectionIcon";
import { LEVELS, SECTIONS } from "@/domain/jlpt";
import { LANGUAGES } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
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
  const seo = await getTranslations({ locale, namespace: "seo.home" });
  const [totals, trial] = await Promise.all([countAllQuestions(), loadTrialQuestion()]);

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
          <HeroActions />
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

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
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
        </div>
        <div className={trial ? "lg:col-span-4" : "lg:col-span-12"}>
          <OmikujiCard />
        </div>
      </div>

      <DojoRow locale={locale} />

      <section aria-labelledby="sections-title" className="flex flex-col gap-4">
        <h2
          id="sections-title"
          className="text-xl font-extrabold tracking-tight sm:text-2xl"
        >
          {t("sectionsTitle")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {SECTIONS.map((section) => {
            const Icon = SECTION_ICONS[section];
            return (
              <li key={section} className="card flex items-center gap-4 p-4">
                <span
                  className={`grid size-11 shrink-0 place-items-center rounded-2xl border border-[var(--border-subtle)] ${SECTION_TINTS[section]}`}
                >
                  <Icon className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block font-bold text-[var(--text-primary)]">
                    {sections(`${section}.name`)}
                  </span>
                  <span className="text-sm text-[var(--text-secondary)]">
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
