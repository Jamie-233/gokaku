import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LANGUAGE_CODES, LANGUAGES, pickExplanation } from "./languages";

describe("language registry", () => {
  it.each(LANGUAGE_CODES)("%s has an interface message file", (code) => {
    expect(existsSync(join(process.cwd(), "messages", `${code}.json`))).toBe(true);
  });

  it("uses unique hreflang and Open Graph values", () => {
    const hreflangs = LANGUAGE_CODES.map((code) => LANGUAGES[code].hreflang);
    const openGraph = LANGUAGE_CODES.map((code) => LANGUAGES[code].openGraphLocale);
    expect(new Set(hreflangs).size).toBe(LANGUAGE_CODES.length);
    expect(new Set(openGraph).size).toBe(LANGUAGE_CODES.length);
  });

  it.each(LANGUAGE_CODES)("%s is a code the database accepts", (code) => {
    expect(code).toMatch(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/);
  });
});

describe("pickExplanation", () => {
  it("uses the reader's language when it exists", () => {
    expect(pickExplanation({ vi: "v", en: "e" }, "vi")).toEqual({ language: "vi", text: "v" });
  });

  it("falls back to English, then to any language", () => {
    expect(pickExplanation({ en: "e", zh: "z" }, "vi")).toEqual({ language: "en", text: "e" });
    expect(pickExplanation({ zh: "z" }, "vi")).toEqual({ language: "zh", text: "z" });
  });

  it("returns nothing when no explanation exists", () => {
    expect(pickExplanation({}, "vi")).toBeNull();
  });
});
