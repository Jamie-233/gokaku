import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { BRAND_NAME, OFFICIAL_PROFILES, SITE_NAME, SITE_URL, absoluteUrl } from "@/seo/site";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ExamGuide } from "@/components/home/ExamGuide";
import { Closing, Features, Pricing, Questions, ReviewStory } from "@/components/home/HomeSections";
import { WasureArt } from "@/components/wasure/WasureArt";
import { homeExams } from "@/domain/examUi";
import { LANGUAGES } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
import { getSignedInUser } from "@/server/access";
import { countAllQuestions } from "@/server/practiceContent";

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
  const [seo, t, totals, user] = await Promise.all([
    getTranslations({ locale, namespace: "seo.home" }),
    getTranslations({ locale, namespace: "home" }),
    countAllQuestions(),
    getSignedInUser(),
  ]);
  const { choices, aside } = homeExams(locale);
  const exams = choices.flatMap(({ exam, live }) => (live ? [exam] : []));

  return (
    <div className="home-type -mt-6 -mb-16">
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
      <section className="home-field mx-[calc(50%-50vw)] overflow-x-clip">
        <div className="mx-auto grid max-w-5xl gap-x-10 px-4 pt-7 pb-8 md:grid-cols-[1.1fr_1fr] md:pt-16 md:pb-0">
          <div>
            <h1 className="text-[2rem] leading-[1.2] font-extrabold whitespace-pre-line md:text-[3.25rem]">{t("title")}</h1>
            <p className="mt-3 max-w-md leading-relaxed text-pretty md:mt-5 md:text-lg">{t("description")}</p>
          </div>
          <div className="mt-6 md:row-span-2 md:mt-0 md:pb-16">
            <ExamGuide choices={choices} aside={aside} userId={user?.id ?? null} totals={totals} />
          </div>
          <WasureArt scene="hero" priority className="hidden h-72 w-auto self-end justify-self-center md:-mb-3 md:block lg:h-80" />
        </div>
      </section>
      <ReviewStory locale={locale} />
      <Features locale={locale} exams={exams} />
      <Pricing locale={locale} exams={exams} />
      <Questions locale={locale} exams={exams} />
      <Closing locale={locale} />
    </div>
  );
}
