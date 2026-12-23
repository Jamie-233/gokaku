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

export type HomeExams = { choices: ExamId[]; aside: ExamId | null; upcoming: ExamId[]; focus: ExamId | null };

export function homeExams(locale: string, statuses: ExamStatuses = CURRENT_STATUSES): HomeExams {
  const aside = locale === "ja" && statuses.jlpt === "live" ? "jlpt" : null;
  const entries = examPickerEntries(locale, {}, statuses);
  const choices = entries.flatMap(({ exam, kind }) => (kind === "live" && exam !== aside ? [exam] : []));
  const upcoming = entries.flatMap(({ exam, kind }) => (kind === "live" ? [] : [exam]));
  return { choices, aside, upcoming, focus: choices[0] ?? aside };
}

export function examPickerEntries(
  locale: string,
  questionCounts: Partial<Record<ExamId, number>>,
  statuses: ExamStatuses = CURRENT_STATUSES,
): ExamPickerEntry[] {
  const preferred = locale === "ja" ? JAPANESE_REVENUE_ORDER : GLOBAL_REVENUE_ORDER;
  const byRevenue = [...new Set([...preferred, ...EXAM_IDS])];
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
