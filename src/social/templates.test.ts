import { describe, expect, it } from "vitest";
import { question } from "../../tests/fixtures/social.ts";
import { IMAGE_SETS } from "./files.ts";
import type { CardQuestion, DailyListening, VideoQuestion } from "./pick.ts";
import { answerCard, coverCard, questionCard, tipCard, videoFrame } from "./templates.ts";

const brand = { markSvg: "<svg></svg>" };

const kanji = question({ id: "N3-VOC-0001" }) as CardQuestion;

const slides = [coverCard, questionCard, answerCard, tipCard];

describe("image sets", () => {
  it("keep the domain off every 小红书 image and brand them in Chinese", () => {
    for (const render of slides) {
      const html = render(kanji, "2026-12-07", IMAGE_SETS.xiaohongshu, brand);
      expect(html).not.toMatch(/gokaku\.me|gokaku<span/);
      expect(html).toContain("Gokaku · 每日一题");
      expect(html).not.toContain("Daily JLPT");
    }
  });

  it("keep the domain on the other platforms", () => {
    expect(questionCard(kanji, "2026-12-07", IMAGE_SETS.instagram, brand)).toContain('gokaku<span class="me">.me</span>');
    expect(answerCard(kanji, "2026-12-07", IMAGE_SETS["x-ja"], brand)).toContain('gokaku<span class="me">.me</span>');
  });

  it("label the Japanese answer card in Japanese with the Japanese explanation", () => {
    const html = answerCard(kanji, "2026-12-07", IMAGE_SETS["x-ja"], brand);
    expect(html).toContain('<span class="badge" lang="ja">正解</span>');
    expect(html).toContain("<b lang=\"ja\">解説</b>距離は「きょり」と読みます。");
    expect(html).not.toContain(">Answer<");
  });

  it("names the explanation language when it falls back", () => {
    const withoutJapanese = question({ id: "N3-VOC-0002", explanations: { en: "延期 is read えんき." } }) as CardQuestion;
    expect(answerCard(withoutJapanese, "2026-12-07", IMAGE_SETS["x-ja"], brand)).toContain("<b lang=\"ja\">解説 · English</b>");
  });
});

describe("videoFrame", () => {
  const listening: DailyListening = {
    question: question({
      id: "N3-LIS-0001",
      questionType: "quick_response",
      group: { id: "N3-LIS-G001", order: 1 },
      stem: "（なし。音声のみ）",
      choices: ["うん。", "行ったよ。", "あしただよ。"],
    }) as VideoQuestion,
    audioKey: "audio/jlpt/n3/listening/N3-LIS-G001.mp3",
    spokenPrompt: "女：あした、来られる？",
  };

  it("shows the spoken prompt from the listen frame on so muted viewers can play along", () => {
    expect(videoFrame(listening, { kind: "hook" }, brand)).not.toContain("あした、来られる？");
    for (const frame of [{ kind: "listen" }, { kind: "countdown", count: 3 }, { kind: "answer" }] as const) {
      expect(videoFrame(listening, frame, brand)).toContain("女：あした、来られる？");
    }
  });
});
