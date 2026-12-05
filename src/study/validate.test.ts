import { describe, expect, it } from "vitest";
import { planStudyImport, validateStudySheets } from "./validate";

describe("validateStudySheets", () => {
  it("parses textbooks, vocab with frequency tiers, and grammar sheets into import steps", () => {
    const result = validateStudySheets(
      [
        {
          name: "教材",
          rows: [
            ["教材代号", "级别范围", "中文名称", "英文名称", "日语名称", "越南语名称", "总课数"],
            ["minna-1", "N5", "大家的日语 初级I 伴学", "Minna Companion 1", "みんなの日本語 初級I 伴走", "Minna Companion 1", "25"],
          ],
        },
        {
          name: "词汇",
          rows: [
            [
              "编号", "级别", "单词", "读音", "声调", "语法符号",
              "中文释义", "英文释义", "越南语释义", "使用语境",
              "例句", "例句中文", "例句英文", "音频文件名", "频率", "词频排名", "教材", "课次", "免费",
            ],
            [
              "N3-WORD-0001", "N3", "思う", "おもう", "②", "動1・他動詞",
              "想念、想着、想到、想起", "to think of, to miss", "nghĩ đến, nhớ đến",
              "接名词或「名词+のこと」的形式，表示为此心有所动。",
              "親が子供を思う気持ちは何にも代えられない。", "父母惦记孩子的这种心情是什么也替代不了的。", "A parent's care for their child is irreplaceable.",
              "N3-WORD-0001.mp3", "高频", "120", "minna-1", "21", "是",
            ],
          ],
        },
        {
          name: "语法",
          rows: [
            [
              "编号", "级别", "语法点", "接续方式",
              "中文释义", "英文释义", "越南语释义", "使用语境",
              "例句", "例句中文", "频率", "免费",
            ],
            [
              "N3-GRAM-0001", "N3", "〜たびに", "動詞辞書形／名詞の＋たびに",
              "每当……就……", "every time, whenever", "mỗi khi",
              "表示每发生一次前项动作，就会重复出现后项结果。",
              "この曲を聴くたびに、学生時代を思い出す。", "每当听到这首歌，就会想起学生时代。", "中频", "是",
            ],
          ],
        },
      ],
      null,
    );

    expect(result.errors).toEqual([]);
    expect(result.bundle.textbooks).toHaveLength(1);
    expect(result.bundle.vocab).toHaveLength(1);
    expect(result.bundle.vocab[0]).toMatchObject({
      id: "N3-WORD-0001",
      frequencyTier: "high",
      frequencyRank: 120,
      audioId: "N3-WORD-0001",
      textbookSlug: "minna-1",
      lessonNo: 21,
      isFree: true,
    });
    expect(result.bundle.grammar[0]).toMatchObject({
      id: "N3-GRAM-0001",
      frequencyTier: "medium",
    });

    const steps = planStudyImport(result.bundle);
    expect(steps.map((s) => s.table)).toEqual(["textbooks", "vocab_entries", "grammar_entries"]);
  });

  it("rejects malformed vocab IDs and missing required translations", () => {
    const result = validateStudySheets(
      [
        {
          name: "vocab",
          rows: [
            ["id", "word", "meaning_en", "meaning_zh", "meaning_vi"],
            ["BAD-ID", "思う", "think", "想", "nghĩ"],
            ["N3-WORD-0002", "走る", "run", "", "chạy"],
          ],
        },
      ],
      "n3",
    );
    expect(result.errors).toHaveLength(2);
  });
});
