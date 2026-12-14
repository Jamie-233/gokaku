import type { ExamId } from "../domain/exams.ts";
import { parseLevel } from "../domain/jlpt.ts";
import { blueprintCount } from "./examBlueprint.ts";

type QuestionTypeDefinition = {
  exam: ExamId;
  name: string;
  section: string;
  grouped: boolean;
  blind?: true;
};

export const QUESTION_TYPES = {
  kanji_reading: { exam: "jlpt", name: "漢字読み", section: "VOC", grouped: false },
  orthography: { exam: "jlpt", name: "表記", section: "VOC", grouped: false },
  word_formation: { exam: "jlpt", name: "語形成", section: "VOC", grouped: false },
  contextual_definition: { exam: "jlpt", name: "文脈規定", section: "VOC", grouped: false },
  paraphrase: { exam: "jlpt", name: "言い換え類義", section: "VOC", grouped: false },
  usage: { exam: "jlpt", name: "用法", section: "VOC", grouped: false },
  grammar_form: { exam: "jlpt", name: "文法形式の判断", section: "GRA", grouped: false },
  sentence_composition: { exam: "jlpt", name: "文の組み立て", section: "GRA", grouped: false },
  text_grammar: { exam: "jlpt", name: "文章の文法", section: "GRA", grouped: false },
  short_passage: { exam: "jlpt", name: "内容理解（短文）", section: "REA", grouped: true },
  mid_passage: { exam: "jlpt", name: "内容理解（中文）", section: "REA", grouped: true },
  long_passage: { exam: "jlpt", name: "内容理解（長文）", section: "REA", grouped: true },
  integrated_reading: { exam: "jlpt", name: "統合理解", section: "REA", grouped: true },
  thematic_reading: { exam: "jlpt", name: "主張理解（長文）", section: "REA", grouped: true },
  information_retrieval: { exam: "jlpt", name: "情報検索", section: "REA", grouped: true },
  task_listening: { exam: "jlpt", name: "課題理解", section: "LIS", grouped: false },
  point_listening: { exam: "jlpt", name: "ポイント理解", section: "LIS", grouped: false },
  summary_listening: { exam: "jlpt", name: "概要理解", section: "LIS", grouped: false },
  verbal_expression: { exam: "jlpt", name: "発話表現", section: "LIS", grouped: false },
  quick_response: { exam: "jlpt", name: "即時応答", section: "LIS", grouped: false },
  integrated_listening: { exam: "jlpt", name: "統合理解", section: "LIS", grouped: false },
  toeic_photographs: { exam: "toeic", name: "Part 1 Photographs", section: "LIS", grouped: false, blind: true },
  toeic_question_response: { exam: "toeic", name: "Part 2 Question-Response", section: "LIS", grouped: false, blind: true },
  toeic_conversations: { exam: "toeic", name: "Part 3 Conversations", section: "LIS", grouped: true },
  toeic_talks: { exam: "toeic", name: "Part 4 Talks", section: "LIS", grouped: true },
  toeic_incomplete_sentences: { exam: "toeic", name: "Part 5 Incomplete Sentences", section: "REA", grouped: false },
  toeic_text_completion: { exam: "toeic", name: "Part 6 Text Completion", section: "REA", grouped: true },
  toeic_single_passages: { exam: "toeic", name: "Part 7 Single Passages", section: "REA", grouped: true },
  toeic_multiple_passages: { exam: "toeic", name: "Part 7 Multiple Passages", section: "REA", grouped: true },
  itpassport_strategy: { exam: "itpassport", name: "ストラテジ系", section: "STR", grouped: false },
  itpassport_management: { exam: "itpassport", name: "マネジメント系", section: "MGT", grouped: false },
  itpassport_technology: { exam: "itpassport", name: "テクノロジ系", section: "TEC", grouped: false },
} as const satisfies Record<string, QuestionTypeDefinition>;

export type QuestionType = keyof typeof QUESTION_TYPES;

export type QuestionTypeOf<E extends ExamId> = {
  [K in QuestionType]: (typeof QUESTION_TYPES)[K]["exam"] extends E ? K : never;
}[QuestionType];

export type JlptQuestionType = QuestionTypeOf<"jlpt">;

export function isJlptQuestionType(type: QuestionType): type is JlptQuestionType {
  return QUESTION_TYPES[type].exam === "jlpt";
}

export function parseQuestionType(value: string): QuestionType | null {
  return Object.hasOwn(QUESTION_TYPES, value) ? (value as QuestionType) : null;
}

export function parseJlptQuestionType(value: string): JlptQuestionType | null {
  const type = parseQuestionType(value);
  return type !== null && isJlptQuestionType(type) ? type : null;
}

export function questionTypeBelongs(type: QuestionType, exam: ExamId, section: string): boolean {
  return QUESTION_TYPES[type].exam === exam && QUESTION_TYPES[type].section === section;
}

export function questionTypeInComposition(type: QuestionType, exam: ExamId, level: string): boolean {
  if (exam !== "jlpt") return true;
  const jlptLevel = parseLevel(level);
  return jlptLevel !== null && isJlptQuestionType(type) && blueprintCount(jlptLevel, type) > 0;
}

export function hidesTextBeforeAnswer(question: { questionType?: string; audioId: string | null }): boolean {
  const type = question.questionType === undefined ? null : parseQuestionType(question.questionType);
  return type !== null && "blind" in QUESTION_TYPES[type] && question.audioId !== null;
}
