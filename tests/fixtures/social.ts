import type { Level, Section } from "../../src/domain/jlpt.ts";
import type { Content, JlptMockEntry, JlptPassage, JlptQuestion, Question } from "../../src/content/model.ts";

export function question(fields: Partial<JlptQuestion> & { id: string }): JlptQuestion {
  const [levelPart, section] = fields.id.split("-") as [string, Section];
  return {
    exam: "jlpt",
    level: levelPart.toLowerCase() as Level,
    section,
    questionType: "kanji_reading",
    group: null,
    stem: "{駅|えき}までの[[距離]]を{調|しら}べた。",
    choices: ["きょり", "きより", "きゅうり", "ちょり"],
    answer: 1,
    explanations: { en: "距離 is read きょり. The other readings do not exist.", zh: "距離读作きょり。其他读法不存在。", ja: "距離は「きょり」と読みます。" },
    optionNotes: {},
    evidence: [],
    audioId: null,
    imageId: null,
    isFree: true,
    isActive: true,
    tags: [],
    source: { file: "content", row: 1 },
    ...fields,
  };
}

export function passage(fields: Partial<JlptPassage> & { id: string }): JlptPassage {
  const [levelPart, section] = fields.id.split("-") as [string, Section];
  return {
    exam: "jlpt",
    level: levelPart.toLowerCase() as Level,
    section,
    body: null,
    transcript: "女：あした、来られる？\n男：\n1. うん。\n2. 行ったよ。\n3. あしただよ。",
    audioId: fields.id,
    imageId: null,
    isActive: true,
    source: { file: "content", row: 1 },
    ...fields,
  };
}

export function mockEntry(mockId: string, questionId: string): JlptMockEntry {
  return { exam: "jlpt", mockId, level: mockId.slice(0, 2) as Level, position: 1, questionId, source: { file: "content", row: 1 } };
}

export function partFive(fields: Partial<Question> & { id: string }): Question {
  return {
    ...question({ id: "N5-VOC-0001" }),
    exam: "toeic",
    level: "all",
    section: "REA",
    questionType: "toeic_incomplete_sentences",
    stem: "Neither the director nor the supervisors _______ able to attend the briefing.",
    choices: ["is", "was", "were", "has been"],
    answer: 3,
    explanations: {
      en: "The verb agrees with the nearer noun.",
      ja: "動詞は近い方の名詞に一致します。",
      zh: "谓语与较近的名词一致。",
      vi: "Động từ hòa hợp với danh từ gần nhất.",
    },
    ...fields,
  } as Question;
}

export function content(fields: Partial<Content>): Content {
  return { questions: [], passages: [], mockEntries: [], ...fields };
}
