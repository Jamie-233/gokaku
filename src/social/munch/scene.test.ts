import { describe, expect, it } from "vitest";
import { partFive, question } from "../../../tests/fixtures/social.ts";
import { LANGUAGE_CODES } from "../../i18n/languages.ts";
import { JLPT_MUNCH_TYPES, JLPT_PROFILE } from "../exams/jlpt.ts";
import { TOEIC_PROFILE } from "../exams/toeic.ts";
import { TYPE_LABELS } from "../typeLabels.ts";
import { X_LIMIT, xLength } from "../xLength.ts";
import { CLOSING_LINE } from "../copy.ts";
import { TITLE_LIMIT, XIAOHONGSHU_TITLE_LIMIT, munchCaption, munchPosts } from "./caption.ts";
import { MUNCH_COPY, XIAOHONGSHU_ENDING } from "./copy.ts";
import { MUNCH_EDITIONS, type MunchEdition } from "./editions.ts";
import { MAX_REASON_WIDTH, type MunchQuestion } from "./pick.ts";
import { postText, publishPage } from "./publish.ts";
import { isSolved, munchFrame, munchPage, munchScene } from "./scene.ts";
import { SAMPLE_RATE, munchSound } from "./sound.ts";
import { MAX_MUNCH_SECONDS, longestMunchSeconds, munchTimeline } from "./timeline.ts";

const ENGLISH: MunchEdition = { id: "en", language: "en", showsDomain: true };

const PLAIN: MunchEdition = { id: "zh-plain", language: "zh", showsDomain: false };

const EXPLANATIONS = { en: "Means the moment after.", ja: "直後という意味です。", zh: "表示刚一做完。", vi: "Nghĩa là vừa mới." };

function munchQuestion(fields: Partial<MunchQuestion> = {}): MunchQuestion {
  return {
    ...question({
      id: "N2-GRA-0100",
      stem: "窓を開けた（　）、強い風が吹き込んできた。",
      choices: ["次第", "以上", "末", "とたん"],
      answer: 4,
      explanations: EXPLANATIONS,
    }),
    questionType: "grammar_form",
    ...fields,
  } as MunchQuestion;
}

describe("munchTimeline", () => {
  it("stays within the limit for the longest text that can be chosen", () => {
    const text = "長".repeat(MAX_REASON_WIDTH);
    const longest = munchQuestion({
      stem: "長".repeat(JLPT_PROFILE.munch.maxStemChars),
      explanations: { en: text, ja: text, zh: text, vi: text },
    });
    expect(longestMunchSeconds([longest])).toBeLessThanOrEqual(MAX_MUNCH_SECONDS);
  });

  it("runs through every step in order", () => {
    const { count, eat, refuse, stamp, end, total } = munchTimeline(munchQuestion(), "en");
    const steps = [0, count, eat, refuse, stamp, end, total];
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });
});

describe("munchPage", () => {
  it.each(LANGUAGE_CODES)("writes the frame around the question in %s", (language) => {
    const html = munchPage(munchQuestion(), { id: language, language, showsDomain: true });
    const copy = MUNCH_COPY[language];
    expect(html).toContain(`<html lang="${language}">`);
    for (const text of [copy.hook, copy.question, copy.reveal, copy.refuse, ...CLOSING_LINE[language], JLPT_PROFILE.munch.cta[language](munchQuestion()), copy.note]) {
      expect(html).toContain(text);
    }
    expect(html).toContain(TYPE_LABELS[language].grammar_form);
    expect(html).toContain(EXPLANATIONS[language]);
    for (const choice of ["次第", "以上", "末", "とたん"]) expect(html).toContain(`<div>${choice}</div>`);
  });

  it("escapes text from the bank", () => {
    const html = munchPage(munchQuestion({ explanations: { ...EXPLANATIONS, en: "A < B & C" } }), ENGLISH);
    expect(html).toContain("A &lt; B &amp; C");
  });

  it("fills each blank with its own part of the answer", () => {
    const html = munchPage(munchQuestion({ stem: "好き（　）好き（　）たまらない。", choices: ["が/が", "に/に", "で/を", "は/は"], answer: 3 }), ENGLISH);
    expect([...html.matchAll(/<span class="answer">(.+?)<\/span>/g)].map((match) => match[1])).toEqual(["で", "を"]);
  });
});

describe("the edition without a site address", () => {
  it("does not show, mention or point to the site", () => {
    for (const text of [munchPage(munchQuestion(), PLAIN), ...munchPosts(munchQuestion(), PLAIN).map(postText)]) {
      expect(text).not.toMatch(/gokaku|网址|简介|不用注册/);
      expect(text).toContain(XIAOHONGSHU_ENDING.cta);
    }
    expect(postText(munchPosts(munchQuestion(), PLAIN)[0])).not.toMatch(/https?:/);
  });

  it("is written for Xiaohongshu only, with a title that fits", () => {
    for (const questionType of JLPT_MUNCH_TYPES) {
      const posts = munchPosts(munchQuestion({ questionType }), PLAIN);
      expect(posts.map((post) => post.platform)).toEqual(["xiaohongshu"]);
      expect([...(posts[0].title ?? "")].length).toBeLessThanOrEqual(XIAOHONGSHU_TITLE_LIMIT);
    }
  });
});

describe("munchPosts", () => {
  const longStem = "長".repeat(JLPT_PROFILE.munch.maxStemChars);

  it.each(MUNCH_EDITIONS.filter((edition) => edition.showsDomain))("keeps the X post within the limit in $id", (edition) => {
    for (const questionType of JLPT_MUNCH_TYPES) {
      const post = munchPosts(munchQuestion({ questionType, stem: longStem }), edition).find((item) => item.platform === "x");
      expect(xLength(post?.text ?? "")).toBeLessThanOrEqual(X_LIMIT);
      expect(post?.text).toContain("utm_source=x&");
    }
  });

  it("names the platform in the link where links can be opened", () => {
    const texts = Object.fromEntries(munchPosts(munchQuestion(), ENGLISH).map((post) => [post.platform, post.text]));
    expect(texts.youtube).toContain("utm_source=youtube&");
    expect(texts.facebook).toContain("utm_source=facebook&");
    expect(texts.instagram).not.toContain("https://");
    expect(texts.tiktok).not.toContain("https://");
  });

  it("opens the X composer with the text filled in", () => {
    const post = munchPosts(munchQuestion(), ENGLISH).find((item) => item.platform === "x");
    if (!post) throw new Error("no X post");
    expect(new URL(publishPage(post)).searchParams.get("text")).toBe(post.text);
  });
});

describe("munchFrame", () => {
  it.each([1, 2, 3, 4])("eats the three wrong choices and leaves choice %i", (answer) => {
    const scene = munchScene(munchQuestion({ answer }), "en");
    const tiles = (time: number) =>
      munchFrame(scene, time)
        .filter((paint) => paint.id.startsWith("tile"))
        .map((paint) => paint.opacity);
    expect(tiles(0)).toEqual([1, 1, 1, 1]);
    expect(tiles(scene.timeline.stamp)).toEqual([1, 2, 3, 4].map((number) => (number === answer ? 1 : 0)));
  });

  it("does not show the answer before the stamp", () => {
    const scene = munchScene(munchQuestion(), "en");
    const shown = (time: number, id: string) => munchFrame(scene, time).find((paint) => paint.id === id)?.opacity;
    const before = scene.timeline.stamp - 0.01;
    expect(isSolved(scene, before)).toBe(false);
    expect(["stamp", "reason", "reveal"].map((id) => shown(before, id))).toEqual([0, 0, 0]);
    expect(["stamp", "reason", "reveal"].map((id) => shown(scene.timeline.stamp + 1, id))).toEqual([1, 1, 1]);
  });

  it("only paints elements that are on the page", () => {
    const scene = munchScene(munchQuestion(), "en");
    const html = munchPage(scene.question, ENGLISH);
    for (const { id } of munchFrame(scene, 6)) expect(html).toContain(`id="${id}"`);
  });

  it("never writes an invalid number into the page", () => {
    const scene = munchScene(munchQuestion(), "vi");
    for (let time = 0; time < scene.timeline.total; time += 0.1) {
      expect(JSON.stringify(munchFrame(scene, time))).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
});

describe("munchSound", () => {
  it("lasts exactly as long as the picture", () => {
    const timeline = munchTimeline(munchQuestion(), "en");
    const file = munchSound(timeline, 3);
    expect(file.toString("latin1", 0, 4)).toBe("RIFF");
    expect((file.length - 44) / 2 / SAMPLE_RATE).toBeCloseTo(timeline.total, 3);
  });
});

describe("munchCaption", () => {
  it.each(LANGUAGE_CODES)("fits the title limit for every question type in %s", (language) => {
    for (const questionType of JLPT_MUNCH_TYPES) {
      expect([...munchCaption(munchQuestion({ questionType }), language).title].length).toBeLessThanOrEqual(TITLE_LIMIT);
    }
  });

  it("links to the free check in the reader's language without giving the answer away", () => {
    const { description } = munchCaption(munchQuestion(), "zh");
    expect(description).toContain("https://gokaku.me/zh/jlpt/n2/diagnostic?utm_source=youtube&utm_medium=social&utm_campaign=munch&utm_content=n2-gra-0100");
    expect(description).not.toContain("とたん");
  });

  it("links to the English page without a language prefix", () => {
    expect(munchCaption(munchQuestion(), "en").description).toContain("https://gokaku.me/jlpt/n2/diagnostic?");
  });
});

describe("JLPT posts", () => {
  it("keep their wording", () => {
    const texts = MUNCH_EDITIONS.flatMap((edition) => munchPosts(munchQuestion(), edition).filter((post) => post.platform === "youtube" || post.platform === "xiaohongshu"));
    expect(texts.map((post) => `${post.title}\n${post.text}`).join("\n---\n")).toMatchInlineSnapshot(`
      "JLPT N2 Grammar form | Which one survives?
      Which grammar form fits?
      窓を開けた（　）、強い風が吹き込んできた。

      Free N2 check · No sign-up needed
      https://gokaku.me/jlpt/n2/diagnostic?utm_source=youtube&utm_medium=social&utm_campaign=munch&utm_content=n2-gra-0100

      #JLPT #JLPTN2 #LearnJapanese #StudyJapanese
      ---
      JLPT N2 文法形式 | 残るのはどれ？
      （　）に入る文法は？
      窓を開けた（　）、強い風が吹き込んできた。

      N2の弱点を無料チェック · 登録なしでできます
      https://gokaku.me/ja/jlpt/n2/diagnostic?utm_source=youtube&utm_medium=social&utm_campaign=munch&utm_content=n2-gra-0100

      #JLPT #JLPTN2 #日本語能力試験 #日本語勉強
      ---
      JLPT N2 语法形式 | 哪个会剩下？
      这个语法空，你选哪个？
      窓を開けた（　）、強い風が吹き込んできた。

      免费测 N2 弱点 · 不用注册
      https://gokaku.me/zh/jlpt/n2/diagnostic?utm_source=youtube&utm_medium=social&utm_campaign=munch&utm_content=n2-gra-0100

      #JLPT #JLPTN2 #日语学习 #日语能力考
      ---
      JLPT N2 Dạng ngữ pháp | Đáp án nào còn lại?
      Ngữ pháp nào phù hợp?
      窓を開けた（　）、強い風が吹き込んできた。

      Kiểm tra N2 miễn phí · Không cần đăng ký
      https://gokaku.me/vi/jlpt/n2/diagnostic?utm_source=youtube&utm_medium=social&utm_campaign=munch&utm_content=n2-gra-0100

      #JLPT #JLPTN2 #HocTiengNhat #LuyenThiJLPT
      ---
      N2 这个语法空，你选哪个？
      这个语法空，你选哪个？
      窓を開けた（　）、強い風が吹き込んできた。

      评论区写下你的答案。关注我，每天一题

      #JLPT #JLPTN2 #日语学习 #日语能力考"
    `);
  });
});

describe("TOEIC Part 5", () => {
  const sample = partFive({ id: "TOEIC-REA-0001" });

  it.each(MUNCH_EDITIONS)("shows the part, letters and an English blank in $id", (edition) => {
    const html = munchPage(sample, edition);
    expect(html).toContain("TOEIC Part 5 · ");
    expect(html).not.toContain("JLPT");
    expect(html).not.toContain("_______");
    expect([...html.matchAll(/<span class="number">(.)<\/span>/g)].map((match) => match[1])).toEqual(["A", "B", "C", "D"]);
    expect(html).toContain('id="stem" class="fit wrap" lang="en"');
    expect(html).toContain(sample.explanations[edition.language]);
    expect(html).toContain(edition.showsDomain ? TOEIC_PROFILE.munch.cta[edition.language](sample) : XIAOHONGSHU_ENDING.cta);
  });

  it("links to free Part 5 practice", () => {
    expect(munchCaption(sample, "vi").description).toContain(
      "https://gokaku.me/vi/toeic/practice/part-5?set=10&utm_source=youtube&utm_medium=social&utm_campaign=munch&utm_content=toeic-rea-0001",
    );
  });

  it("keeps titles and X posts within the limits", () => {
    const long = partFive({ id: "TOEIC-REA-0002", stem: `${"a".repeat(TOEIC_PROFILE.munch.maxStemChars - 8)} _______` });
    for (const edition of MUNCH_EDITIONS) {
      for (const post of munchPosts(long, edition)) {
        if (post.platform === "x") expect(xLength(post.text)).toBeLessThanOrEqual(X_LIMIT);
        if (post.platform === "youtube") expect([...(post.title ?? "")].length).toBeLessThanOrEqual(TITLE_LIMIT);
        if (post.platform === "xiaohongshu") expect([...(post.title ?? "")].length).toBeLessThanOrEqual(XIAOHONGSHU_TITLE_LIMIT);
      }
    }
  });
});
