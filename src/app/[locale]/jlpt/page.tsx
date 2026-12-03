import { pageMetadata } from "@/seo/metadata";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LevelCard } from "@/components/LevelCard";
import { LEVELS } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/jlpt">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "seo.jlpt" });
  return pageMetadata({
    locale,
    path: "/jlpt",
    title: t("title"),
    description: t("description"),
  });
}

export default async function JlptPage({
  params,
}: PageProps<"/[locale]/jlpt">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "jlpt" });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-ink-500 dark:text-ink-400">
          {t("description")}
        </p>
      </header>
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
        {LEVELS.map((level, index) => (
          <LevelCard key={level} level={level} index={index} />
        ))}
      </div>
    </div>
  );
}
