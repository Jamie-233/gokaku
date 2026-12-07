import { describe, expect, it } from "vitest";
import type { Content, Question } from "../content/model";
import { buildAiMentionDraft, buildDailyQuestionDraft, buildSeoIndexDraft } from "./generators";
import { validateTaskCompliance } from "./model";

function sampleQuestion(overrides: Partial<Question> & Pick<Question, "id" | "level" | "section" | "questionType">): Question {
  return {
    group: null,
    stem: "毎日[[漢字]]を勉強します。",
    choices: ["かんじ", "かんし", "がんじ", "はんじ"],
    answer: 1,
    explanations: {
      en: "漢字 is read かんじ.",
      ja: "漢字は「かんじ」と読みます。",
      zh: "漢字读作 かんじ。",
    },
    audioId: null,
    imageId: null,
    isFree: true,
    isActive: true,
    tags: [],
    source: { file: "content/jlpt/n3/voc.csv", row: 2 },
    ...overrides,
  };
}

const sampleContent: Content = {
  questions: [
    sampleQuestion({ id: "N3-VOC-0001", level: "n3", section: "VOC", questionType: "kanji_reading" }),
    sampleQuestion({ id: "N3-VOC-0002", level: "n3", section: "VOC", questionType: "contextual_definition", stem: "昨日、友達と（　）話した。" }),
    sampleQuestion({ id: "N2-GRA-0001", level: "n2", section: "GRA", questionType: "grammar_form", stem: "雨が降る（　）、出かけた。" }),
    sampleQuestion({
      id: "N3-LIS-0001",
      level: "n3",
      section: "LIS",
      questionType: "quick_response",
      stem: "",
      choices: ["はい、そうです。", "いいえ、ちがいます。", "ありがとう。"],
      audioId: "N3-LIS-0001",
    }),
  ],
  passages: [],
  mockEntries: [],
};

describe("buildDailyQuestionDraft", () => {
  it("picks an N3 question by default and generates compliant multi-platform blocks", () => {
    const draft = buildDailyQuestionDraft(sampleContent, "2026-12-08");
    expect(draft.questionId).toMatch(/^N3-VOC-000[12]$/);
    expect(draft.payload.level).toBe("n3");
    expect(draft.payload.blocks.some((block) => block.platform === "x")).toBe(true);
    expect(draft.payload.blocks.some((block) => block.platform === "xiaohongshu")).toBe(true);
    expect(draft.payload.blocks.some((block) => block.platform === "instagram")).toBe(true);
    expect(draft.payload.blocks.some((block) => block.platform === "youtube_shorts")).toBe(true);

    const issues = validateTaskCompliance({
      kind: "daily_question",
      platforms: ["x", "xiaohongshu", "instagram", "youtube_shorts"],
      payload: draft.payload,
    });
    expect(issues).toEqual([]);
  });

  it("avoids excluded question IDs and falls back across levels when needed", () => {
    const first = buildDailyQuestionDraft(sampleContent, "2026-12-08");
    expect(first.questionId).not.toBeNull();

    const second = buildDailyQuestionDraft(sampleContent, "2026-12-08", {
      excludeQuestionIds: new Set([first.questionId!]),
    });
    expect(second.questionId).not.toBeNull();
    expect(second.questionId).not.toBe(first.questionId);

    const third = buildDailyQuestionDraft(sampleContent, "2026-12-08", {
      excludeQuestionIds: new Set(["N3-VOC-0001", "N3-VOC-0002"]),
    });
    expect(third.questionId).toBe("N2-GRA-0001");
    expect(third.payload.level).toBe("n2");
  });
});

describe("buildAiMentionDraft", () => {
  it("creates 10 core JLPT prompts for AI mention checks", () => {
    const draft = buildAiMentionDraft("2026-12-09");
    expect(draft.questionId).toBeNull();
    expect(draft.title).toContain("2026-12-09");
    expect(draft.payload.checklist).toHaveLength(10);
    expect(draft.payload.checklist?.every((item) => item.done === false && item.value === "")).toBe(true);
  });
});

describe("buildSeoIndexDraft", () => {
  it("creates structured GSC and Bing SEO index checklist items", () => {
    const draft = buildSeoIndexDraft("2026-12-07");
    expect(draft.questionId).toBeNull();
    expect(draft.title).toContain("2026-12-07");
    const ids = draft.payload.checklist?.map((item) => item.id) ?? [];
    expect(ids).toContain("gsc_indexed");
    expect(ids).toContain("gsc_crawled_not_indexed");
    expect(ids).toContain("noindex_audit");
    expect(ids).toContain("bing_index_status");
  });
});
