import { describe, expect, it } from "vitest";
import { LANGUAGE_CHOICE_COOKIE, acceptedLanguages, languageChoiceCookie, languageOfSegment, visitorLanguage } from "./visitorLanguage";

describe("acceptedLanguages", () => {
  it("orders the site languages by quality and keeps the list order for equal quality", () => {
    expect(acceptedLanguages("en;q=0.5, ja;q=0.9, vi")).toEqual(["vi", "ja", "en"]);
    expect(acceptedLanguages("ja,en")).toEqual(["ja", "en"]);
  });

  it("reads regional and script tags and lists each language once", () => {
    expect(acceptedLanguages("zh-Hant-TW,zh-CN;q=0.9,ZH;Q=0.8,en-GB;q=0.7")).toEqual(["zh", "en"]);
  });

  it("skips refused, unknown and malformed entries", () => {
    expect(acceptedLanguages("zh;q=0,fr,*;q=0.5,constructor,vi;q=1.2.3,,ja;q=0.1")).toEqual(["ja"]);
    expect(acceptedLanguages("")).toEqual([]);
    expect(acceptedLanguages(null)).toEqual([]);
  });
});

describe("visitorLanguage", () => {
  it("lets an explicit choice win over the browser", () => {
    expect(visitorLanguage("en", "zh-CN")).toBe("en");
    expect(visitorLanguage("ja", null)).toBe("ja");
  });

  it("falls back to the browser when the choice is missing or invalid", () => {
    for (const chosen of [undefined, "", "fr", "toString"]) expect(visitorLanguage(chosen, "zh-CN,en;q=0.8")).toBe("zh");
  });

  it("prefers Chinese and Vietnamese anywhere in the list, because few people list them without reading them", () => {
    expect(visitorLanguage(undefined, "en-US,en;q=0.9,zh-CN;q=0.8")).toBe("zh");
    expect(visitorLanguage(undefined, "ja,en;q=0.9,vi;q=0.5")).toBe("vi");
  });

  it("otherwise takes the first listed site language", () => {
    expect(visitorLanguage(undefined, "ja,en-US;q=0.9")).toBe("ja");
    expect(visitorLanguage(undefined, "en-US,en;q=0.9,ja;q=0.8")).toBe("en");
    expect(visitorLanguage(undefined, "fr,ja;q=0.5")).toBe("ja");
  });

  it("is English without a usable list", () => {
    for (const header of [null, "", "*", "fr-FR,fr;q=0.9"]) expect(visitorLanguage(undefined, header)).toBe("en");
  });
});

describe("languageOfSegment", () => {
  it("recognises a language prefix in any case", () => {
    expect(languageOfSegment("zh")).toBe("zh");
    expect(languageOfSegment("EN")).toBe("en");
    for (const segment of ["", "jlpt", "zh-CN", "constructor"]) expect(languageOfSegment(segment)).toBeUndefined();
  });
});

describe("languageChoiceCookie", () => {
  it("covers the whole site for a year", () => {
    expect(languageChoiceCookie("vi")).toBe(`${LANGUAGE_CHOICE_COOKIE}=vi; path=/; max-age=31536000; samesite=lax`);
  });
});
