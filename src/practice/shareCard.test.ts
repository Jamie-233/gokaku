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
});
