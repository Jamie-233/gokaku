import type { Level, Section } from "../../src/domain/jlpt.ts";
import type { Content, MockEntry, Passage, Question } from "../../src/content/model.ts";

export function question(fields: Partial<Question> & { id: string }): Question {
  const [levelPart, section] = fields.id.split("-") as [string, Section];
  return {
    level: levelPart.toLowerCase() as Level,
    section,
    questionType: "kanji_reading",
    group: null,
    stem: "{駅|えき}までの[[距離]]を{調|しら}べた。",
    choices: ["きょり", "きより", "きゅうり", "ちょり"],
    answer: 1,
    explanations: { en: "距離 is read きょり. The other readings do not exist.", zh: "距離读作きょり。其他读法不存在。", ja: "距離は「きょり」と読みます。" },
    audioId: null,
    imageId: null,
    isFree: true,
    isActive: true,
    tags: [],
    source: { file: "content", row: 1 },
    ...fields,
  };
}

export function passage(fields: Partial<Passage> & { id: string }): Passage {
  const [levelPart, section] = fields.id.split("-") as [string, Section];
  return {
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

export function mockEntry(mockId: string, questionId: string): MockEntry {
  return { mockId, level: mockId.slice(0, 2) as Level, position: 1, questionId, source: { file: "content", row: 1 } };
}

export function content(fields: Partial<Content>): Content {
  return { questions: [], passages: [], mockEntries: [], ...fields };
}
