"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { recordScoringPracticeClick } from "@/analytics/scoring";
import type { Level, Section } from "@/domain/jlpt";
import { Link } from "@/i18n/navigation";

export function ScoringPracticeLink({ level, section }: { level: Level; section: Section }) {
  const locale = useLocale();
  const t = useTranslations("scoring");
  const sections = useTranslations("sections");
  return (
    <Link
      href={`/jlpt/${level}/practice/${section.toLowerCase()}`}
      data-scoring-practice="true"
      onNavigate={() => recordScoringPracticeClick({ locale, level, section })}
      className="pressable pop inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-500 px-4 text-sm font-bold text-white"
    >
      {t("practiceSection", { level: level.toUpperCase(), section: sections(`${section}.name`) })}
      <ArrowRight className="size-4 shrink-0" aria-hidden />
    </Link>
  );
}
