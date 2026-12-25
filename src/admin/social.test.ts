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
  exam: "jlpt",
  label: "JLPT N2",
  tags: { en: ["JLPT", "JLPTN2"], ja: ["JLPT"], zh: ["JLPT"], vi: ["JLPT"] },
  markers: ["1", "2", "3", "4"],
  stem: "[[出発]]の{時間|じかん}を{確認|かくにん}する。",
  choices: ["しゅっぱつ", "しゅつはつ", "でっぱつ", "ではつ"],
  answer: 1,
  explanations: {
    en: "出発 is read しゅっぱつ (departure).",
    zh: "出発读作しゅっぱつ，意思是出发。",
  },
  transcript: null,
};

const english: SocialQuestion = {
  ...sample,
  id: "TOEIC-REA-0001",
  exam: "toeic",
  label: "TOEIC Part 5",
  tags: { en: ["TOEIC", "TOEICPart5"], ja: ["TOEIC"], zh: ["TOEIC"], vi: ["TOEIC"] },
  markers: ["A", "B", "C", "D"],
  stem: "Neither the regional director nor the branch supervisors ------- able to attend the briefing.",
  choices: ["is", "was", "were", "has been"],
  answer: 3,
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

  it("names the exam of the question and uses its answer letters", () => {
    const caption = buildInstagramCaption(english, "en");
    expect(caption).toContain("TOEIC Part 5");
    expect(caption).toContain("↓ Answer: C. were");
    expect(caption).toContain("#TOEICPart5");
    for (const text of [caption, buildYouTubeShortsScript(english, "en"), buildYouTubeSrt(english, "en")]) expect(text).not.toContain("JLPT");
  });

  it("breaks English lines between words", () => {
    const svg = buildInstagramSlideSvg(english, "question", "en");
    const lines = [...svg.matchAll(/font-size="48"[^>]*>([^<]+)</g)].map((match) => match[1]);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(" ")).toBe(english.stem);
  });
});
