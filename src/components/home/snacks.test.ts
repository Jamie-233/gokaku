import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EXAM_IDS, type ExamId } from "@/domain/exams";
import { EXAM_SNACKS, ExamSnack, INK, LevelSnack, SNACK_COLORS, SNACKS, Snack, SnackTile, type SnackName } from "./snacks";

const names = Object.keys(SNACKS) as SnackName[];
const OUTLINE = "3.8";
const DETAIL_WIDTHS = ["4", "5"];

function shapesOf(markup: string) {
  return [...markup.matchAll(/<(path|circle|ellipse|rect)\b([^>]*)>/g)].map(([, tag, attributes]) => {
    const read = (name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attributes)?.[1] ?? null;
    return { tag, d: read("d"), fill: read("fill"), stroke: read("stroke"), width: read("stroke-width"), join: read("stroke-linejoin") };
  });
}

describe("snack icons", () => {
  it.each(names)("draws %s by the shared rules", (name) => {
    const markup = renderToStaticMarkup(createElement(Snack, { name }));
    const shapes = shapesOf(markup);
    const colors = shapes.flatMap(({ fill, stroke }) => [fill, stroke]).filter((color): color is string => color !== null && color !== "none");
    const palette: string[] = [INK, ...Object.values(SNACK_COLORS)];
    const inkWidths = new Set(shapes.filter(({ stroke }) => stroke === INK).map(({ width }) => width));

    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain("wasure-sticker");
    expect(markup).toContain('viewBox="0 0 120 112"');
    expect(colors.filter((color) => !palette.includes(color))).toEqual([]);
    expect(new Set(shapes.map(({ fill }) => fill).filter((fill) => fill !== null && fill !== "none")).size).toBeLessThanOrEqual(6);
    expect(shapes.every(({ fill }) => fill !== null)).toBe(true);
    expect([...inkWidths].filter((width) => !DETAIL_WIDTHS.includes(width ?? ""))).toEqual([OUTLINE]);
    expect(shapes.filter(({ stroke, join }) => stroke !== null && join !== "round")).toEqual([]);
    expect(shapes.filter(({ tag, d, fill }) => fill === SNACK_COLORS.red && (tag !== "path" || /a/i.test(d ?? "")))).toEqual([]);
  });

  it("gives every registered exam its own snack and tile", () => {
    const picked = EXAM_IDS.map((exam) => EXAM_SNACKS[exam].snack);
    expect(picked.every((snack) => names.includes(snack))).toBe(true);
    expect(new Set(picked).size).toBe(EXAM_IDS.length);
    for (const exam of EXAM_IDS) {
      expect(renderToStaticMarkup(createElement(SnackTile, { exam }))).toContain(`background-color:${EXAM_SNACKS[exam].tile}`);
    }
  });
});

describe("level labels", () => {
  const cases: [ExamId, string][] = [["jlpt", "N2"], ["toeic", "700"], ["toeic", "900"]];

  it.each(cases)("writes a non-selectable level on the %s snacks", (exam, label) => {
    const big = renderToStaticMarkup(createElement(ExamSnack, { exam, label }));
    const small = renderToStaticMarkup(createElement(LevelSnack, { exam, label, index: 0 }));
    for (const markup of [big, small]) {
      expect(markup).toContain('aria-hidden="true"');
      expect(markup).toContain(`>${label}</text>`);
      const textTag = /<text\b([^>]*)>/.exec(markup)?.[1] ?? "";
      expect(textTag).toContain("select-none");
      expect(textTag).toContain("[-webkit-user-select:none]");
      expect(textTag).toContain("[-webkit-touch-callout:none]");
      expect(textTag).toContain("pointer-events-none");
    }
  });

  it("hangs a tag with the level on a snack that has no writing area", () => {
    const markup = renderToStaticMarkup(createElement(ExamSnack, { exam: "eiken", label: "PRE2" }));
    expect(markup).toContain(">PRE2</text>");
    expect(shapesOf(markup).filter(({ tag }) => tag === "rect")).toHaveLength(1);
  });

  it("shows the plain snack for an exam without levels", () => {
    const markup = renderToStaticMarkup(createElement(ExamSnack, { exam: "itpassport", label: "" }));
    expect(markup).not.toContain("<text");
    expect(shapesOf(markup)).toEqual(shapesOf(renderToStaticMarkup(createElement(Snack, { name: "bento" }))));
  });
});
