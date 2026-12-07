import { BookMarked, CalendarDays, ChevronRight, Scale } from "lucide-react";
import { pageMetadata } from "@/seo/metadata";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LevelCard } from "@/components/LevelCard";
import { LEVELS } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";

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
  const levelT = await getTranslations({ locale, namespace: "level" });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-[var(--text-secondary)]">
          {t("description")}
        </p>
      </header>
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
        {LEVELS.map((level, index) => (
          <LevelCard key={level} level={level} index={index} />
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/jlpt/textbooks"
          className="card pressable group flex items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
            <BookMarked className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 font-semibold">{levelT("textbooksLink")}</span>
          <ChevronRight
            className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
        <Link
          href="/jlpt/schedule"
          className="card pressable group flex items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--surface-subtle)] text-brand-500">
            <CalendarDays className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 font-semibold">{levelT("scheduleLink")}</span>
          <ChevronRight
            className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
        <Link
          href="/jlpt/scoring"
          className="card pressable group flex items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--surface-subtle)] text-brand-500">
            <Scale className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 font-semibold">{levelT("scoringLink")}</span>
          <ChevronRight
            className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
      </div>
    </div>
  );
}
