import { afterEach, describe, expect, it, vi } from "vitest";
import { EXAM_IDS } from "@/domain/exams";
import sitemap from "./sitemap";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sitemap", () => {
  it("lists every public page and local textbook once per locale with English unprefixed", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const entries = await sitemap();
    const urls = entries.map((entry) => entry.url);
    expect(urls).toHaveLength(31 * 4 + 2);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toContain("https://gokaku.me/tokushoho");
    expect(urls).toContain("https://gokaku.me/ja/tokushoho");
    expect(urls).toContain("https://gokaku.me/toeic");
    expect(urls).toContain("https://gokaku.me/ja/toeic");
    expect(urls).toContain("https://gokaku.me/jlpt/n3");
    expect(urls).toContain("https://gokaku.me/jlpt/n3/vocab");
    expect(urls).toContain("https://gokaku.me/jlpt/n3/grammar");
    expect(urls).toContain("https://gokaku.me/jlpt/textbooks");
    expect(urls).toContain("https://gokaku.me/jlpt/textbooks/minna-1");
    expect(urls).toContain("https://gokaku.me/ja/jlpt/textbooks/minna-1");
    expect(urls).toContain("https://gokaku.me/jlpt/textbooks/minna-2");
    expect(urls).toContain("https://gokaku.me/jlpt/textbooks/jlpt-core");
    expect(urls).toContain("https://gokaku.me/jlpt/schedule");
    expect(urls).toContain("https://gokaku.me/ja/jlpt/schedule");
    for (const exam of EXAM_IDS) {
      for (const prefix of ["", "/ja", "/zh", "/vi"]) expect(urls).toContain(`https://gokaku.me${prefix}/${exam}/scoring`);
    }
    expect(urls).not.toContain("https://gokaku.me/itpassport");
    expect(urls).not.toContain("https://gokaku.me/eiken");
    expect(urls).toContain("https://gokaku.me/zh/jlpt/n2/diagnostic");
    expect(urls).toContain("https://gokaku.me/vi/jlpt/n2/diagnostic");
    expect(urls).not.toContain("https://gokaku.me/jlpt/n2/diagnostic");
    expect(urls).not.toContain("https://gokaku.me/ja/jlpt/n2/diagnostic");
    expect(urls).toContain("https://gokaku.me/pricing");
    expect(urls).toContain("https://gokaku.me/ja/pricing");
    expect(urls).toContain("https://gokaku.me/zh/jlpt/n3");
    expect(urls).toContain("https://gokaku.me/vi");
    expect(urls.some((url) => url.includes("/en"))).toBe(false);
  });

  it("links each page to its language alternates", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const entries = await sitemap();
    const home = entries.find((entry) => entry.url === "https://gokaku.me/");
    expect(home?.alternates?.languages).toEqual({
      en: "https://gokaku.me/",
      ja: "https://gokaku.me/ja",
      "zh-Hans": "https://gokaku.me/zh",
      vi: "https://gokaku.me/vi",
      "x-default": "https://gokaku.me/",
    });
    const eiken = entries.find((entry) => entry.url === "https://gokaku.me/zh/eiken/scoring");
    expect(eiken?.alternates?.languages).toEqual({
      en: "https://gokaku.me/eiken/scoring",
      ja: "https://gokaku.me/ja/eiken/scoring",
      "zh-Hans": "https://gokaku.me/zh/eiken/scoring",
      vi: "https://gokaku.me/vi/eiken/scoring",
      "x-default": "https://gokaku.me/eiken/scoring",
    });
    const textbook = entries.find((entry) => entry.url === "https://gokaku.me/jlpt/textbooks/minna-1");
    expect(textbook?.alternates?.languages).toEqual({
      en: "https://gokaku.me/jlpt/textbooks/minna-1",
      ja: "https://gokaku.me/ja/jlpt/textbooks/minna-1",
      "zh-Hans": "https://gokaku.me/zh/jlpt/textbooks/minna-1",
      vi: "https://gokaku.me/vi/jlpt/textbooks/minna-1",
      "x-default": "https://gokaku.me/jlpt/textbooks/minna-1",
    });
    const diagZh = entries.find((entry) => entry.url === "https://gokaku.me/zh/jlpt/n2/diagnostic");
    expect(diagZh?.alternates?.languages).toEqual({
      "zh-Hans": "https://gokaku.me/zh/jlpt/n2/diagnostic",
      vi: "https://gokaku.me/vi/jlpt/n2/diagnostic",
      "x-default": "https://gokaku.me/zh/jlpt/n2/diagnostic",
    });
  });
});
