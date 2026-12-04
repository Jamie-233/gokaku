import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { SITE_NAME, SITE_URL, absoluteUrl } from "@/seo/site";
import type { Metadata } from "next";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Timer,
} from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { SECTION_ICONS, SECTION_TINTS } from "@/components/SectionIcon";
import { LEVELS, SECTIONS, parseLevel } from "@/domain/jlpt";
import {
  EXAM_STRUCTURE,
  EXAM_STRUCTURE_SOURCE,
  totalMinutes,
} from "@/domain/jlptExam";
import { LEVEL_COLORS, LEVEL_STAGE } from "@/domain/jlptStage";
import { LANGUAGES } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { countQuestions } from "@/server/practiceContent";

export function generateStaticParams() {
  return LEVELS.map((level) => ({ level }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/jlpt/[level]">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const level = parseLevel((await params).level);
  if (!level) return {};
  const t = await getTranslations({ locale, namespace: "seo.level" });
  const name = level.toUpperCase();
  return pageMetadata({
    locale,
    path: `/jlpt/${level}`,
    title: t("title", { level: name }),
    description: t("description", { level: name }),
  });
}

export default async function LevelPage({
  params,
}: PageProps<"/[locale]/jlpt/[level]">) {
  const locale = await resolveLocale(params);
  const level = parseLevel((await params).level);
  if (!level) notFound();
  const t = await getTranslations({ locale, namespace: "level" });
  const jlpt = await getTranslations({ locale, namespace: "jlpt" });
  const stages = await getTranslations({ locale, namespace: "stages" });
  const sections = await getTranslations({ locale, namespace: "sections" });

  const counts = await countQuestions(level);
  const seo = await getTranslations({ locale, namespace: "seo.level" });
  const name = level.toUpperCase();

  return (
    <div className="flex flex-col gap-10">
      <JsonLd
        data={{
          "@type": "Course",
          name: seo("title", { level: name }),
          description: seo("description", { level: name }),
          url: absoluteUrl(locale, `/jlpt/${level}`),
          inLanguage: LANGUAGES[locale].hreflang,
          provider: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
        }}
      />
      <header className="flex items-center gap-4">
        <Link
          href="/jlpt"
          aria-label={t("back")}
          title={t("back")}
          className="pressable grid size-10 shrink-0 place-items-center rounded-full bg-white shadow-sm ring-1 ring-ink-900/5 dark:bg-ink-900 dark:ring-white/10"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <span
          className={`grid size-16 shrink-0 place-items-center rounded-2xl border-[2.5px] border-ink-900 font-[family-name:var(--font-heading)] text-2xl font-extrabold shadow-[0_4px_0_var(--color-ink-900)] ${LEVEL_COLORS[level].tile}`}
        >
          {level.toUpperCase()}
        </span>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {jlpt("level", { level: level.toUpperCase() })}
          </h1>
          <p className="text-ink-500 dark:text-ink-400">
            {stages(LEVEL_STAGE[level])}
          </p>
        </div>
      </header>

      <section aria-labelledby="practice-title" className="flex flex-col gap-4">
        <h2 id="practice-title" className="text-lg font-bold tracking-tight">
          {t("practiceTitle")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {SECTIONS.map((section, index) => {
            const Icon = SECTION_ICONS[section];
            const count = counts[section];
            const body = (
              <>
                <span
                  className={`grid size-12 shrink-0 place-items-center rounded-2xl ${count > 0 ? SECTION_TINTS[section] : "bg-ink-100 text-ink-400 dark:bg-white/5 dark:text-ink-500"}`}
                >
                  <Icon className="size-6" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {sections(`${section}.name`)}
                  </span>
                  <span
                    lang="ja"
                    className="text-sm text-ink-500 dark:text-ink-400"
                  >
                    {sections(`${section}.official`)}
                  </span>
                </span>
                {count > 0 ? (
                  <>
                    <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-brand-700 dark:bg-brand-500/15 dark:text-brand-200">
                      {t("questionCount", { count })}
                    </span>
                    <ChevronRight
                      className="size-5 shrink-0 text-ink-400 transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </>
                ) : (
                  <span className="shrink-0 rounded-full bg-ink-100 px-2.5 py-1 text-xs font-semibold text-ink-500 dark:bg-white/5 dark:text-ink-400">
                    {t("comingSoon")}
                  </span>
                )}
              </>
            );
            return (
              <li
                key={section}
                className="animate-rise"
                style={{ animationDelay: `${index * 50}ms` }}
              >
                {count > 0 ? (
                  <Link
                    href={`/jlpt/${level}/practice/${section.toLowerCase()}`}
                    className="card pressable group flex min-h-20 items-center gap-4 p-4 hover:ring-2 hover:ring-brand-400/50"
                  >
                    {body}
                  </Link>
                ) : (
                  <div
                    aria-disabled="true"
                    className="card flex min-h-20 items-center gap-4 p-4 opacity-70 shadow-none"
                  >
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="mocks-title" className="flex flex-col gap-4">
        <h2 id="mocks-title" className="text-lg font-bold tracking-tight">
          {t("mocksTitle")}
        </h2>
        <div className="card flex items-center gap-4 border-2 border-dashed border-ink-200 p-5 shadow-none dark:border-white/10">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-ink-100 text-ink-500 dark:bg-white/5 dark:text-ink-400">
            <Timer className="size-6" aria-hidden />
          </span>
          <p className="text-ink-500 dark:text-ink-400">{t("mocksEmpty")}</p>
        </div>
      </section>

      <section aria-labelledby="exam-title" className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="exam-title" className="text-lg font-bold tracking-tight">
            {t("examTitle")}
          </h2>
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 dark:text-ink-400">
            <Clock className="size-4" aria-hidden />
            {t("totalMinutes", { minutes: totalMinutes(level) })}
          </span>
        </div>
        <ol className="card divide-y divide-ink-100 dark:divide-white/5">
          {EXAM_STRUCTURE[level].map((part, index) => (
            <li key={part.key} className="flex items-center gap-4 p-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-200">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {t(`examParts.${part.key}`)}
                </span>
                <span
                  lang="ja"
                  className="text-sm text-ink-500 dark:text-ink-400"
                >
                  {part.officialName}
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-ink-100 px-3 py-1 text-sm font-semibold tabular-nums dark:bg-white/5">
                {t("minutes", { minutes: part.minutes })}
              </span>
            </li>
          ))}
        </ol>
        <a
          href={EXAM_STRUCTURE_SOURCE.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 self-start text-sm text-ink-500 underline-offset-4 hover:underline dark:text-ink-400"
        >
          <ExternalLink className="size-4" aria-hidden />
          <span>{t("examSource", { title: EXAM_STRUCTURE_SOURCE.title })}</span>
        </a>
      </section>
    </div>
  );
}
