import { afterEach, describe, expect, it, vi } from "vitest";
import { EXAM_IDS, EXAMS } from "@/domain/exams";
import { LEVELS } from "@/domain/jlpt";
import { routing } from "@/i18n/routing";
import { listTextbookSlugs } from "@/server/studyContent";
import sitemap from "./sitemap";

const STATIC_PUBLIC_PATHS = 5;
const N2_DIAGNOSTIC_LOCALES = 2;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sitemap", () => {
  it("lists every public page and local textbook once per locale with English unprefixed", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const liveExams = EXAM_IDS.filter((exam) => EXAMS[exam].status === "live");
    const upcomingExams = EXAM_IDS.filter((exam) => EXAMS[exam].status !== "live");
    const textbooks = await listTextbookSlugs();
    const standardPathCount =
      STATIC_PUBLIC_PATHS + 1 + LEVELS.length * 3 + textbooks.length + liveExams.length + EXAM_IDS.length * 2;
    const entries = await sitemap();
    const urls = entries.map((entry) => entry.url);
    expect(urls).toHaveLength(standardPathCount * routing.locales.length + N2_DIAGNOSTIC_LOCALES);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toContain("https://gokaku.me/tokushoho");
    expect(urls).toContain("https://gokaku.me/ja/tokushoho");
    for (const exam of liveExams) {
      expect(urls).toContain(`https://gokaku.me/${exam}`);
      expect(urls).toContain(`https://gokaku.me/ja/${exam}`);
    }
    for (const exam of upcomingExams) {
      expect(urls).not.toContain(`https://gokaku.me/${exam}`);
    }
    expect(urls).toContain("https://gokaku.me/jlpt/n3");
    expect(urls).toContain("https://gokaku.me/jlpt/n3/vocab");
    expect(urls).toContain("https://gokaku.me/jlpt/n3/grammar");
    expect(urls).toContain("https://gokaku.me/jlpt/textbooks");
    for (const slug of textbooks) {
      expect(urls).toContain(`https://gokaku.me/jlpt/textbooks/${slug}`);
      expect(urls).toContain(`https://gokaku.me/ja/jlpt/textbooks/${slug}`);
    }
    for (const exam of EXAM_IDS) {
      for (const prefix of routing.locales.map((locale) => (locale === routing.defaultLocale ? "" : `/${locale}`))) {
        expect(urls).toContain(`https://gokaku.me${prefix}/${exam}/schedule`);
        expect(urls).toContain(`https://gokaku.me${prefix}/${exam}/scoring`);
      }
    }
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
