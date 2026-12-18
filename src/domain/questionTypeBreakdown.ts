import { QUESTION_TYPES, type JlptQuestionType } from "../content/questionTypes.ts";
import type { Section } from "./jlpt.ts";

export type JlptQuestionTypeResult = {
  type: JlptQuestionType;
  name: string;
  section: Section;
  correct: number;
  total: number;
};

const OFFICIAL_ORDER = new Map(Object.keys(QUESTION_TYPES).map((type, index) => [type, index]));

export function breakdownByQuestionType(
  items: readonly { questionType: JlptQuestionType; correct: boolean }[],
): JlptQuestionTypeResult[] {
  const byType = new Map<JlptQuestionType, JlptQuestionTypeResult>();
  for (const item of items) {
    const entry = byType.get(item.questionType) ?? {
      type: item.questionType,
      name: QUESTION_TYPES[item.questionType].name,
      section: QUESTION_TYPES[item.questionType].section,
      correct: 0,
      total: 0,
    };
    entry.total += 1;
    if (item.correct) entry.correct += 1;
    byType.set(item.questionType, entry);
  }
  return [...byType.values()].sort(
    (a, b) =>
      a.correct / a.total - b.correct / b.total ||
      b.total - b.correct - (a.total - a.correct) ||
      (OFFICIAL_ORDER.get(a.type) ?? 0) - (OFFICIAL_ORDER.get(b.type) ?? 0),
  );
}

export type BreakdownView<Row = JlptQuestionTypeResult> =
  | { kind: "full"; rows: Row[] }
  | { kind: "teaser"; typeCount: number }
  | { kind: "unavailable" };

export function breakdownView(
  visible: boolean,
  items: readonly { questionType: JlptQuestionType | null; correct: boolean }[],
): BreakdownView {
  const typed = items.flatMap((item) => (item.questionType ? [{ questionType: item.questionType, correct: item.correct }] : []));
  if (visible) return { kind: "full", rows: breakdownByQuestionType(typed) };
  return { kind: "teaser", typeCount: new Set(typed.map((item) => item.questionType)).size };
}
