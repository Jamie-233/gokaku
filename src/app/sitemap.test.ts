import { describe, expect, it } from "vitest";
import sitemap from "./sitemap";

describe("sitemap", () => {
  it("lists every public page once per locale with Vietnamese unprefixed", () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls).toHaveLength(7 * 3);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toContain("https://gokaku.me/jlpt/n3");
    expect(urls).toContain("https://gokaku.me/zh/jlpt/n3");
    expect(urls).toContain("https://gokaku.me/en");
    expect(urls.some((url) => url.includes("/vi"))).toBe(false);
  });

  it("links each page to its language alternates", () => {
    const home = sitemap().find((entry) => entry.url === "https://gokaku.me/");
    expect(home?.alternates?.languages).toEqual({
      vi: "https://gokaku.me/",
      "zh-Hans": "https://gokaku.me/zh",
      en: "https://gokaku.me/en",
      "x-default": "https://gokaku.me/",
    });
  });
});
