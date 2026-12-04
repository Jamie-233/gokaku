import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { SITE_NAME, SITE_URL, absoluteUrl } from "@/seo/site";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { DailyCard } from "@/components/DailyCard";
import { DojoRow } from "@/components/play/DojoRow";
import { GoalDaruma } from "@/components/play/GoalDaruma";
import { OmikujiCard } from "@/components/play/OmikujiCard";
import { TrialQuestion } from "@/components/play/TrialQuestion";
import { LevelCard } from "@/components/LevelCard";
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
  const omikuji = await getTranslations({ locale, namespace: "play.omikuji" });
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
            url: SITE_URL,
            logo: `${SITE_URL}/icons/icon-512.png`,
          },
        }}
      />
      <section className="grid items-center gap-8 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-7">
          <p className="inline-flex w-fit animate-rise items-center gap-2 rounded-full border-[2.5px] border-ink-900 bg-pop-paper px-3.5 py-1 text-sm font-bold">
            <span className="size-2 rounded-full bg-pop-teal" aria-hidden />
            {t("eyebrow")}
          </p>
          <h1 className="max-w-xl animate-rise text-3xl leading-[1.45] font-extrabold tracking-tight [animation-delay:60ms] sm:text-[2.75rem]">
            {t.rich("title", {
              mark: (chunks) => (
                <span className="mx-0.5 inline rounded-lg bg-pop-yellow box-decoration-clone px-1.5 py-0.5 text-ink-900">{chunks}</span>
              ),
            })}
          </h1>
          <p className="max-w-lg animate-rise text-base leading-relaxed text-ink-600 [animation-delay:120ms] sm:text-lg">
            {t("description")}
          </p>
          <div className="flex animate-rise flex-wrap gap-3 [animation-delay:180ms]">
            <Link
              href="/jlpt"
              className="pressable pop inline-flex h-13 items-center gap-2 rounded-2xl bg-brand-500 px-6 text-lg font-bold text-white"
            >
              {t("cta")}
              <ArrowRight className="size-5" aria-hidden />
            </Link>
            <a
              href="#omikuji-title"
              className="pressable pop inline-flex h-13 items-center gap-2 rounded-2xl bg-white px-5 text-lg font-bold hover:bg-pop-yellow"
            >
              {omikuji("title")}
            </a>
          </div>
        </div>
        <div className="lg:col-span-5">
          <GoalDaruma totals={totals} />
        </div>
      </section>

      <DailyCard />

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

      <section aria-labelledby="levels-title" className="flex flex-col gap-5">
        <h2
          id="levels-title"
          className="text-2xl font-extrabold tracking-tight sm:text-3xl"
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
          className="text-2xl font-extrabold tracking-tight sm:text-3xl"
        >
          {t("sectionsTitle")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {SECTIONS.map((section) => {
            const Icon = SECTION_ICONS[section];
            return (
              <li key={section} className="card flex items-center gap-4 p-4">
                <span
                  className={`grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-ink-900 ${SECTION_TINTS[section]}`}
                >
                  <Icon className="size-6" aria-hidden />
                </span>
                <span>
                  <span className="block font-bold">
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
