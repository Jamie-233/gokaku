import { describe, expect, it } from "vitest";
import { jlptContent, loadContent, type JlptContent, type JlptQuestion } from "../content/model";
import { readWorkingSnapshot } from "../content/snapshotFs";
import { planDaily } from "../social/pick";
import { buildAiMentionDraft, buildDailyQuestionDraft, buildSeoIndexDraft, buildSwappedDailyQuestionDraft } from "./generators";
import { validateTaskCompliance } from "./model";

function sampleQuestion(overrides: Partial<JlptQuestion> & Pick<JlptQuestion, "id" | "level" | "section" | "questionType">): JlptQuestion {
  return {
    exam: "jlpt",
    group: null,
    stem: "毎日[[漢字]]を勉強します。",
    choices: ["かんじ", "かんし", "がんじ", "はんじ"],
    answer: 1,
    explanations: {
      en: "漢字 is read かんじ.",
      ja: "漢字は「かんじ」と読みます。",
      zh: "漢字读作 かんじ。",
    },
    optionNotes: {},
    evidence: [],
    audioId: null,
    imageId: null,
    isFree: true,
    isActive: true,
    tags: [],
    source: { file: "content/jlpt/n3/voc.csv", row: 2 },
    ...overrides,
  };
}

const sampleContent: JlptContent = {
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
  it("generates compliant multi-platform blocks for the day's question", () => {
    const draft = buildDailyQuestionDraft(sampleContent, "2026-12-08");
    expect(draft.questionId).toMatch(/^N3-VOC-000[12]$/);
    expect(draft.payload.level).toBe("n3");
    expect(draft.payload.blocks.some((block) => block.platform === "x")).toBe(true);
    expect(draft.payload.blocks.some((block) => block.platform === "xiaohongshu")).toBe(true);
    expect(draft.payload.blocks.some((block) => block.platform === "instagram")).toBe(true);
    expect(draft.payload.blocks.some((block) => block.platform === "youtube_shorts" && block.label.includes("N3-LIS-0001"))).toBe(
      true,
    );

    const issues = validateTaskCompliance({
      kind: "daily_question",
      platforms: ["x", "xiaohongshu", "instagram", "youtube_shorts"],
      payload: draft.payload,
    });
    expect(issues).toEqual([]);
  });

  it("picks the same question pnpm social:daily renders for that date and rotates through N5 to N3", async () => {
    const content = jlptContent(loadContent(await readWorkingSnapshot(process.cwd())).content);
    const dates = ["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2027-03-01", "2027-07-05"];
    const levels = new Set<string>();
    for (const date of dates) {
      const draft = buildDailyQuestionDraft(content, date);
      const cliCard = planDaily(content, date).cards.find((card) => card.level === draft.payload.level);
      expect(draft.questionId).not.toBeNull();
      expect(draft.questionId).toBe(cliCard?.id);
      levels.add(draft.payload.level ?? "");
    }
    expect([...levels].sort()).toEqual(["n3", "n4", "n5"]);
  });
});

describe("buildSwappedDailyQuestionDraft", () => {
  it("picks another question of the requested level and returns null when none is left", () => {
    const swapped = buildSwappedDailyQuestionDraft(sampleContent, "2026-12-08", "n3", new Set(["N3-VOC-0001"]));
    expect(swapped?.questionId).toBe("N3-VOC-0002");
    expect(buildSwappedDailyQuestionDraft(sampleContent, "2026-12-08", "n2", new Set())?.questionId).toBe("N2-GRA-0001");
    expect(buildSwappedDailyQuestionDraft(sampleContent, "2026-12-08", "n3", new Set(["N3-VOC-0001", "N3-VOC-0002"]))).toBeNull();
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
