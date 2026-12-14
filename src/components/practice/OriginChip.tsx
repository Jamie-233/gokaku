import { useTranslations } from "next-intl";
import { SECTION_ICONS, SECTION_TINTS } from "@/components/SectionIcon";
import { parseContentId } from "@/domain/exams";
import { parseSection } from "@/domain/jlpt";

export function OriginChip({ questionId }: { questionId: string }) {
  const sections = useTranslations("sections");
  const exams = useTranslations("exams");
  const toeic = useTranslations("toeic.sections");
  const origin = parseContentId(questionId);
  const section = origin?.section ? parseSection(origin.section) : null;
  if (!origin || !section) return null;
  const Icon = SECTION_ICONS[section];
  const label =
    origin.exam === "jlpt"
      ? `${origin.level.toUpperCase()} · ${sections(`${section}.name`)}`
      : origin.exam === "toeic" && (section === "LIS" || section === "REA")
        ? `${exams(origin.exam)} · ${toeic(section)}`
        : exams(origin.exam);
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold ${SECTION_TINTS[section]}`}>
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  );
}
