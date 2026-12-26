import { describe, expect, it } from "vitest";
import { content, passage, question } from "../../tests/fixtures/social.ts";
import { captionsMarkdown, cardCaptions, oneLine, practiceUrl, videoCaptions, type Caption } from "./captions.ts";
import { XIAOHONGSHU_FOLLOW } from "./copy.ts";
import { planDaily, type CardQuestion, type VideoQuestion } from "./pick.ts";
import { X_LIMIT, xLength } from "./xLength.ts";

const kanji = question({ id: "N3-VOC-0001" }) as CardQuestion;

const longUsage = question({
  id: "N2-VOC-0100",
  questionType: "usage",
  stem: "[[見合わせる]]",
  choices: [
    "{強風|きょうふう}のため、{電車|でんしゃ}は{現在|げんざい}{運転|うんてん}を見合わせている。この区間は午後まで動かない見込みだと駅員が説明していた。",
    "{駅|えき}の{改札口|かいさつぐち}で{友達|ともだち}と{三時|さんじ}に見合わせることにした。待ち合わせの場所は前と同じにした。",
    "{二|ふた}つの{資料|しりょう}を見合わせて、{違|ちが}うところを{探|さが}した。思ったより時間がかかってしまった。",
    "{出|で}かける{前|まえ}に、{鏡|かがみ}で{自分|じぶん}の{顔|かお}を見合わせた。いつもより少し疲れているように見えた。",
  ],
  explanations: {
    en: "見合わせる means to postpone or suspend, as in 運転を見合わせる. The other sentences need 待ち合わせる, 見比べる and 見る, which describe meeting, comparing and looking.",
    ja: "「見合わせる」は、予定していたことを一時やめるという意味です。ほかの文は「待ち合わせる」「見比べる」「見る」が合います。",
    zh: "見合わせる表示暂停、推迟。",
  },
}) as CardQuestion;

const quickResponse = question({
  id: "N3-LIS-0001",
  questionType: "quick_response",
  group: { id: "N3-LIS-G001", order: 1 },
  stem: "（なし。音声のみ）",
  choices: ["ごめん、ちょっと用事があって。", "うん、行ってきたよ。", "あしたは飲み会だよ。"],
}) as VideoQuestion;

function find(captions: Caption[], platform: Caption["platform"], language: Caption["language"], phase: Caption["phase"]): Caption[] {
  return captions.filter((caption) => caption.platform === platform && caption.language === language && caption.phase === phase);
}

describe("practiceUrl", () => {
  it("links to the level and section practice page with the daily UTM tags", () => {
    expect(practiceUrl("en", kanji, "x")).toBe(
      "https://gokaku.me/jlpt/n3/practice/voc?utm_source=x&utm_medium=social&utm_campaign=daily",
    );
    expect(practiceUrl("ja", kanji, "x")).toBe(
      "https://gokaku.me/ja/jlpt/n3/practice/voc?utm_source=x&utm_medium=social&utm_campaign=daily",
    );
  });
});

describe("xLength", () => {
  it("counts CJK as two, Latin as one and any URL as 23", () => {
    expect(xLength("ab")).toBe(2);
    expect(xLength("漢字")).toBe(4);
    expect(xLength("あ https://gokaku.me/jlpt/n3/practice/voc?utm_source=x")).toBe(2 + 1 + 23);
  });
});

describe("X captions", () => {
  for (const item of [kanji, longUsage]) {
    it(`fit in ${X_LIMIT} characters for ${item.id}`, () => {
      for (const caption of cardCaptions(item).filter((entry) => entry.platform === "x")) {
        expect(xLength(caption.text)).toBeLessThanOrEqual(X_LIMIT);
      }
    });
  }

  it("asks for A to D in the post and gives the answer and practice link only in the reply", () => {
    const captions = cardCaptions(kanji);
    for (const language of ["en", "ja"] as const) {
      const post = find(captions, "x", language, "post").map((caption) => caption.text).join("\n");
      const reply = find(captions, "x", language, "answer")[0].text;
      expect(post).toMatch(/A[^]*B[^]*C[^]*D/);
      expect(post).not.toMatch(/Answer:|正解：|https?:/);
      expect(reply).toContain("A) きょり");
      expect(reply).toContain(practiceUrl(language, kanji, "x"));
    }
  });
});

describe("post captions never reveal the answer", () => {
  it("keeps explanations and answer words out of every post-phase caption", () => {
    const posts = [...cardCaptions(kanji), ...cardCaptions(longUsage), ...videoCaptions(quickResponse)].filter(
      (caption) => caption.phase === "post",
    );
    for (const caption of posts) {
      expect(caption.text).not.toMatch(/Answer:|正解|答案是|Đáp án là/);
      expect(caption.text).not.toContain("is read きょり");
      expect(caption.text).not.toContain("读作");
    }
  });
});

describe("小红书 captions", () => {
  const captions = find(cardCaptions(kanji), "xiaohongshu", "zh", "post");

  it("asks for a follow and never points to a site or to the profile", () => {
    const text = captions.map((caption) => caption.text).join("\n");
    expect(text).not.toMatch(/https?:|gokaku|网址|简介/);
    expect(text).toContain(XIAOHONGSHU_FOLLOW);
  });

  it("ends with five to eight hashtags and keeps the title within 20 characters", () => {
    const body = captions.find((caption) => caption.label === "正文")?.text ?? "";
    const tags = body.split("\n").at(-1)?.match(/#\S+/g) ?? [];
    expect(tags.length).toBeGreaterThanOrEqual(5);
    expect(tags.length).toBeLessThanOrEqual(8);
    const title = captions.find((caption) => caption.label === "标题")?.text ?? "";
    expect([...title].length).toBeLessThanOrEqual(20);
  });
});

describe("short video captions", () => {
  const captions = videoCaptions(quickResponse);

  it("covers TikTok, Shorts and Reels in English, Chinese and Vietnamese", () => {
    for (const platform of ["tiktok", "youtube_shorts", "instagram_reels"] as const) {
      for (const language of ["en", "zh", "vi"] as const) expect(find(captions, platform, language, "post").length).toBeGreaterThan(0);
    }
  });

  it("puts a tagged link only in the Shorts description", () => {
    const withLinks = captions.filter((caption) => /https?:/.test(caption.text));
    expect(withLinks.every((caption) => caption.platform === "youtube_shorts" && caption.label === "Description")).toBe(true);
    expect(withLinks.map((caption) => caption.text).join("\n")).toContain("utm_source=youtube&utm_medium=social&utm_campaign=daily");
  });
});

describe("oneLine", () => {
  it("keeps the first sentence of an explanation without markup", () => {
    expect(oneLine("{距離|きょり}は[[きょり]]と読む。ほかは誤り。")).toBe("距離は【きょり】と読む。");
    expect(oneLine("It means X. Then more.")).toBe("It means X.");
  });

  it("does not end a sentence at a title, an abbreviation or an ellipsis", () => {
    expect(oneLine("Ms. Tanaka is the subject. The rest is extra.")).toBe("Ms. Tanaka is the subject.");
    expect(oneLine("Use 'so ... that' here. Then more.")).toBe("Use 'so ... that' here.");
  });

  it("avoids cutting an English word in half when truncating", () => {
    expect(oneLine("Verb た-form + まま means leaving a state unchanged: slept with the light still online", 82)).toBe(
      "Verb た-form + まま means leaving a state unchanged: slept with the light still…",
    );
  });
});

describe("captionsMarkdown", () => {
  it("lists every asset path and caption block for the day", () => {
    const bank = content({ questions: [kanji, quickResponse], passages: [passage({ id: "N3-LIS-G001" })] });
    const listening = { question: quickResponse, audioKey: "audio/jlpt/n3/listening/N3-LIS-G001.mp3", spokenPrompt: null };
    const markdown = captionsMarkdown(planDaily(bank, "jlpt", "2026-12-07"), { kind: "ready", listening });
    expect(markdown).toContain("n3/xiaohongshu/1-cover.png");
    expect(markdown).toContain("n3/instagram/3-answer.png");
    expect(markdown).toContain("listening/N3-LIS-0001.mp4");
    expect(markdown).toContain("### 小红书（zh）");
    expect(markdown).toContain("### YouTube Shorts（vi）");
  });

  it("gives the Japanese X thread the Japanese question and answer images", () => {
    const markdown = captionsMarkdown(planDaily(content({ questions: [kanji] }), "jlpt", "2026-12-07"), { kind: "skipped", reason: "none" });
    expect(markdown).toContain("X（ja）：Post 1 配 n3/x-ja/2-question.png；几小时后 Reply 配 n3/x-ja/3-answer.png");
    expect(markdown).toContain("X（en）：Post 1 配 n3/instagram/2-question.png；几小时后 Reply 配 n3/instagram/3-answer.png");
  });

  it("says why there is no video when it was skipped", () => {
    const markdown = captionsMarkdown(planDaily(content({ questions: [kanji] }), "jlpt", "2026-12-07"), {
      kind: "skipped",
      reason: "没有一道听力题能放进 20 秒的视频。",
    });
    expect(markdown).toContain("今天不发视频：没有一道听力题能放进 20 秒的视频。");
    expect(markdown).not.toContain(".mp4");
  });
});

describe("hashtags", () => {
  it("use one casing style per language", () => {
    const tags = [...cardCaptions(kanji), ...videoCaptions(quickResponse)]
      .filter((caption) => caption.language === "en" || caption.language === "vi")
      .flatMap((caption) => caption.text.match(/#[A-Za-z]\S*/g) ?? []);
    expect(tags.length).toBeGreaterThan(0);
    for (const tag of tags) expect(tag).toMatch(/^#[A-Z0-9]/);
  });
});

describe("JLPT captions", () => {
  it("keep their wording for a card", () => {
    expect(cardCaptions(kanji).map((caption) => caption.text).join("\n---\n")).toMatchInlineSnapshot(`
      "N3 这个汉字怎么读？
      ---
      每日一题 · JLPT N3 · 漢字読み（汉字读音）

      📌 第 2 张是题目，先自己选，再滑到第 3 张看答案和解析
      ✍️ 评论区留下你的答案：A / B / C / D
      💡 第 4 张是这类题的小技巧

      关注我，每天一题，陪你备考到考试日。

      #日语学习 #JLPT #日语N3 #日语能力考 #每日一题 #日语单词 #日语打卡
      ---
      How do you read this kanji? Daily JLPT N3 question · 漢字読み（Kanji reading）

      Swipe for the question, then the answer and a quick tip.
      Comment A, B, C or D before you check slide 3.

      Free practice questions: link in bio.

      #JLPT #JLPTN3 #LearnJapanese #Japanese #JapaneseLanguage #JapaneseVocabulary #StudyJapanese
      ---
      JLPT N3 · Kanji reading (漢字読み)
      How do you read this kanji?

      駅までの【距離】を調べた。

      A) きょり
      B) きより
      C) きゅうり
      D) ちょり

      Reply A, B, C or D. Answer in the thread.
      #JLPT #JLPTN3 #LearnJapanese
      ---
      A きょり
      B きより
      C きゅうり
      D ちょり
      ---
      Answer: A) きょり
      距離 is read きょり.

      More free JLPT N3 practice: https://gokaku.me/jlpt/n3/practice/voc?utm_source=x&utm_medium=social&utm_campaign=daily
      ---
      JLPT N3・漢字読み
      この漢字、読めますか？

      駅までの【距離】を調べた。

      A) きょり
      B) きより
      C) きゅうり
      D) ちょり

      A〜Dで答えてね。答えはスレッドで。
      #JLPT #日本語能力試験 #JLPTN3
      ---
      正解：A) きょり
      距離は「きょり」と読みます。

      JLPT N3の練習問題（無料）：https://gokaku.me/ja/jlpt/n3/practice/voc?utm_source=x&utm_medium=social&utm_campaign=daily"
    `);
  });
});
