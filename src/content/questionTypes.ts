import type { Level, Section } from "../domain/jlpt.ts";
import { blueprintCount } from "./examBlueprint.ts";

type QuestionTypeDefinition = {
  name: string;
  section: Section;
};

export const QUESTION_TYPES = {
  kanji_reading: { name: "漢字読み", section: "VOC" },
  orthography: { name: "表記", section: "VOC" },
  word_formation: { name: "語形成", section: "VOC" },
  contextual_definition: { name: "文脈規定", section: "VOC" },
  paraphrase: { name: "言い換え類義", section: "VOC" },
  usage: { name: "用法", section: "VOC" },
  grammar_form: { name: "文法形式の判断", section: "GRA" },
  sentence_composition: { name: "文の組み立て", section: "GRA" },
  text_grammar: { name: "文章の文法", section: "GRA" },
  short_passage: { name: "内容理解（短文）", section: "REA" },
  mid_passage: { name: "内容理解（中文）", section: "REA" },
  long_passage: { name: "内容理解（長文）", section: "REA" },
  integrated_reading: { name: "統合理解", section: "REA" },
  thematic_reading: { name: "主張理解（長文）", section: "REA" },
  information_retrieval: { name: "情報検索", section: "REA" },
  task_listening: { name: "課題理解", section: "LIS" },
  point_listening: { name: "ポイント理解", section: "LIS" },
  summary_listening: { name: "概要理解", section: "LIS" },
  verbal_expression: { name: "発話表現", section: "LIS" },
  quick_response: { name: "即時応答", section: "LIS" },
  integrated_listening: { name: "統合理解", section: "LIS" },
} as const satisfies Record<string, QuestionTypeDefinition>;

export type QuestionType = keyof typeof QUESTION_TYPES;

export function parseQuestionType(value: string): QuestionType | null {
  return Object.hasOwn(QUESTION_TYPES, value) ? (value as QuestionType) : null;
}

export function questionTypeAllows(type: QuestionType, level: Level, section: Section): boolean {
  return QUESTION_TYPES[type].section === section && blueprintCount(level, type) > 0;
}
