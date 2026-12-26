import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createTranslator, type Locale } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { EXAM_DATES } from "@/domain/examDates";
import { EXAM_SCORING, GUIDE_EXAMS } from "@/domain/examScoring";
import { EXAM_IDS, EXAMS } from "@/domain/exams";
import { SCORING_SOURCE } from "@/domain/jlptScore";
import { routing } from "@/i18n/routing";
import { absoluteUrl } from "./site";

vi.mock("next-intl/server", () => ({
  getTranslations: async ({ locale, namespace }: { locale: Locale; namespace: string }) =>
    createTranslator({
      locale,
      namespace,
      messages: JSON.parse(readFileSync(join(process.cwd(), "messages", `${locale}.json`), "utf8")),
    }),
}));

const { GET } = await import("@/app/llms.txt/route");

async function load() {
  const response = await GET();
  const text = await response.text();
  return { response, text, sections: text.split("\n## ") };
}

describe("llms.txt", () => {
  it("is cached plain text without placeholders", async () => {
    const { response, text } = await load();
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("cache-control")).toContain("s-maxage");
    expect(text.startsWith("# gokaku.me\n\n> ")).toBe(true);
    expect(text).not.toMatch(/[{}]|undefined/);
  });

  it.each(EXAM_IDS)("lists %s with its status, scoring and URLs in every language", async (exam) => {
    const { sections } = await load();
    const section = sections.find((part) => part.includes(`/${exam}/scoring`));
    const isOpen = EXAMS[exam].status === "live";
    expect(section?.split("\n")[0]).toMatch(isOpen ? /\(open\)$/ : /\(not open yet\)$/);
    expect(section?.includes("Not open yet.")).toBe(!isOpen);
    expect(section).toMatch(/\n- Scoring: \S/);
    for (const locale of routing.locales) {
      expect(section).toContain(`(${absoluteUrl(locale, `/${exam}/schedule`)})`);
      expect(section).toContain(`(${absoluteUrl(locale, `/${exam}/scoring`)})`);
      expect(section?.includes(`(${absoluteUrl(locale, `/${exam}`)})`)).toBe(isOpen);
    }
  });

  it("states the pass marks in lines that make sense on their own", async () => {
    const { text } = await load();
    expect(text).toContain("N2 90/180");
    expect(text).toContain("Strategy: Questions about 35, Scored 32, Minimum 300 / 1000");
    expect(text).toContain("Grade 2: First stage 1520 / 1950, Second stage 460 / 650");
    expect(text).toContain("Grade 4: First stage 622 / 1000, Second stage None");
    expect(text).not.toMatch(/- (Scoring|Access): (Yes|No|Not on|There)\b/);
  });

  it("links the official source of each scoring and schedule rule", async () => {
    const { text } = await load();
    const linesOf = (label: string) => text.split("\n").filter((line) => line.startsWith(`- Official sources for ${label}: `));
    const [scoring, dates] = [linesOf("scoring"), linesOf("dates")];
    expect(scoring).toHaveLength(EXAM_IDS.length);
    expect(dates).toHaveLength(EXAM_IDS.length);
    expect(scoring.join()).toContain(SCORING_SOURCE.url);
    for (const exam of GUIDE_EXAMS) expect(scoring.join()).toContain(EXAM_SCORING[exam].sources[0].url);
    for (const exam of EXAM_IDS) expect(dates.join()).toContain(EXAM_DATES[exam].sources[0].url);
  });
});
