import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, THEMES, THEME_INIT_SCRIPT, THEME_SWATCHES, parseTheme } from "./themes";

describe("theme registry", () => {
  it("parses valid themes and falls back to the default theme", () => {
    for (const theme of THEMES) {
      expect(parseTheme(theme)).toBe(theme);
    }
    expect(parseTheme("unknown")).toBe(DEFAULT_THEME);
    expect(parseTheme(null)).toBe(DEFAULT_THEME);
    expect(parseTheme(123)).toBe(DEFAULT_THEME);
  });

  it("provides swatches for every theme and an inline init script", () => {
    for (const theme of THEMES) {
      expect(THEME_SWATCHES[theme].bg).toMatch(/^#/);
      expect(THEME_INIT_SCRIPT).toContain(theme);
    }
  });
});
