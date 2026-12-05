import type { Level, Section } from "../domain/jlpt.ts";

type QuestionTypeDefinition = {
  name: string;
  section: Section;
  levels: readonly Level[];
};

const allLevels = ["n5", "n4", "n3", "n2", "n1"] as const satisfies readonly Level[];

export const QUESTION_TYPES = {
  kanji_reading: { name: "漢字読み", section: "VOC", levels: allLevels },
  orthography: { name: "表記", section: "VOC", levels: ["n5", "n4", "n3", "n2"] },
  word_formation: { name: "語形成", section: "VOC", levels: ["n3", "n2"] },
  contextual_definition: { name: "文脈規定", section: "VOC", levels: allLevels },
  paraphrase: { name: "言い換え類義", section: "VOC", levels: allLevels },
  usage: { name: "用法", section: "VOC", levels: ["n4", "n3", "n2", "n1"] },
  grammar_form: { name: "文法形式の判断", section: "GRA", levels: allLevels },
  sentence_composition: { name: "文の組み立て", section: "GRA", levels: allLevels },
  text_grammar: { name: "文章の文法", section: "GRA", levels: allLevels },
  short_passage: { name: "内容理解（短文）", section: "REA", levels: allLevels },
  mid_passage: { name: "内容理解（中文）", section: "REA", levels: allLevels },
  long_passage: { name: "内容理解（長文）", section: "REA", levels: ["n3", "n2", "n1"] },
  integrated_reading: { name: "統合理解", section: "REA", levels: ["n2", "n1"] },
  thematic_reading: { name: "主張理解（長文）", section: "REA", levels: ["n2", "n1"] },
  information_retrieval: { name: "情報検索", section: "REA", levels: allLevels },
  task_listening: { name: "課題理解", section: "LIS", levels: allLevels },
  point_listening: { name: "ポイント理解", section: "LIS", levels: allLevels },
  summary_listening: { name: "概要理解", section: "LIS", levels: ["n3", "n2", "n1"] },
  verbal_expression: { name: "発話表現", section: "LIS", levels: ["n5", "n4", "n3"] },
  quick_response: { name: "即時応答", section: "LIS", levels: allLevels },
  integrated_listening: { name: "統合理解", section: "LIS", levels: ["n2", "n1"] },
} as const satisfies Record<string, QuestionTypeDefinition>;

export type QuestionType = keyof typeof QUESTION_TYPES;

export function parseQuestionType(value: string): QuestionType | null {
  return Object.hasOwn(QUESTION_TYPES, value) ? (value as QuestionType) : null;
}

export function questionTypeAllows(type: QuestionType, level: Level, section: Section): boolean {
  const definition: QuestionTypeDefinition = QUESTION_TYPES[type];
  return definition.section === section && definition.levels.includes(level);
}
