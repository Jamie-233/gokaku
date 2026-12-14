import type { QuestionType } from "../content/questionTypes.ts";
import type { BreakdownView } from "./questionTypeBreakdown.ts";
import { TOEIC_EXAM_STRUCTURE, TOEIC_PART_NUMBERS, toeicPartOfQuestionType, type ToeicPartNumber } from "./toeic.ts";

export type ToeicSection = "LIS" | "REA";

export type Accuracy = { correct: number; total: number };

export type ToeicSectionAccuracy = Accuracy & { section: ToeicSection };

export type ToeicMockScore = { sections: ToeicSectionAccuracy[] };

export type ToeicPartAccuracy = Accuracy & { part: ToeicPartNumber };

function tally(items: readonly { correct: boolean }[]): Accuracy {
  return { correct: items.filter((item) => item.correct).length, total: items.length };
}

export function accuracyPercent({ correct, total }: Accuracy): number {
  return total === 0 ? 0 : Math.round((correct / total) * 100);
}

export function scoreToeicMock(items: readonly { section: string; correct: boolean }[]): ToeicMockScore {
  return {
    sections: TOEIC_EXAM_STRUCTURE.flatMap(({ sections: [section] }) => {
      const matching = items.filter((item) => item.section === section);
      return matching.length > 0 ? [{ section, ...tally(matching) }] : [];
    }),
  };
}

export function toeicPartBreakdown(
  visible: boolean,
  items: readonly { questionType: QuestionType | null; correct: boolean }[],
): BreakdownView<ToeicPartAccuracy> {
  const rows = TOEIC_PART_NUMBERS.flatMap((part) => {
    const matching = items.filter((item) => item.questionType !== null && toeicPartOfQuestionType(item.questionType) === part);
    return matching.length > 0 ? [{ part, ...tally(matching) }] : [];
  });
  return visible ? { kind: "full", rows } : { kind: "teaser", typeCount: rows.length };
}

export function weakestToeicPart(rows: readonly ToeicPartAccuracy[]): ToeicPartNumber | null {
  const candidates = rows.filter((row) => row.total > 0 && row.correct < row.total);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.correct / a.total - b.correct / b.total || a.part - b.part);
  return candidates[0].part;
}
