import { describe, expect, it } from "vitest";
import { validateContent } from "../content/validate";
import { convertWorkbookToSnapshot } from "./workbook";

describe("convertWorkbookToSnapshot", () => {
  it("converts Chinese 3-sheet workbooks into valid JLPT CSV snapshots including transcripts", () => {
    const result = convertWorkbookToSnapshot(
      [
        {
          name: "文章",
          rows: [
            ["文章编号", "级别", "类型", "正文", "音频文件名", "听力原文"],
            ["N3-REA-G001", "N3", "REA", "短い文章です。", "", ""],
            ["N3-LIS-G001", "N3", "LIS", "", "N3-LIS-G001.mp3", "ナレーター：駅のホームで話しています。"],
          ],
        },
        {
          name: "题目",
          rows: [
            [
              "编号", "级别", "题型", "题干", "选项1", "选项2", "选项3", "选项4", "答案",
              "解析（中文）", "解析（越南语）", "解析（英文）", "免费", "文章编号", "音频文件名",
            ],
            [
              "N3-VOC-0001", "N3", "漢字読み", "[[駅]]で待ちます。", "えき", "みち", "いえ", "まち", "1",
              "駅读作えき。", "駅 đọc là えき.", "駅 is read えき.", "是", "", "",
            ],
            [
              "N3-REA-0001", "N3", "内容理解（短文）", "この文の内容は？", "A", "B", "C", "D", "2",
              "选 B。", "Chọn B.", "Pick B.", "否", "N3-REA-G001", "",
            ],
            [
              "N2-REA-0001", "N2", "統合理解（読解）", "AとBの共通点は？", "A", "B", "C", "D", "1",
              "选 A。", "Chọn A.", "Pick A.", "是", "N2-REA-G001", "",
            ],
          ],
        },
        {
          name: "模拟考试",
          rows: [
            ["第几套", "题序", "题目编号"],
            ["1", "1", "N3-VOC-0001"],
            ["1", "2", "N3-REA-0001"],
          ],
        },
      ],
      null,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.summary).toEqual({ questions: 3, passages: 2, mocks: 2 });

    const validated = validateContent(
      new Map([
        ...result.snapshot,
        ["content/jlpt/n2/passages.csv", "id,body,audio_id,image_id,is_active,transcript\nN2-REA-G001,文章Aと文章B。,,,true,"],
      ]),
      null,
      null,
    );
    expect(validated.errors).toEqual([]);
    expect(validated.content.questions).toHaveLength(3);
    expect(validated.content.questions.find((q) => q.id === "N2-REA-0001")?.questionType).toBe("integrated_reading");
    expect(validated.content.passages.find((p) => p.id === "N3-LIS-G001")?.transcript).toBe("ナレーター：駅のホームで話しています。");
    expect(validated.content.mockEntries).toHaveLength(2);
  });

  it("detects single-sheet workbooks named Sheet1 by header columns and normalizes half-width parentheses", () => {
    const result = convertWorkbookToSnapshot(
      [
        {
          name: "Sheet1",
          rows: [
            ["编号", "题型", "题干", "选项1", "选项2", "选项3", "选项4", "答案", "解析(中文)", "解析(越南语)", "解析(英文)", "免费", "归类"],
            ["N2-VOC-0099", "漢字読み", "[[詳細]]を読む。", "しょうさい", "しょさい", "そうさい", "しょうせい", "1", "读しょうさい。", "Đọc là しょうさい.", "Read しょうさい.", "是", "2023-07,N2真题,ビジネス"],
          ],
        },
      ],
      "n2",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const validated = validateContent(result.snapshot);
    expect(validated.errors).toEqual([]);
    expect(validated.content.questions).toHaveLength(1);
    expect(validated.content.questions[0]?.tags).toEqual(["2023-07", "N2真题", "ビジネス"]);
  });
});
