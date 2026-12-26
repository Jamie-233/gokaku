import { Tag } from "lucide-react";
import { useTranslations } from "next-intl";
import { SECTION_ICONS, SECTION_TINTS } from "@/components/SectionIcon";
import { EXAMS, parseContentId } from "@/domain/exams";
import { parseSection } from "@/domain/jlpt";

const NEUTRAL_TINT = "bg-[var(--surface-subtle)] text-[var(--text-secondary)]";

export function OriginChip({ questionId }: { questionId: string }) {
  const sections = useTranslations("sections");
  const exams = useTranslations("exams");
  const toeic = useTranslations("toeic.sections");
  const origin = parseContentId(questionId);
  if (!origin || !origin.section) return null;
  const knownSection = parseSection(origin.section);
  const Icon = knownSection ? SECTION_ICONS[knownSection] : Tag;
  const tint = knownSection ? SECTION_TINTS[knownSection] : NEUTRAL_TINT;
  const sectionLabel = knownSection ? sections(`${knownSection}.name`) : origin.section;
  const label =
    origin.exam === "jlpt"
      ? `${origin.level.toUpperCase()} · ${sectionLabel}`
      : origin.exam === "toeic" && (origin.section === "LIS" || origin.section === "REA")
        ? `${exams(origin.exam)} · ${toeic(origin.section)}`
        : EXAMS[origin.exam].levels.length === 1
          ? `${exams(origin.exam)} · ${sectionLabel}`
          : `${exams(origin.exam)} ${origin.level.toUpperCase()} · ${sectionLabel}`;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold ${tint}`}>
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  );
}
