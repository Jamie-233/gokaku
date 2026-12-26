import { describe, expect, it } from "vitest";
import { question } from "../../tests/fixtures/social.ts";
import type { JlptCardQuestion } from "./exams/jlpt.ts";
import { tipFor } from "./tips.ts";

function card(fields: Parameters<typeof question>[0]): JlptCardQuestion {
  return question(fields) as JlptCardQuestion;
}

function allText(item: JlptCardQuestion): string {
  return Object.values(tipFor(item)).join("\n");
}

describe("tipFor", () => {
  it("never uses the question's own answer as the word formation example", () => {
    const mu = card({ id: "N2-VOC-0011", questionType: "word_formation", stem: "彼は（　）責任な発言をした。", choices: ["不", "無", "非", "未"], answer: 2 });
    const text = allText(mu);
    expect(text).not.toContain("無責任");
    expect(text).not.toContain("未完成");
    expect(tipFor(mu).en).toContain("再利用");
  });

  it("mentions shared kanji in a paraphrase tip only when a wrong choice shares one", () => {
    const noKanji = card({
      id: "N3-VOC-0032",
      questionType: "paraphrase",
      stem: "{彼|かれ}は[[たびたび]]{授業|じゅぎょう}を{休|やす}む。",
      choices: ["たまに", "一度も", "何度も", "いつか"],
      answer: 3,
    });
    expect(tipFor(noKanji).en).not.toMatch(/kanji|character/);
    expect(tipFor(noKanji).zh).not.toContain("汉字");

    const sharedTrap = card({
      id: "N2-VOC-0025",
      questionType: "paraphrase",
      stem: "この計画には[[欠点]]がある。",
      choices: ["よくないところ", "欠けている点", "新しいところ", "わからないところ"],
      answer: 1,
    });
    expect(tipFor(sharedTrap).en).toContain("trap");
  });

  it("names long vowels and small kana only when the choices differ by them", () => {
    const nearMiss = card({ id: "N3-VOC-0001" });
    expect(tipFor(nearMiss).en).toContain("small っ");

    const distinct = card({ id: "N5-VOC-0008", stem: "[[山]]に のぼりました。", choices: ["さん", "やま", "せん", "かわ"], answer: 2 });
    expect(tipFor(distinct).en).not.toContain("small っ");
  });

  it("speaks of look-alike kanji only when a wrong spelling shares a kanji with the answer", () => {
    const lookAlike = card({ id: "N5-VOC-0016", questionType: "orthography", stem: "[[しんぶん]]を {読|よ}みます。", choices: ["新文", "新聞", "親聞", "新間"], answer: 2 });
    expect(tipFor(lookAlike).en).toContain("look-alike");

    const distinct = card({ id: "N5-VOC-0015", questionType: "orthography", stem: "[[みみ]]が いたいです。", choices: ["耳", "目", "口", "手"], answer: 1 });
    expect(tipFor(distinct).en).not.toContain("look-alike");
  });
});
