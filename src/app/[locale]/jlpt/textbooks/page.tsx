import { BookMarked, ChevronRight, Info } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { LanguageCode } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/seo/metadata";
import { listTextbooks } from "@/server/studyContent";
import { pickLocalizedText } from "@/study/model";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/jlpt/textbooks">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "seo.textbooks" });
  return pageMetadata({
    locale,
    path: "/jlpt/textbooks",
    title: t("title"),
    description: t("description"),
  });
}

export default async function TextbooksPage({
  params,
}: PageProps<"/[locale]/jlpt/textbooks">) {
  const locale = (await resolveLocale(params)) as LanguageCode;
  const [t, textbooks] = await Promise.all([
    getTranslations({ locale, namespace: "textbooks" }),
    listTextbooks(),
  ]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="text-[var(--text-secondary)]">{t("description")}</p>
      </header>

      <ul className="grid gap-4">
        {textbooks.map((tb) => (
          <li key={tb.slug}>
            <Link
              href={`/jlpt/textbooks/${tb.slug}`}
              className="card pressable group flex items-start gap-4 p-5 hover:ring-2 hover:ring-brand-400/50"
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
                <BookMarked className="size-6" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-extrabold">{pickLocalizedText(tb.title, locale)}</h2>
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-bold">
                    {tb.levelRange}
                  </span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {pickLocalizedText(tb.description, locale)}
                </p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-[var(--text-muted)]">
                  <span className="rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1">
                    {t("lessonsCount", { count: tb.lessonCount })}
                  </span>
                  <span className="rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1">
                    {t("vocabCount", { count: tb.vocabCount })}
                  </span>
                  <span className="rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1">
                    {t("grammarCount", { count: tb.grammarCount })}
                  </span>
                </div>
              </div>
              <ChevronRight
                className="mt-1 size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>

      <p className="flex items-start gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-xs leading-relaxed text-[var(--text-muted)]">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
        <span>{t("disclaimer")}</span>
      </p>
    </div>
  );
}
