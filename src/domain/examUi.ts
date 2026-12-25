import { EXAM_CATEGORIES, EXAM_IDS, EXAMS, type ExamCategory, type ExamDefinition, type ExamId } from "./exams.ts";

export type ExamStatuses = Record<ExamId, ExamDefinition["status"]>;

const CURRENT_STATUSES = Object.fromEntries(EXAM_IDS.map((exam) => [exam, EXAMS[exam].status])) as ExamStatuses;

const JAPANESE_ORDER: readonly ExamId[] = ["toeic", "itpassport", "eiken", "jlpt"];

export function orderedExams(locale: string, statuses: ExamStatuses = CURRENT_STATUSES): { live: ExamId[]; upcoming: ExamId[] } {
  const ordered = [...new Set([...(locale === "ja" ? JAPANESE_ORDER : []), ...EXAM_IDS])];
  return {
    live: ordered.filter((exam) => statuses[exam] === "live"),
    upcoming: ordered.filter((exam) => statuses[exam] !== "live"),
  };
}

export type ExamTarget = { value: string; label: string; href: string };

export function targetHref(exam: ExamId, target: string): string {
  return EXAMS[exam].levels.includes(target) ? `/${exam}/${target}` : `/${exam}`;
}

export function examTargets(exam: ExamId): ExamTarget[] {
  return EXAMS[exam].targets.map((value) => ({ value, label: value.toUpperCase(), href: targetHref(exam, value) }));
}

export type ExamCard = {
  id: ExamId;
  category: ExamCategory;
  live: boolean;
  name: string;
  fullName: string;
  scale: string;
  rule: string;
  facts: { questions: number; mocks: number } | null;
  targets: ExamTarget[];
  terms: readonly string[];
};

export function categoriesOf(cards: readonly Pick<ExamCard, "category">[]): ExamCategory[] {
  const present = new Set(cards.map((card) => card.category));
  return EXAM_CATEGORIES.filter((category) => present.has(category));
}

export type ExamMatch = { card: ExamCard; target: ExamTarget | null };

function normalized(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[\s・.\-_]/g, "");
}

function withoutLevel(wanted: string, level: string): string | null {
  if (wanted.endsWith(level)) return wanted.slice(0, -level.length);
  return wanted.startsWith(level) ? wanted.slice(level.length) : null;
}

export function searchExams(query: string, cards: readonly ExamCard[]): ExamMatch[] {
  const wanted = normalized(query);
  if (!wanted) return [];
  return cards.flatMap((card): ExamMatch[] => {
    const names = [card.id, card.name, card.fullName, ...card.terms].map(normalized);
    const isNamed = (text: string) => names.some((name) => name.includes(text));
    const target = card.targets.find(({ value, label }) =>
      [value, label].some((level) => {
        const rest = withoutLevel(wanted, normalized(level));
        return rest !== null && isNamed(rest);
      }),
    );
    if (target) return [{ card, target }];
    return isNamed(wanted) ? [{ card, target: null }] : [];
  });
}
