import { describe, expect, it } from "vitest";
import sitemap from "./sitemap";

describe("sitemap", () => {
  it("lists every public page once per locale with English unprefixed", () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls).toHaveLength(23 * 4);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toContain("https://gokaku.me/jlpt/n3");
    expect(urls).toContain("https://gokaku.me/jlpt/n3/vocab");
    expect(urls).toContain("https://gokaku.me/jlpt/n3/grammar");
    expect(urls).toContain("https://gokaku.me/jlpt/textbooks");
    expect(urls).toContain("https://gokaku.me/jlpt/schedule");
    expect(urls).toContain("https://gokaku.me/ja/jlpt/schedule");
    expect(urls).toContain("https://gokaku.me/jlpt/scoring");
    expect(urls).toContain("https://gokaku.me/vi/jlpt/scoring");
    expect(urls).toContain("https://gokaku.me/pricing");
    expect(urls).toContain("https://gokaku.me/ja/pricing");
    expect(urls).toContain("https://gokaku.me/zh/jlpt/n3");
    expect(urls).toContain("https://gokaku.me/vi");
    expect(urls.some((url) => url.includes("/en"))).toBe(false);
  });

  it("links each page to its language alternates", () => {
    const home = sitemap().find((entry) => entry.url === "https://gokaku.me/");
    expect(home?.alternates?.languages).toEqual({
      en: "https://gokaku.me/",
      ja: "https://gokaku.me/ja",
      "zh-Hans": "https://gokaku.me/zh",
      vi: "https://gokaku.me/vi",
      "x-default": "https://gokaku.me/",
    });
  });
});
