import { EXAM_IDS, EXAMS, type ExamDefinition, type ExamId } from "./exams";

export type ExamStatuses = Record<ExamId, ExamDefinition["status"]>;

export type ExamPickerEntry =
  | { exam: ExamId; kind: "live"; href: string; questionCount: number | null }
  | { exam: ExamId; kind: "preview"; href: string }
  | { exam: ExamId; kind: "soon" };

export const QUESTION_COUNT_DISPLAY_MIN = 100;

const CURRENT_STATUSES = Object.fromEntries(EXAM_IDS.map((exam) => [exam, EXAMS[exam].status])) as ExamStatuses;

const JAPANESE_REVENUE_ORDER: readonly ExamId[] = ["toeic", "itpassport", "eiken", "jlpt"];
const GLOBAL_REVENUE_ORDER: readonly ExamId[] = ["jlpt", "toeic", "itpassport", "eiken"];

const PREVIEW_PAGES: Partial<Record<ExamId, string>> = { toeic: "/toeic" };

export function showsExamPicker(locale: string, statuses: ExamStatuses = CURRENT_STATUSES): boolean {
  return locale === "ja" || EXAM_IDS.filter((exam) => statuses[exam] === "live").length >= 2;
}

export function examPickerEntries(
  locale: string,
  questionCounts: Partial<Record<ExamId, number>>,
  statuses: ExamStatuses = CURRENT_STATUSES,
): ExamPickerEntry[] {
  const byRevenue = locale === "ja" ? JAPANESE_REVENUE_ORDER : GLOBAL_REVENUE_ORDER;
  const ordered = [
    ...byRevenue.filter((exam) => statuses[exam] === "live"),
    ...byRevenue.filter((exam) => statuses[exam] !== "live"),
  ];
  return ordered.map((exam): ExamPickerEntry => {
    if (statuses[exam] === "live") {
      const count = questionCounts[exam] ?? 0;
      return { exam, kind: "live", href: `/${exam}`, questionCount: count >= QUESTION_COUNT_DISPLAY_MIN ? count : null };
    }
    const preview = PREVIEW_PAGES[exam];
    return preview ? { exam, kind: "preview", href: preview } : { exam, kind: "soon" };
  });
}
