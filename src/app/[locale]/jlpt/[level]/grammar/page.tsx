import { ArrowRight, ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { GrammarList } from "@/components/study/GrammarList";
import { LEVELS, parseLevel } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { absoluteUrl } from "@/seo/site";
import { loadGrammarDeck } from "@/server/studyContent";

export function generateStaticParams() {
  return LEVELS.map((level) => ({ level }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/jlpt/[level]/grammar">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const level = parseLevel((await params).level);
  if (!level) return {};
  const t = await getTranslations({ locale, namespace: "seo.grammar" });
  const name = level.toUpperCase();
  return pageMetadata({
    locale,
    path: `/jlpt/${level}/grammar`,
    title: t("title", { level: name }),
    description: t("description", { level: name }),
  });
}

export default async function LevelGrammarPage({
  params,
}: PageProps<"/[locale]/jlpt/[level]/grammar">) {
  const locale = await resolveLocale(params);
  const level = parseLevel((await params).level);
  if (!level) notFound();
  const [t, levelT, navT, jlptT, deck] = await Promise.all([
    getTranslations({ locale, namespace: "study" }),
    getTranslations({ locale, namespace: "level" }),
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "jlpt" }),
    loadGrammarDeck(level),
  ]);
  const levelUpper = level.toUpperCase();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <JsonLd
        data={{
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: navT("home"), item: absoluteUrl(locale, "/") },
            { "@type": "ListItem", position: 2, name: jlptT("title"), item: absoluteUrl(locale, "/jlpt") },
            { "@type": "ListItem", position: 3, name: jlptT("level", { level: levelUpper }), item: absoluteUrl(locale, `/jlpt/${level}`) },
            { "@type": "ListItem", position: 4, name: t("grammarPageTitle", { level: levelUpper }), item: absoluteUrl(locale, `/jlpt/${level}/grammar`) },
          ],
        }}
      />
      <header className="flex items-start gap-3">
        <Link
          href={`/jlpt/${level}`}
          aria-label={levelT("back")}
          className="pressable mt-1 grid size-10 shrink-0 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-subtle)]"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {t("grammarPageTitle", { level: levelUpper })}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{t("grammarPageDesc")}</p>
        </div>
      </header>
      <GrammarList
        entries={deck.entries}
        initialProgress={deck.progress}
        lockedCount={deck.lockedCount}
        signedIn={deck.signedIn}
      />
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <p className="text-sm font-medium text-[var(--text-secondary)]">{levelT("practiceTitle")}</p>
        <Link
          href={`/jlpt/${level}/practice/gra`}
          className="pressable pop inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-4 text-sm font-bold text-white sm:ms-auto"
        >
          {t("practiceGrammarCta", { level: levelUpper })}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
