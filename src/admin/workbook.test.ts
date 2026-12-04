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
            ["N3-LIS-G001", "N3", "LIS", "", "N3-LIS-G001.mp3", "駅のホームで話しています。"],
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
    expect(result.summary).toEqual({ questions: 2, passages: 2, mocks: 2 });

    const validated = validateContent(result.snapshot);
    expect(validated.errors).toEqual([]);
    expect(validated.content.questions).toHaveLength(2);
    expect(validated.content.passages.find((p) => p.id === "N3-LIS-G001")?.transcript).toBe("駅のホームで話しています。");
    expect(validated.content.mockEntries).toHaveLength(2);
  });
});
