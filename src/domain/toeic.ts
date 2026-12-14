import type { QuestionType } from "@/content/questionTypes";

export const TOEIC_PART_NUMBERS = [1, 2, 3, 4, 5, 6, 7] as const;

export type ToeicPartNumber = (typeof TOEIC_PART_NUMBERS)[number];

export type ToeicPart = {
  number: ToeicPartNumber;
  section: "LIS" | "REA";
  questionTypes: readonly QuestionType[];
  officialCount: number;
};

export const TOEIC_PARTS: Record<ToeicPartNumber, ToeicPart> = {
  1: { number: 1, section: "LIS", questionTypes: ["toeic_photographs"], officialCount: 6 },
  2: { number: 2, section: "LIS", questionTypes: ["toeic_question_response"], officialCount: 25 },
  3: { number: 3, section: "LIS", questionTypes: ["toeic_conversations"], officialCount: 39 },
  4: { number: 4, section: "LIS", questionTypes: ["toeic_talks"], officialCount: 30 },
  5: { number: 5, section: "REA", questionTypes: ["toeic_incomplete_sentences"], officialCount: 30 },
  6: { number: 6, section: "REA", questionTypes: ["toeic_text_completion"], officialCount: 16 },
  7: { number: 7, section: "REA", questionTypes: ["toeic_single_passages", "toeic_multiple_passages"], officialCount: 54 },
};

export type ToeicExamPartKey = "toeicListening" | "toeicReading";

export const TOEIC_FORMAT_SOURCE = {
  title: "TOEIC Listening & Reading Test: Test Format and Content",
  url: "https://www.iibc-global.org/english/toeic/test/lr/about/format.html",
} as const;

export const TOEIC_EXAM_STRUCTURE = [
  { key: "toeicListening", officialName: "Listening", sections: ["LIS"], minutes: 45 },
  { key: "toeicReading", officialName: "Reading", sections: ["REA"], minutes: 75 },
] as const satisfies readonly { key: ToeicExamPartKey; officialName: string; sections: readonly ("LIS" | "REA")[]; minutes: number }[];

export function toeicPartSlug(part: ToeicPartNumber): string {
  return `part-${part}`;
}

export function parseToeicPartSlug(slug: string): ToeicPartNumber | null {
  const match = /^part-([1-7])$/.exec(slug);
  return match ? (Number(match[1]) as ToeicPartNumber) : null;
}

export function toeicPartOfQuestionType(questionType: string): ToeicPartNumber | null {
  for (const part of TOEIC_PART_NUMBERS) {
    if ((TOEIC_PARTS[part].questionTypes as readonly string[]).includes(questionType)) return part;
  }
  return null;
}

export function toeicPartCount(counts: Readonly<Record<string, number>>, part: ToeicPartNumber): number {
  return TOEIC_PARTS[part].questionTypes.reduce((sum, type) => sum + (counts[type] ?? 0), 0);
}

export function nextToeicPart(part: ToeicPartNumber): ToeicPartNumber {
  return part === 7 ? 1 : ((part + 1) as ToeicPartNumber);
}

export function toeicBlankMarker(question: { questionType?: string | null; stem: string }): string | null {
  if (question.questionType !== "toeic_text_completion") return null;
  return /\[[1-9]\]/.exec(question.stem)?.[0] ?? null;
}
