import { QUESTION_TYPES, type QuestionType } from "../content/questionTypes.ts";
import type { Section } from "./jlpt.ts";

export type QuestionTypeResult = {
  type: QuestionType;
  name: string;
  section: Section;
  correct: number;
  total: number;
};

const OFFICIAL_ORDER = new Map(Object.keys(QUESTION_TYPES).map((type, index) => [type, index]));

export function breakdownByQuestionType(
  items: readonly { questionType: QuestionType; correct: boolean }[],
): QuestionTypeResult[] {
  const byType = new Map<QuestionType, QuestionTypeResult>();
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

export type BreakdownView =
  | { kind: "full"; rows: QuestionTypeResult[] }
  | { kind: "teaser"; typeCount: number };

export function breakdownView(
  visible: boolean,
  items: readonly { questionType: QuestionType | null; correct: boolean }[],
): BreakdownView {
  const typed = items.flatMap((item) => (item.questionType ? [{ questionType: item.questionType, correct: item.correct }] : []));
  if (visible) return { kind: "full", rows: breakdownByQuestionType(typed) };
  return { kind: "teaser", typeCount: new Set(typed.map((item) => item.questionType)).size };
}
