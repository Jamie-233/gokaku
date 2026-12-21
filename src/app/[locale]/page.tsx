import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { BRAND_NAME, OFFICIAL_PROFILES, SITE_NAME, SITE_URL, absoluteUrl } from "@/seo/site";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { HomeExamTiles, type HomeExamTile } from "@/components/exams/HomeExamTiles";
import type { ExamId } from "@/domain/exams";
import { examPickerEntries } from "@/domain/examUi";
import { LEVELS } from "@/domain/jlpt";
import { LANGUAGES } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
import { getSignedInUser } from "@/server/access";
import { countAllQuestions, countQuestionTypes } from "@/server/practiceContent";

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
  const seo = await getTranslations({ locale, namespace: "seo.home" });
  const [totals, toeicCounts, user] = await Promise.all([countAllQuestions(), countQuestionTypes("toeic", "all"), getSignedInUser()]);
  const questionCounts: Partial<Record<ExamId, number>> = {
    jlpt: LEVELS.reduce((sum, level) => sum + totals[level], 0),
    toeic: Object.values(toeicCounts).reduce((sum, count) => sum + count, 0),
  };
  const tiles: HomeExamTile[] = examPickerEntries(locale, questionCounts).flatMap((entry) =>
    entry.kind === "live" ? [{ exam: entry.exam, href: entry.href, questionCount: entry.questionCount }] : [],
  );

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
      <HomeExamTiles tiles={tiles} totals={totals} userId={user?.id ?? null} />
    </div>
  );
}
