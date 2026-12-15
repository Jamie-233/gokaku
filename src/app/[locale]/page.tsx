import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { BRAND_NAME, OFFICIAL_PROFILES, SITE_NAME, SITE_URL, absoluteUrl } from "@/seo/site";
import { ArrowUpRight, BookOpenText, ClipboardCheck, Headphones } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { DailyCard } from "@/components/DailyCard";
import { HomeExamTiles, type HomeExamTile } from "@/components/exams/HomeExamTiles";
import { LevelCard } from "@/components/LevelCard";
import { WasureAction } from "@/components/wasure/WasureAction";
import type { ExamId } from "@/domain/exams";
import { examPickerEntries } from "@/domain/examUi";
import { LEVELS } from "@/domain/jlpt";
import { LANGUAGES } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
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
  const t = await getTranslations({ locale, namespace: "home" });
  const toeicT = await getTranslations({ locale, namespace: "toeic" });
  const seo = await getTranslations({ locale, namespace: "seo.home" });
  const [totals, toeicCounts] = await Promise.all([countAllQuestions(), countQuestionTypes("toeic", "all")]);
  const questionCounts: Partial<Record<ExamId, number>> = {
    jlpt: LEVELS.reduce((sum, level) => sum + totals[level], 0),
    toeic: Object.values(toeicCounts).reduce((sum, count) => sum + count, 0),
  };
  const tiles: HomeExamTile[] = examPickerEntries(locale, questionCounts).flatMap((entry) =>
    entry.kind === "live" ? [{ exam: entry.exam, href: entry.href, questionCount: entry.questionCount }] : [],
  );

  const sections: Partial<Record<ExamId, ReactNode>> = {
    jlpt: (
      <section key="jlpt" aria-labelledby="home-jlpt" className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          <h2 id="home-jlpt" className="text-xl font-extrabold tracking-tight sm:text-2xl">
            {t("levelsTitle")}
          </h2>
          <WasureAction pose="chase" className="h-16 w-[105px] shrink-0 sm:h-20 sm:w-[131px]" />
        </div>
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
          {LEVELS.map((level, index) => (
            <LevelCard key={level} level={level} index={index} />
          ))}
        </div>
      </section>
    ),
    toeic: (
      <section key="toeic" aria-labelledby="home-toeic" className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          <h2 id="home-toeic" className="text-xl font-extrabold tracking-tight sm:text-2xl">
            {t("toeicTitle")}
          </h2>
          <WasureAction pose="kick" className="h-16 w-[99px] shrink-0 sm:h-20 sm:w-[123px]" />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <HomeLinkCard href="/toeic/practice/part-1" icon={<Headphones className="size-5" aria-hidden />} title={toeicT("listeningTitle")} />
          <HomeLinkCard href="/toeic/practice/part-5" icon={<BookOpenText className="size-5" aria-hidden />} title={toeicT("readingTitle")} />
          <HomeLinkCard
            href="/toeic#toeic-mocks"
            icon={<ClipboardCheck className="size-5" aria-hidden />}
            title={t("toeicMock")}
            detail={t("toeicMockDetail")}
          />
        </div>
      </section>
    ),
  };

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
      <section className="flex flex-col gap-6 pt-2 sm:pt-6">
        <div className="flow-root">
          <h1 className="max-w-3xl animate-rise text-3xl leading-[1.3] font-extrabold tracking-tight sm:text-5xl">
            {t.rich("title", {
              mark: (chunks) => (
                <span className="mx-0.5 inline-block rounded-lg bg-[var(--highlight-bg)] px-1.5 py-0.5 whitespace-nowrap text-[var(--highlight-text)]">
                  {chunks}
                </span>
              ),
            })}
          </h1>
          <WasureAction pose="juggle" className="float-right mt-1 ml-3 h-[118px] w-24 sm:-mt-16 sm:h-[236px] sm:w-48" />
          <p className="mt-4 max-w-2xl animate-rise text-base leading-relaxed text-[var(--text-secondary)] [animation-delay:60ms] sm:text-lg">
            {t("description")}
          </p>
        </div>
        <HomeExamTiles tiles={tiles} />
      </section>

      <DailyCard totals={totals} />

      {tiles.map((tile) => sections[tile.exam])}

      <WasureAction pose="nap" className="mx-auto -mb-6 h-20 w-[140px] sm:h-24 sm:w-[168px]" />
    </div>
  );
}

function HomeLinkCard({ href, icon, title, detail }: { href: string; icon: ReactNode; title: string; detail?: string }) {
  return (
    <Link href={href} className="card pressable group flex items-center gap-3 p-4 hover:bg-[var(--surface-subtle)]">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-bold text-[var(--text-primary)]">{title}</span>
        {detail && <span className="text-xs text-[var(--text-secondary)]">{detail}</span>}
      </span>
      <ArrowUpRight className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}
