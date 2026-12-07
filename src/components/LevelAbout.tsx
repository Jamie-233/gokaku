import { CalendarDays, Clock, ExternalLink, Scale, Timer } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { Level, Section } from "@/domain/jlpt";
import { EXAM_STRUCTURE, EXAM_STRUCTURE_SOURCE, totalMinutes } from "@/domain/jlptExam";
import { SCORING_RULES, SCORING_SOURCE } from "@/domain/jlptScore";
import { Link } from "@/i18n/navigation";

type LevelAboutProps = {
  level: Level;
  questionCounts: Record<Section, number>;
  mockId: string | null;
};

const LINK_CLASS = "inline-flex min-h-8 items-center gap-1.5 text-sm font-semibold text-brand-500 underline-offset-4 hover:underline";
const SOURCE_CLASS = "inline-flex min-h-8 items-center gap-1.5 text-xs text-[var(--text-muted)] underline-offset-4 hover:underline";

export async function LevelAbout({ level, questionCounts, mockId }: LevelAboutProps) {
  const t = await getTranslations("level");
  const sections = await getTranslations("sections");
  const categories = await getTranslations("mock.result.categories");
  const rule = SCORING_RULES[level];

  return (
    <section aria-labelledby="about-title" className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="about-title" className="text-lg font-bold tracking-tight">
          {t("aboutTitle", { level: level.toUpperCase() })}
        </h2>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)]">
          <Clock className="size-4" aria-hidden />
          {t("totalMinutes", { minutes: totalMinutes(level) })}
        </span>
      </div>

      <div className="grid items-start gap-3 sm:grid-cols-2">
        <div className="card">
          <h3 className="px-4 pt-4 text-sm font-bold text-[var(--text-secondary)]">{t("partsTitle")}</h3>
          <ol className="divide-y divide-[var(--border-nav)]">
            {EXAM_STRUCTURE[level].map((part, index) => (
              <li key={part.key} className="flex gap-3 p-4">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-500/15 text-sm font-bold text-brand-500">
                  {index + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block font-semibold">{t(`examParts.${part.key}`)}</span>
                      <span lang="ja" className="text-xs text-[var(--text-muted)]">
                        {part.officialName}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-sm font-semibold tabular-nums">
                      {t("minutes", { minutes: part.minutes })}
                    </span>
                  </div>
                  <ul className="flex flex-wrap gap-1.5">
                    {part.sections.map((section) => (
                      <li key={section}>
                        {questionCounts[section] > 0 ? (
                          <Link
                            href={`/jlpt/${level}/practice/${section.toLowerCase()}`}
                            className="pressable inline-flex min-h-8 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-bold text-brand-500 hover:bg-[var(--surface-subtle)]"
                          >
                            {sections(`${section}.name`)}
                          </Link>
                        ) : (
                          <span className="inline-flex min-h-8 items-center rounded-full border border-dashed border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text-muted)]">
                            {sections(`${section}.name`)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="card flex flex-col gap-3 p-4">
          <h3 className="text-sm font-bold text-[var(--text-secondary)]">{t("passTitle")}</h3>
          <dl className="flex flex-col divide-y divide-[var(--border-nav)] text-sm">
            <div className="flex items-center justify-between gap-3 pb-2.5">
              <dt className="font-bold">{t("passOverall")}</dt>
              <dd className="shrink-0 whitespace-nowrap font-extrabold tabular-nums">
                {t("passScore", { mark: rule.totalPassMark, max: rule.totalMax })}
              </dd>
            </div>
            {rule.categories.map((category) => (
              <div key={category.key} className="flex items-center justify-between gap-3 py-2.5 last:pb-0">
                <dt className="text-[var(--text-secondary)]">{categories(category.key)}</dt>
                <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums">
                  {t("passScore", { mark: category.passMark, max: category.maxScore })}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            {t("passRule", { mark: rule.totalPassMark, max: rule.totalMax })}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <Link href="/jlpt/scoring" className={LINK_CLASS}>
          <Scale className="size-4" aria-hidden />
          {t("scoringLink")}
        </Link>
        <Link href="/jlpt/schedule" className={LINK_CLASS}>
          <CalendarDays className="size-4" aria-hidden />
          {t("scheduleLink")}
        </Link>
        {mockId && (
          <Link href={`/jlpt/${level}/mock/${mockId}`} className={LINK_CLASS}>
            <Timer className="size-4" aria-hidden />
            {t("mockLink")}
          </Link>
        )}
      </div>
      <div className="flex flex-col gap-0.5">
        {[EXAM_STRUCTURE_SOURCE, SCORING_SOURCE].map((source) => (
          <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer" className={SOURCE_CLASS}>
            <ExternalLink className="size-3.5 shrink-0" aria-hidden />
            <span>{t("examSource", { title: source.title })}</span>
          </a>
        ))}
      </div>
    </section>
  );
}
