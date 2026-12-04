import { describe, expect, it } from "vitest";
import {
  buildInstagramCaption,
  buildInstagramSlideSvg,
  buildYouTubeShortsScript,
  buildYouTubeSrt,
  stripMarkupPlain,
  type SocialQuestion,
} from "./social";

const sample: SocialQuestion = {
  id: "N2-VOC-0001",
  level: "n2",
  section: "VOC",
  questionType: "kanji_reading",
  stem: "[[出発]]の{時間|じかん}を{確認|かくにん}する。",
  choices: ["しゅっぱつ", "しゅつはつ", "でっぱつ", "ではつ"],
  answer: 1,
  explanations: {
    en: "出発 is read しゅっぱつ (departure).",
    zh: "出発读作しゅっぱつ，意思是出发。",
  },
  transcript: null,
};

describe("social content studio generators", () => {
  it("strips furigana and underline markup cleanly", () => {
    expect(stripMarkupPlain(sample.stem)).toBe("出発の時間を確認する。");
  });

  it("builds Instagram captions, Shorts scripts, and valid SRT subtitles", () => {
    const caption = buildInstagramCaption(sample, "en");
    expect(caption).toContain("JLPT N2");
    expect(caption).toContain("1. しゅっぱつ");
    expect(caption).toContain("gokaku.me");

    const script = buildYouTubeShortsScript(sample, "en");
    expect(script).toContain("[00:00 - 00:03 | HOOK]");
    expect(script).toContain("[00:12 - 00:25 | ANSWER & EXPLANATION]");

    const srt = buildYouTubeSrt(sample, "en");
    expect(srt).toContain("00:00:00,000 --> 00:00:03,000");
    expect(srt).toContain("出発の時間を確認する。");
  });

  it("renders valid 1080x1350 SVG slides for question, answer, and CTA", () => {
    for (const slide of ["question", "answer", "cta"] as const) {
      const svg = buildInstagramSlideSvg(sample, slide, "en");
      expect(svg).toContain('viewBox="0 0 1080 1350"');
      expect(svg).toContain("gokaku");
    }
  });
});
