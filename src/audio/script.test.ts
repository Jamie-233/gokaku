import { describe, expect, it } from "vitest";
import { listeningSegments, listeningStyle, speechVoice, phraseSegments, readingSegments, type ScriptResult } from "./script.ts";

function timeline(result: ScriptResult) {
  if (!result.ok) throw new Error(result.message);
  return result.segments.map((segment) => (segment.kind === "speech" ? `${segment.role}:${segment.text}` : segment.seconds));
}

describe("listeningSegments", () => {
  it("paces a dialogue like the official recordings: setup, level line gap, repeated question", () => {
    const transcript = "ナレーター：会社で話しています。\n男：資料、できた？\n女：はい。\nナレーター：女の人は何をしますか。";
    expect(timeline(listeningSegments(transcript, listeningStyle("jlpt", "n3")))).toEqual([
      0.3,
      "narrator:会社で話しています。",
      1.8,
      "male:資料、できた？",
      0.65,
      "female:はい。",
      1.5,
      "narrator:女の人は何をしますか。",
      0.5,
    ]);
  });

  it("uses a longer dialogue gap for lower levels", () => {
    const transcript = "男：おはよう。\n女：おはよう。";
    expect(timeline(listeningSegments(transcript, listeningStyle("jlpt", "n1")))[2]).toBe(0.55);
    expect(timeline(listeningSegments(transcript, listeningStyle("jlpt", "n5")))[2]).toBe(0.85);
  });

  it("reads each choice number in the narrator voice and the choice in the last speaker's voice", () => {
    const transcript = "男：この書類、明日まででいい？\n女：\n1. はい、昨日出しました。\n2. いえ、今日中にお願いします。";
    expect(timeline(listeningSegments(transcript, listeningStyle("jlpt", "n3")))).toEqual([
      0.3,
      "male:この書類、明日まででいい？",
      2,
      "narrator:いち",
      1,
      "female:はい、昨日出しました。",
      2,
      "narrator:に",
      1,
      "female:いえ、今日中にお願いします。",
      0.5,
    ]);
  });

  it("reads furigana base text, drops underline markers and joins spaced Japanese words", () => {
    const result = listeningSegments("先生：{明日|あした}は [[{公園|こうえん}]]で かきます。", listeningStyle("jlpt", "n5"));
    expect(timeline(result)).toContain("male:明日は公園でかきます。");
  });

  it("separates a customer and a shop clerk who would otherwise share the male voice", () => {
    const result = listeningSegments("男：返品できますか。\n店の人：はい、大丈夫です。\n男：よかった。", listeningStyle("jlpt", "n2"));
    expect(timeline(result).filter((item) => typeof item === "string")).toEqual([
      "male:返品できますか。",
      "male2:はい、大丈夫です。",
      "male:よかった。",
    ]);
  });

  it("keeps the registered voice when only one speaker uses it", () => {
    const result = listeningSegments("店の人：いらっしゃいませ。\n娘：これ、ください。", listeningStyle("jlpt", "n2"));
    expect(timeline(result).filter((item) => typeof item === "string")).toEqual(["male:いらっしゃいませ。", "female2:これ、ください。"]);
  });

  it("uses the first female voice when the second is taken and reuses it across turns", () => {
    const result = listeningSegments("女2：行く？\n娘：うん。\n女2：何時に？\n娘：三時に。", listeningStyle("jlpt", "n2"));
    expect(timeline(result).filter((item) => typeof item === "string")).toEqual([
      "female2:行く？",
      "female:うん。",
      "female2:何時に？",
      "female:三時に。",
    ]);
  });

  it("falls back to a third speaker's registered voice when both male voices are taken", () => {
    const result = listeningSegments("男：すみません。\n店の人：はい。\n男2：僕もいいですか。\n店の人：どうぞ。", listeningStyle("jlpt", "n2"));
    expect(timeline(result).filter((item) => typeof item === "string")).toEqual([
      "male:すみません。",
      "male2:はい。",
      "male2:僕もいいですか。",
      "male2:どうぞ。",
    ]);
  });

  it("gives two speakers of the same gender different voices", () => {
    const result = listeningSegments("男1：案が三つあります。\n男2：それなら決まりですね。\n母：高いわね。\n娘：暑いのは苦手。", listeningStyle("jlpt", "n2"));
    expect(timeline(result).filter((item) => typeof item === "string").map((item) => String(item).split(":")[0])).toEqual([
      "male",
      "male2",
      "female",
      "female2",
    ]);
  });

  it("skips illustration notes", () => {
    expect(timeline(listeningSegments("（イラスト：教室）\n男：おはよう。", listeningStyle("jlpt", "n5")))).toEqual([0.3, "male:おはよう。", 0.5]);
  });

  it("rejects unknown speakers and choices without a speaker", () => {
    expect(listeningSegments("店長：いらっしゃい。", listeningStyle("jlpt", "n3"))).toEqual({ ok: false, message: 'line 1: unknown speaker "店長"' });
    expect(listeningSegments("1. はい。", listeningStyle("jlpt", "n3"))).toEqual({ ok: false, message: "line 1: choice before any speaker" });
  });
});

describe("readingSegments", () => {
  it("reads each paragraph in the narrator voice with a pause between paragraphs", () => {
    const body = "{佐藤|さとう}{様|さま}\n\nいつもお{世話|せわ}になっております。\n[[明日]]の会議は中止です。";
    expect(timeline(readingSegments(body))).toEqual([
      0.3,
      "narrator:佐藤様",
      1,
      "narrator:いつもお世話になっております。",
      1,
      "narrator:明日の会議は中止です。",
      0.5,
    ]);
  });

  it("ends a sentence at each full-width space that separates fields in a notice", () => {
    const body = "【A】バス1{日|にち}パス　{料金|りょうきん}：600{円|えん}　{内容|ないよう}：{乗|の}り{放題|ほうだい}。\n※{現金|げんきん}のみ。　{予約|よやく}{不要|ふよう}";
    expect(timeline(readingSegments(body))).toEqual([
      0.3,
      "narrator:【A】バス1日パス。料金：600円。内容：乗り放題。",
      1,
      "narrator:※現金のみ。予約不要",
      0.5,
    ]);
  });

  it("rejects an empty passage", () => {
    expect(readingSegments("\n \n")).toEqual({ ok: false, message: "passage has no text" });
  });
});

describe("phraseSegments", () => {
  it("speaks one phrase in the narrator voice without furigana, spacing or a leading wave dash", () => {
    expect(timeline(phraseSegments("{毎朝|まいあさ}7{時|じ}に パンを {食|た}べます。"))).toEqual([
      0.3,
      "narrator:毎朝7時にパンを食べます。",
      0.5,
    ]);
    expect(timeline(phraseSegments("〜てもいい"))).toEqual([0.3, "narrator:てもいい", 0.5]);
  });

  it("rejects invalid markup", () => {
    expect(phraseSegments("{壊れた")).toEqual({ ok: false, message: "invalid markup" });
  });
});

describe("English listening scripts", () => {
  it("reads TOEIC speakers with accents and announces choices as letters", () => {
    const result = listeningSegments("Narrator: Question one.\nW-GB: Where is the meeting?\n(A) In room three.\nB. At noon.", listeningStyle("toeic", "all"));
    expect(result.ok && result.segments.filter((segment) => segment.kind === "speech")).toEqual([
      { kind: "speech", role: "narrator", text: "Question one." },
      { kind: "speech", role: "female", text: "Where is the meeting?", accent: "GB" },
      { kind: "speech", role: "narrator", text: "A" },
      { kind: "speech", role: "female", text: "In room three.", accent: "GB" },
      { kind: "speech", role: "narrator", text: "B" },
      { kind: "speech", role: "female", text: "At noon.", accent: "GB" },
    ]);
  });

  it("announces Eiken choices as numbers in English", () => {
    const result = listeningSegments("M2: Which one?\n1. The red one.", listeningStyle("eiken", "2"));
    expect(result.ok && result.segments.filter((segment) => segment.kind === "speech")).toEqual([
      { kind: "speech", role: "male2", text: "Which one?" },
      { kind: "speech", role: "narrator", text: "One" },
      { kind: "speech", role: "male2", text: "The red one." },
    ]);
  });

  it("rejects Japanese speaker labels in an English script", () => {
    expect(listeningSegments("男：こんにちは。", listeningStyle("toeic", "all"))).toEqual({ ok: false, message: 'line 1: unknown speaker "男"' });
  });
});

describe("speechVoice", () => {
  it("keeps the Japanese voices and picks the English locale from the accent", () => {
    expect(speechVoice("ja", { role: "male" })).toEqual({ languageCode: "ja-JP", name: "ja-JP-Chirp3-HD-Charon" });
    expect(speechVoice("en", { role: "female" })).toEqual({ languageCode: "en-US", name: "en-US-Chirp3-HD-Aoede" });
    expect(speechVoice("en", { role: "narrator", accent: "AU" })).toEqual({ languageCode: "en-AU", name: "en-AU-Chirp3-HD-Kore" });
  });
});
