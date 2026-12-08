import { describe, expect, it } from "vitest";
import { buildScoreCardSvg } from "./shareCard";

describe("buildScoreCardSvg", () => {
  it("renders a 1200x630 score card with hanko stamp when passed", () => {
    const svg = buildScoreCardSvg({
      eyebrow: "ESTIMATED PASS",
      headline: "JLPT N3 Mock N3-01",
      scoreText: "132 / 180",
      subline: "Pass mark: 95 / 180",
      passed: true,
      details: [
        { label: "Language", value: "44/60" },
        { label: "Reading", value: "46/60" },
        { label: "Listening", value: "42/60" },
      ],
    });
    expect(svg).toContain('viewBox="0 0 1200 630"');
    expect(svg).toContain("合格");
    expect(svg).toContain("132 / 180");
    expect(svg).toContain("gokaku");
  });

  it("omits the pass stamp and escapes special XML characters when not passed", () => {
    const svg = buildScoreCardSvg({
      eyebrow: "PRACTICE",
      headline: "N5 <Vocab & Grammar>",
      scoreText: "6 / 10",
      subline: "Best streak: 3",
      passed: false,
      details: [],
    });
    expect(svg).not.toContain("合格");
    expect(svg).toContain("N5 &lt;Vocab &amp; Grammar&gt;");
  });

  it("expands the eyebrow pill and wraps long multilingual headlines into two lines", () => {
    const longEn = buildScoreCardSvg({
      eyebrow: "HOÀN THÀNH LUYỆN TẬP",
      headline: "Review the ones you missed, then try again",
      scoreText: "7 / 10",
      subline: "70% · Best streak: 4",
      passed: true,
      details: [],
    });
    expect(longEn).toContain("<tspan x=\"92\" dy=\"44\">");
    expect(longEn).toContain('y="336"');
    expect(longEn).toContain('y="388"');
    expect(longEn).not.toContain('width="290"');

    const longJa = buildScoreCardSvg({
      eyebrow: "演習クリア",
      headline: "間違えた問題を復習して、もう一度挑戦しよう",
      scoreText: "5 / 10",
      subline: "50% · 最大連続正解：3",
      passed: false,
      details: [],
    });
    expect(longJa).toContain("<tspan x=\"92\" dy=\"44\">");
    expect(longJa).toContain('width="240"');
  });

  it("wraps and truncates unspaced long words while preserving XML escaping", () => {
    const longToken = "Supercalifragilisticexpialidocious<>&\"'Supercalifragilisticexpialidocious";
    const svg = buildScoreCardSvg({
      eyebrow: "PRACTICE",
      headline: longToken,
      scoreText: "4 / 10",
      subline: "Best streak: 2",
      passed: false,
      details: [],
    });
    expect(svg).toContain('<tspan x="92" dy="44">');
    expect(svg).toContain("…</tspan>");
    expect(svg).toContain("&lt;&gt;");
    expect(svg).toContain("&amp;&quot;&apos;");
    expect(svg).not.toMatch(/<tspan[^>]*>[^<]*[<>][^<]*<\/tspan>/);
  });

  it("truncates overflowing eyebrow, subline and CJK detail card labels", () => {
    const svg = buildScoreCardSvg({
      eyebrow: "ĐÂY LÀ NHÃN RẤT DÀI DÙNG ĐỂ KIỂM TRA TRÀN KHUNG TRONG SVG SCORE CARD",
      headline: "JLPT N3 Mock N3-01",
      scoreText: "90 / 180",
      subline: "Official JLPT pass mark reference line that is intentionally much wider than 648px",
      passed: false,
      details: [
        { label: "语言知识（文字・词汇・语法）", value: "44/60" },
      ],
    });
    expect(svg).toContain('width="560"');
    expect(svg).toMatch(/text-anchor="middle"[^>]*>[^<]+…<\/text>/);
    expect(svg).toMatch(/y="378"[^>]*>[^<]+…<\/text>/);
    expect(svg).toMatch(/y="460"[^>]*>语言知识（文字…<\/text>/);
  });
});
