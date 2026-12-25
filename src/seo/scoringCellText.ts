import type { useTranslations } from "next-intl";
import type { ScoringCell } from "@/domain/examScoring";

type ExamScoringTranslator = ReturnType<typeof useTranslations<"examScoring">>;

export function scoringCellText(t: ExamScoringTranslator, cell: ScoringCell): string {
  if (cell.kind === "none") return t("cells.none");
  if (cell.kind === "count") return String(cell.value);
  const { kind, ...values } = cell;
  return t(`cells.${kind}`, values);
}
