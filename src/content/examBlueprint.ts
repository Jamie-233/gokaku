import type { ExamLevel } from "../domain/exams.ts";
import { LEVELS, type Level } from "../domain/jlpt.ts";
import { TOEIC_FORMAT_SOURCE } from "../domain/toeic.ts";
import type { JlptQuestionType, QuestionType, QuestionTypeOf } from "./questionTypes.ts";

export type BlueprintItem<Type extends QuestionType = QuestionType> = { type: Type; count: number };

export const EXAM_BLUEPRINT_SOURCES = [
  {
    title: "新しい「日本語能力試験」ガイドブック 第2部 新試験の構成と大問のねらい",
    url: "https://www.jlpt.jp/e/reference/pdf/guidebook1e.pdf",
    covers: "N1 言語知識・読解, N2, N3",
  },
  {
    title: "N4およびN5の試験時間・問題数の目安の変更について (2020-11-05)",
    url: "https://www.jlpt.jp/topics/202011051597200631.html",
    covers: "N4, N5",
  },
  {
    title: "N1の試験時間・問題数の目安の変更について (2022-08-05)",
    url: "https://www.jlpt.jp/topics/202208051659676565.html",
    covers: "N1 聴解",
  },
  { ...TOEIC_FORMAT_SOURCE, covers: "TOEIC L&R" },
] as const;

export type BlueprintKey = Level | "toeic";

export const EXAM_BLUEPRINT: Record<Level, readonly BlueprintItem<JlptQuestionType>[]> & {
  toeic: readonly BlueprintItem<QuestionTypeOf<"toeic">>[];
} = {
  n1: [
    { type: "kanji_reading", count: 6 },
    { type: "contextual_definition", count: 7 },
    { type: "paraphrase", count: 6 },
    { type: "usage", count: 6 },
    { type: "grammar_form", count: 10 },
    { type: "sentence_composition", count: 5 },
    { type: "text_grammar", count: 5 },
    { type: "short_passage", count: 4 },
    { type: "mid_passage", count: 9 },
    { type: "long_passage", count: 4 },
    { type: "integrated_reading", count: 3 },
    { type: "thematic_reading", count: 4 },
    { type: "information_retrieval", count: 2 },
    { type: "task_listening", count: 5 },
    { type: "point_listening", count: 6 },
    { type: "summary_listening", count: 5 },
    { type: "quick_response", count: 11 },
    { type: "integrated_listening", count: 3 },
  ],
  n2: [
    { type: "kanji_reading", count: 5 },
    { type: "orthography", count: 5 },
    { type: "word_formation", count: 5 },
    { type: "contextual_definition", count: 7 },
    { type: "paraphrase", count: 5 },
    { type: "usage", count: 5 },
    { type: "grammar_form", count: 12 },
    { type: "sentence_composition", count: 5 },
    { type: "text_grammar", count: 5 },
    { type: "short_passage", count: 5 },
    { type: "mid_passage", count: 9 },
    { type: "integrated_reading", count: 2 },
    { type: "thematic_reading", count: 3 },
    { type: "information_retrieval", count: 2 },
    { type: "task_listening", count: 5 },
    { type: "point_listening", count: 6 },
    { type: "summary_listening", count: 5 },
    { type: "quick_response", count: 12 },
    { type: "integrated_listening", count: 4 },
  ],
  n3: [
    { type: "kanji_reading", count: 8 },
    { type: "orthography", count: 6 },
    { type: "contextual_definition", count: 11 },
    { type: "paraphrase", count: 5 },
    { type: "usage", count: 5 },
    { type: "grammar_form", count: 13 },
    { type: "sentence_composition", count: 5 },
    { type: "text_grammar", count: 5 },
    { type: "short_passage", count: 4 },
    { type: "mid_passage", count: 6 },
    { type: "long_passage", count: 4 },
    { type: "information_retrieval", count: 2 },
    { type: "task_listening", count: 6 },
    { type: "point_listening", count: 6 },
    { type: "summary_listening", count: 3 },
    { type: "verbal_expression", count: 4 },
    { type: "quick_response", count: 9 },
  ],
  n4: [
    { type: "kanji_reading", count: 7 },
    { type: "orthography", count: 5 },
    { type: "contextual_definition", count: 8 },
    { type: "paraphrase", count: 4 },
    { type: "usage", count: 4 },
    { type: "grammar_form", count: 13 },
    { type: "sentence_composition", count: 4 },
    { type: "text_grammar", count: 4 },
    { type: "short_passage", count: 3 },
    { type: "mid_passage", count: 3 },
    { type: "information_retrieval", count: 2 },
    { type: "task_listening", count: 8 },
    { type: "point_listening", count: 7 },
    { type: "verbal_expression", count: 5 },
    { type: "quick_response", count: 8 },
  ],
  n5: [
    { type: "kanji_reading", count: 7 },
    { type: "orthography", count: 5 },
    { type: "contextual_definition", count: 6 },
    { type: "paraphrase", count: 3 },
    { type: "grammar_form", count: 9 },
    { type: "sentence_composition", count: 4 },
    { type: "text_grammar", count: 4 },
    { type: "short_passage", count: 2 },
    { type: "mid_passage", count: 2 },
    { type: "information_retrieval", count: 1 },
    { type: "task_listening", count: 7 },
    { type: "point_listening", count: 6 },
    { type: "verbal_expression", count: 5 },
    { type: "quick_response", count: 6 },
  ],
  toeic: [
    { type: "toeic_photographs", count: 6 },
    { type: "toeic_question_response", count: 25 },
    { type: "toeic_conversations", count: 39 },
    { type: "toeic_talks", count: 30 },
    { type: "toeic_incomplete_sentences", count: 30 },
    { type: "toeic_text_completion", count: 16 },
    { type: "toeic_single_passages", count: 29 },
    { type: "toeic_multiple_passages", count: 25 },
  ],
};

export const BLUEPRINT_TARGETS: readonly (ExamLevel & { key: BlueprintKey })[] = [
  ...[...LEVELS].reverse().map((level) => ({ key: level, exam: "jlpt" as const, level })),
  { key: "toeic", exam: "toeic", level: "all" },
];

export function blueprintKey({ exam, level }: ExamLevel): BlueprintKey | null {
  return BLUEPRINT_TARGETS.find((target) => target.exam === exam && target.level === level)?.key ?? null;
}

export function blueprintCount(level: Level, type: JlptQuestionType): number {
  return EXAM_BLUEPRINT[level].find((item) => item.type === type)?.count ?? 0;
}

export function blueprintTotal(key: BlueprintKey): number {
  return EXAM_BLUEPRINT[key].reduce((sum, item) => sum + item.count, 0);
}
