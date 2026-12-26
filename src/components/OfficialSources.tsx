import { Info } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { OfficialSourceLink } from "@/components/OfficialSourceLink";
import type { OfficialSource } from "@/domain/examScoring";
import { formatCheckedOn } from "@/seo/examScoringFaq";

export function OfficialSources({ sources, checkedOn }: { sources: readonly OfficialSource[]; checkedOn: string }) {
  const t = useTranslations("examScoring");
  const locale = useLocale();

  return (
    <section aria-labelledby="sources-title" className="card flex flex-col gap-2 p-5 text-sm text-[var(--text-secondary)]">
      <h2 id="sources-title" className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
        {t("sourcesTitle")}
      </h2>
      <ul className="flex flex-col">
        {sources.map((source) => (
          <li key={source.url}>
            <OfficialSourceLink {...source} />
          </li>
        ))}
      </ul>
      <p className="flex items-start gap-2">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
        <span>{t("checked", { date: formatCheckedOn(locale, checkedOn) })}</span>
      </p>
      <p className="text-xs leading-relaxed text-[var(--text-muted)]">{t("independent")}</p>
    </section>
  );
}
