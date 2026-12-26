import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { THEMES, type ThemeId } from "./themes";

type Rgb = readonly [number, number, number];

const CSS = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");

function declarations(block: string): Record<string, string> {
  return Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
}

function blockAfter(marker: string): string {
  const start = CSS.indexOf("{", CSS.indexOf(marker));
  return CSS.slice(start, CSS.indexOf("\n  }", start));
}

const BRAND = declarations(CSS.slice(CSS.indexOf("@theme"), CSS.indexOf("@layer base")));

function linear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function hexToLinear(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [linear(((value >> 16) & 255) / 255), linear(((value >> 8) & 255) / 255), linear((value & 255) / 255)];
}

function oklchToLinear(lightness: number, chroma: number, hue: number): Rgb {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (channel: number) => Math.min(1, Math.max(0, channel));
  return [
    clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

function color(theme: ThemeId, name: string): Rgb {
  const value = { ...BRAND, ...declarations(blockAfter(`html[data-theme="${theme}"] {`)) }[name];
  if (!value) throw new Error(`${name} is missing in ${theme}`);
  const reference = /^var\((--[\w-]+)\)$/.exec(value);
  if (reference) return color(theme, reference[1]);
  if (/^#[\da-f]{6}$/i.test(value)) return hexToLinear(value);
  const oklch = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(value);
  if (oklch) return oklchToLinear(Number(oklch[1]), Number(oklch[2]), Number(oklch[3]));
  throw new Error(`${name} has an unsupported value in ${theme}: ${value}`);
}

function contrast(theme: ThemeId, first: string, second: string): number {
  const luminance = ([red, green, blue]: Rgb) => 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  const [dark, light] = [luminance(color(theme, first)), luminance(color(theme, second))].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

const TEXT_PAIRS = [
  ["--scene-text", "--scene-hero"],
  ["--scene-text", "--scene-paper"],
  ["--scene-text", "--scene-card"],
  ["--scene-text", "--scene-wrong"],
  ["--scene-text", "--scene-right"],
  ["--scene-soft", "--scene-paper"],
  ["--scene-soft", "--scene-card"],
  ["--scene-soft-blue", "--scene-blue"],
  ["--scene-soft-teal", "--scene-teal"],
  ["--scene-on-accent", "--scene-accent"],
  ["--scene-button-text", "--scene-button"],
  ["--scene-card", "--scene-wrong-mark"],
  ["--scene-card", "--scene-right-mark"],
  ["--logo-suffix", "--surface-page"],
] as const;

const FOCUS_BACKGROUNDS = ["--scene-hero", "--scene-paper", "--scene-blue", "--scene-teal", "--scene-card"] as const;

describe.each(THEMES)("%s contrast", (theme) => {
  it.each(TEXT_PAIRS)("keeps %s readable on %s", (text, background) => {
    expect(contrast(theme, text, background)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(FOCUS_BACKGROUNDS)("keeps the focus ring visible on %s", (background) => {
    expect(contrast(theme, "--scene-right-mark", background)).toBeGreaterThanOrEqual(3);
  });
});
