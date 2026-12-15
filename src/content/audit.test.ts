import path from "node:path";
import { describe, expect, it } from "vitest";
import { auditContent, isAnswerOnlyExplanation, normalizeText, sourceSignals, type AuditCheck } from "./audit.ts";
import { auditItemsCsv, auditSummaryMarkdown, mockMembershipCsv } from "./auditReport.ts";
import { loadContent, type Content, type MockEntry, type Passage, type Question } from "./model.ts";
import { readWorkingSnapshot } from "./snapshotFs.ts";

const FULL = {
  en: "とともに links two changes, so 1 fits. にしては marks a surprise and からには a resolve.",
  ja: "「とともに」は二つの変化が連動することを表すので 1 が正解。",
  zh: "「とともに」表示两个变化同时发生，所以选 1。",
  vi: "「とともに」diễn tả hai thay đổi song song nên chọn 1.",
};

const TEMPLATE = {
  en: "Correct answer: 1 (とともに). JLPT N2 2023.07 · Grammar form.",
  ja: "正解は 1「とともに」です。（JLPT N2 2023.07・文法形式の判断）",
  zh: "正确答案为 1「とともに」。（JLPT N2 2023.07 · 语法形式判断）",
  vi: "Đáp án đúng là 1「とともに」. (JLPT N2 2023.07 · Chọn dạng ngữ pháp)",
};

let row = 1;

function question(id: string, overrides: Partial<Question> = {}): Question {
  const [prefix, section] = id.split("-");
  const exam = prefix === "TOEIC" ? "toeic" : prefix === "ITPASS" ? "itpassport" : "jlpt";
  const level = exam === "jlpt" ? prefix.toLowerCase() : "all";
  row += 1;
  return {
    exam,
    level,
    section,
    questionType: section === "LIS" ? "task_listening" : "grammar_form",
    id,
    group: null,
    stem: `${id} の題文（　）を選ぶ`,
    choices: ["とともに", "にしては", "からには", "ものの"],
    answer: 1,
    explanations: { ...FULL },
    audioId: null,
    imageId: null,
    isFree: true,
    isActive: true,
    tags: [],
    source: { file: `content/${exam}/${level}/${section.toLowerCase()}.csv`, row },
    ...overrides,
  } as Question;
}

function passage(id: string, overrides: Partial<Passage> = {}): Passage {
  const [prefix, section] = id.split("-");
  const exam = prefix === "TOEIC" ? "toeic" : "jlpt";
  return {
    exam,
    level: exam === "jlpt" ? prefix.toLowerCase() : "all",
    section,
    id,
    body: null,
    transcript: null,
    audioId: null,
    imageId: null,
    isActive: true,
    source: { file: `content/${exam}/passages.csv`, row: 2 },
    ...overrides,
  } as Passage;
}

function mock(mockId: string, position: number, questionId: string): MockEntry {
  const exam = mockId.startsWith("toeic") ? "toeic" : "jlpt";
  return { exam, level: exam === "jlpt" ? mockId.slice(0, 2) : "all", mockId, position, questionId, source: { file: "mocks.csv", row: position + 1 } } as MockEntry;
}

function content(questions: Question[], passages: Passage[] = [], mockEntries: MockEntry[] = []): Content {
  return { questions, passages, mockEntries };
}

function checksOf(result: ReturnType<typeof auditContent>, id: string): AuditCheck[] {
  return result.items.filter((item) => item.id === id).map((item) => item.check);
}

describe("isAnswerOnlyExplanation", () => {
  it.each(Object.entries(TEMPLATE))("detects the %s answer template with a session citation", (language, text) => {
    expect(isAnswerOnlyExplanation(text, language as keyof typeof TEMPLATE, "とともに")).toBe(true);
  });

  it.each(Object.entries(FULL))("accepts a %s explanation that gives reasons", (language, text) => {
    expect(isAnswerOnlyExplanation(text, language as keyof typeof FULL, "とともに")).toBe(false);
  });

  it("strips an answer choice that contains its own quotes", () => {
    const choice = "弟が「反省したよ」と言って、かばった";
    expect(isAnswerOnlyExplanation(`正解は 3「${choice}」です。（JLPT N2 2021.07・用法）`, "ja", choice)).toBe(true);
    expect(isAnswerOnlyExplanation(`Correct answer: 3 (${choice}). JLPT N2 2021.07 · Word usage.`, "en", choice)).toBe(true);
  });

  it("keeps an answer statement followed by a reason", () => {
    expect(isAnswerOnlyExplanation("正解は 3「につれて」です。気温の変化に合わせて売上が変わるから。", "ja", "につれて")).toBe(false);
    expect(isAnswerOnlyExplanation("Correct answer: 2. The speaker postpones the meeting.", "en", "postpone")).toBe(false);
  });
});

describe("sourceSignals", () => {
  it("reports session tags, source keywords and session citations", () => {
    expect(sourceSignals({ tags: ["2023-07", "N2真题", "文法"], explanations: { en: TEMPLATE.en, zh: TEMPLATE.zh } })).toEqual([
      "tag:session:2023-07",
      "tag:N2真题",
      "explanation_cites_session:en/zh",
    ]);
  });

  it("ignores ordinary tags and explanations", () => {
    expect(sourceSignals({ tags: ["原创", "target:600", "核心"], explanations: FULL })).toEqual([]);
  });
});

describe("normalizeText", () => {
  it("drops markup, width, case and punctuation", () => {
    expect(normalizeText("{仕事|しごと}は [[手間]]、ＡＢ！")).toBe(normalizeText("仕事は手間ab"));
  });
});

describe("auditContent", () => {
  it("audits only active questions of live exams", () => {
    const result = auditContent(
      content([question("N5-GRA-0001"), question("N5-GRA-0002", { isActive: false }), question("ITPASS-STR-0001", { questionType: "itpassport_strategy" } as Partial<Question>)]),
    );
    expect(result.scope.audited).toBe(1);
    expect(result.scope.inactiveExcluded).toBe(1);
    expect(result.scope.comingSoonExcluded).toBe(1);
    expect(result.items).toEqual([]);
  });

  it("separates full templates, template translations and missing languages", () => {
    const result = auditContent(
      content([
        question("N2-GRA-0001", { explanations: { ...TEMPLATE } }),
        question("N2-GRA-0002", { explanations: { ...FULL, ja: TEMPLATE.ja } }),
        question("N2-GRA-0003", { explanations: { en: FULL.en, zh: FULL.zh, vi: FULL.vi } }),
        question("N2-GRA-0004", { explanations: { ja: FULL.ja, zh: FULL.zh, vi: FULL.vi } }),
      ]),
    );
    expect(checksOf(result, "N2-GRA-0001")).toEqual(["source_suspect", "answer_only_explanation"]);
    expect(checksOf(result, "N2-GRA-0002")).toEqual(["source_suspect", "answer_only_translation"]);
    expect(checksOf(result, "N2-GRA-0003")).toEqual(["optional_explanation_missing"]);
    expect(checksOf(result, "N2-GRA-0004")).toEqual(["required_explanation_missing"]);
    expect(result.categoryQuestionCounts).toEqual({ technical: 1, missing_material: 2, needs_verification: 2, teaching_risk: 1 });
  });

  it("flags Part 1 questions without an image on the question or its group", () => {
    const part1 = { questionType: "toeic_photographs" } as Partial<Question>;
    const result = auditContent(
      content(
        [
          question("TOEIC-LIS-0001", { ...part1, group: { id: "TOEIC-LIS-G001", order: 1 } }),
          question("TOEIC-LIS-0002", { ...part1, group: { id: "TOEIC-LIS-G002", order: 1 } }),
          question("TOEIC-LIS-0003", { ...part1, imageId: "TOEIC-LIS-0003", group: { id: "TOEIC-LIS-G003", order: 1 } }),
        ],
        [
          passage("TOEIC-LIS-G001", { body: "Photograph Scene: a desk", transcript: "M-US:\n(A) One.", audioId: "TOEIC-LIS-G001" }),
          passage("TOEIC-LIS-G002", { imageId: "TOEIC-LIS-G002", transcript: "M-US:\n(A) Two.", audioId: "TOEIC-LIS-G002" }),
          passage("TOEIC-LIS-G003", { transcript: "M-US:\n(A) Three.", audioId: "TOEIC-LIS-G003" }),
        ],
      ),
    );
    expect(result.items.map((item) => [item.id, item.check, item.detail])).toEqual([
      ["TOEIC-LIS-0001", "photograph_no_image", "TOEIC-LIS-G001 describes the scene in text"],
    ]);
  });

  it("classifies listening audio sources", () => {
    const result = auditContent(
      content(
        [
          question("N3-LIS-0001", { group: { id: "N3-LIS-G001", order: 1 } }),
          question("N3-LIS-0002", { group: { id: "N3-LIS-G002", order: 1 } }),
          question("N3-LIS-0003", { audioId: "N3-LIS-0003" }),
          question("N3-LIS-0004", { audioId: "N3-LIS-G001" }),
          question("N3-LIS-0005"),
          question("N3-LIS-0006", { group: { id: "N3-LIS-G003", order: 1 } }),
        ],
        [
          passage("N3-LIS-G001", { transcript: "男：はい。", audioId: "N3-LIS-G001" }),
          passage("N3-LIS-G002", { audioId: "N3-LIS-G002" }),
          passage("N3-LIS-G003", { transcript: "女：はい。", audioId: "N3-LIS-G003", isActive: false }),
        ],
      ),
    );
    expect(result.items.map((item) => [item.id, item.check, item.category])).toEqual([
      ["N3-LIS-0002", "listening_no_transcript", "missing_material"],
      ["N3-LIS-0003", "listening_manual_audio", "needs_verification"],
      ["N3-LIS-0005", "listening_no_audio_source", "technical"],
      ["N3-LIS-0006", "group_unavailable", "technical"],
      ["N3-LIS-0006", "listening_no_audio_source", "technical"],
    ]);
  });

  it("finds exact duplicates, shared stems and repeated passages", () => {
    const shared = "[[手間]]";
    const result = auditContent(
      content(
        [
          question("N3-GRA-0001", { stem: "同じ（　）文" }),
          question("N2-GRA-0001", { stem: "{同|おな}じ（　）文", choices: ["からには", "とともに", "ものの", "にしては"], answer: 2 }),
          question("N3-VOC-0001", { stem: shared, choices: ["a", "b", "c", "d"] }),
          question("N2-VOC-0001", { stem: shared, choices: ["e", "f", "g", "h"] }),
          ...["0001", "0002", "0003", "0004"].map((n) => question(`N4-VOC-${n}`, { stem: "正しい使い方を選んでください", choices: [n, "b", "c", "d"] })),
          question("N4-REA-0001", { group: { id: "N4-REA-G001", order: 1 } }),
          question("N4-REA-0002", { group: { id: "N4-REA-G002", order: 1 }, choices: ["w", "x", "y", "z"] }),
        ],
        [passage("N4-REA-G001", { body: "同じ文章です。" }), passage("N4-REA-G002", { body: "同じ 文章です" })],
      ),
    );
    expect(result.items.map((item) => [item.id, item.check, item.detail])).toEqual([
      ["N2-GRA-0001", "duplicate_question", "same stem, choices and passage as N3-GRA-0001"],
      ["N2-VOC-0001", "duplicate_stem", "same stem as N3-VOC-0001"],
      ["N3-GRA-0001", "duplicate_question", "same stem, choices and passage as N2-GRA-0001"],
      ["N3-VOC-0001", "duplicate_stem", "same stem as N2-VOC-0001"],
      ["N4-REA-0001", "duplicate_passage", "N4-REA-G001 has the same text as N4-REA-G002"],
      ["N4-REA-0002", "duplicate_passage", "N4-REA-G002 has the same text as N4-REA-G001"],
    ]);
  });

  it("measures mock overlap with practice and flags reuse across mocks", () => {
    const result = auditContent(
      content(
        [question("N5-GRA-0001"), question("N5-GRA-0002", { isFree: false }), question("N5-GRA-0003", { isActive: false })],
        [],
        [mock("n5-01", 1, "N5-GRA-0001"), mock("n5-02", 1, "N5-GRA-0001"), mock("n5-02", 2, "N5-GRA-0002"), mock("n5-02", 3, "N5-GRA-0003")],
      ),
    );
    expect(checksOf(result, "N5-GRA-0001")).toEqual(["question_in_multiple_mocks"]);
    expect(checksOf(result, "N5-GRA-0003")).toEqual(["mock_question_unavailable"]);
    expect(result.items.find((item) => item.id === "N5-GRA-0001")?.mocks).toEqual(["n5-01", "n5-02"]);
    expect(result.mockOverlap).toEqual([
      { mockId: "n5-01", exam: "jlpt", level: "n5", freeMock: true, questions: 1, inPracticePool: 1, freeInPractice: 1, sharedWithOtherMocks: 1 },
      { mockId: "n5-02", exam: "jlpt", level: "n5", freeMock: false, questions: 3, inPracticePool: 2, freeInPractice: 1, sharedWithOtherMocks: 1 },
    ]);
    expect(mockMembershipCsv(result).split("\n")[4]).toBe("n5-02,3,N5-GRA-0003,false,true");
  });
});

describe("audit on the content fixture", () => {
  it("reads CSV through the content loader and gives the same report every run", async () => {
    const snapshot = await readWorkingSnapshot(path.join(import.meta.dirname, "../../tests/fixtures/content/valid"));
    const { content: loaded, errors } = loadContent(snapshot);
    expect(errors).toEqual([]);
    const first = auditContent(loaded);
    expect(first.scope.audited).toBe(loaded.questions.filter((item) => item.isActive).length);
    expect(auditContent(loadContent(snapshot).content)).toEqual(first);
    expect(auditItemsCsv(first)).toBe(auditItemsCsv(auditContent(loaded)));
  });
});

describe("audit report output", () => {
  it("writes review rows without question text and escapes CSV cells", () => {
    const stem = "秘密の題文、ここは出力しない";
    const result = auditContent(content([question("N2-GRA-0001", { stem, explanations: { ...TEMPLATE }, tags: ["2023-07"] })]));
    const csv = auditItemsCsv(result);
    const summary = auditSummaryMarkdown(result, "working tree");
    expect(csv).not.toContain(stem);
    expect(summary).not.toContain(stem);
    expect(csv.split("\n")[0]).toBe("id,exam,level,section,question_type,file,row,is_free,mocks,category,check,detail");
    expect(csv).toContain("teaching_risk,answer_only_explanation,en/ja/zh/vi of en/ja/zh/vi");
    expect(summary).toContain("审计 1 道");
    expect(summary).toContain("| source_suspect | 待核实 |");
  });
});
