import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  CloudEdge,
  FlatMonster,
  ForkMonster,
  HungryMonster,
  PeekMonster,
  PlateScore,
  PlateSections,
  PlateTime,
  RetestMonster,
  type RetestStep,
} from "./monsters";
import { ExamSnack, MONSTER_COLORS, SNACK_COLORS } from "./snacks";

const STEPS: readonly RetestStep[] = [0, 1, 2, 3];

const hungry = createElement(HungryMonster, { label: "Ready to eat JLPT N2" }, createElement(ExamSnack, { exam: "jlpt", label: "N2" }));

const drawings = [
  hungry,
  createElement(PeekMonster),
  ...STEPS.map((step) => createElement(RetestMonster, { step })),
  createElement(ForkMonster),
  createElement(FlatMonster),
  createElement(CloudEdge),
  createElement(PlateSections),
  createElement(PlateTime),
  createElement(PlateScore),
].map((element) => renderToStaticMarkup(element));

describe("monsters", () => {
  it("never draws a red circle", () => {
    const reds: string[] = [SNACK_COLORS.red, MONSTER_COLORS.passLine];
    for (const markup of drawings) {
      const rounds = markup.match(/<(circle|ellipse)\b[^>]*>/g) ?? [];
      expect(rounds.filter((round) => reds.some((red) => round.includes(`"${red}"`)))).toEqual([]);
      expect(reds.filter((red) => markup.includes(`fill="${red}"`))).toEqual([]);
    }
  });

  it("hides the drawings from assistive technology and names only the monster that waits for the exam", () => {
    for (const markup of drawings) {
      const exposed = (markup.match(/<svg\b[^>]*>/g) ?? []).filter((svg) => !svg.includes('aria-hidden="true"'));
      expect(exposed).toEqual([]);
      expect(markup.includes('role="img"')).toBe(markup === drawings[0]);
    }
    expect(drawings[0]).toContain('aria-label="Ready to eat JLPT N2"');
  });

  it("keeps clip path ids unique across instances", () => {
    const markup = renderToStaticMarkup(createElement(Fragment, null, hungry, hungry));
    const ids = [...markup.matchAll(/<clipPath id="([^"]+)"/g)].map(([, id]) => id);
    const used = [...markup.matchAll(/clip-path="url\(#([^)]+)\)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(4);
    expect(used).toEqual(ids);
  });

  it("draws a different retest figure for each step in one shared frame", () => {
    const figures = STEPS.map((step) => renderToStaticMarkup(createElement(RetestMonster, { step })));
    expect(new Set(figures).size).toBe(4);
    expect(new Set(figures.map((figure) => /viewBox="([^"]+)"/.exec(figure)?.[1]))).toEqual(new Set(["14 12 212 224"]));
  });

  it("marks every dark-outlined monster and plate with wasure-sticker for dark themes", () => {
    const outlined = [
      hungry,
      createElement(PeekMonster),
      ...STEPS.map((step) => createElement(RetestMonster, { step })),
      createElement(ForkMonster),
      createElement(FlatMonster),
      createElement(PlateSections),
      createElement(PlateTime),
      createElement(PlateScore),
    ].map((element) => renderToStaticMarkup(element));

    for (const markup of outlined) {
      const svgs = markup.match(/<svg\b[^>]*>/g) ?? [];
      expect(svgs.length).toBeGreaterThan(0);
      expect(svgs.every((svg) => svg.includes("wasure-sticker"))).toBe(true);
    }
  });
});
