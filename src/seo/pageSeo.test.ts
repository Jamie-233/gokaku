import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isValidElement, type ReactNode } from "react";
import { createTranslator, type Locale } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { LEVELS } from "@/domain/jlpt";
import { LANGUAGES } from "@/i18n/languages";
import { routing } from "@/i18n/routing";
import type { GrammarEntry, VocabEntry } from "@/study/model";
import { DEFINED_TERM_LIMIT, grammarDefinedTermSet, vocabDefinedTermSet } from "./definedTermSet";
import { grammarFaq, jlptOverviewFaq, scheduleFaq, scoringFaq, vocabFaq } from "./jlptFaq";
import { JsonLd } from "./JsonLd";

vi.mock("next-intl/server", () => ({
  setRequestLocale: () => {},
  getTranslations: async ({ locale, namespace }: { locale: Locale; namespace: string }) => {
    const base = JSON.parse(readFileSync(join(process.cwd(), "messages", `${locale}.json`), "utf8"));
    const studyLoop = JSON.parse(
      readFileSync(join(process.cwd(), "messages", "studyLoop", `${locale}.json`), "utf8"),
    );
    return createTranslator({
      locale,
      namespace,
      messages: { ...base, studyLoop },
    });
  },
}));

vi.mock("@/i18n/navigation", () => ({ Link: () => null }));

const { generateMetadata: jlptMetadata } = await import("@/app/[locale]/jlpt/page");
const { generateMetadata: toeicMetadata } = await import("@/app/[locale]/toeic/page");
const { generateMetadata: levelMetadata } = await import("@/app/[locale]/jlpt/[level]/page");
const { generateMetadata: vocabMetadata } = await import("@/app/[locale]/jlpt/[level]/vocab/page");
const { generateMetadata: grammarMetadata } = await import("@/app/[locale]/jlpt/[level]/grammar/page");
const { generateMetadata: scoringMetadata } = await import("@/app/[locale]/jlpt/scoring/page");
const { generateMetadata: scheduleMetadata, default: SchedulePage } = await import(
  "@/app/[locale]/jlpt/schedule/page"
);
const { generateMetadata: diagnosticMetadata } = await import(
  "@/app/[locale]/jlpt/[level]/diagnostic/page"
);

type MetadataLoader = (props: never) => Promise<{ title?: unknown }>;

function pages(locale: string): Array<[string, MetadataLoader, Record<string, string>]> {
  return [
    ["/jlpt", jlptMetadata as MetadataLoader, { locale }],
    ["/toeic", toeicMetadata as MetadataLoader, { locale }],
    ...LEVELS.flatMap((level): Array<[string, MetadataLoader, Record<string, string>]> => [
      [`/jlpt/${level}`, levelMetadata as MetadataLoader, { locale, level }],
      [`/jlpt/${level}/vocab`, vocabMetadata as MetadataLoader, { locale, level }],
      [`/jlpt/${level}/grammar`, grammarMetadata as MetadataLoader, { locale, level }],
    ]),
    ["/jlpt/scoring", scoringMetadata as MetadataLoader, { locale }],
    ["/jlpt/schedule", scheduleMetadata as MetadataLoader, { locale }],
  ];
}

function makeVocabEntries(count: number): VocabEntry[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `N5-WORD-${String(index + 1).padStart(4, "0")}`,
    exam: "jlpt",
    level: "n5",
    word: `単語${index + 1}`,
    reading: `たんご${index + 1}`,
    pitchAccent: null,
    partOfSpeech: "noun",
    meaning: {
      en: `word ${index + 1}`,
      ja: `ことば${index + 1}`,
      zh: `词汇${index + 1}`,
      vi: `từ ${index + 1}`,
    },
    usageNotes: {},
    examples: [],
    audioId: null,
    frequencyTier: "high",
    frequencyRank: index + 1,
    tags: [],
    textbookSlug: null,
    lessonNo: null,
    sortOrder: index + 1,
    isFree: true,
    isActive: true,
  }));
}

function makeGrammarEntries(count: number): GrammarEntry[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `N3-GRAM-${String(index + 1).padStart(4, "0")}`,
    exam: "jlpt",
    level: "n3",
    pattern: `〜たびに${index + 1}`,
    reading: `たびに${index + 1}`,
    connection: "V辞書形 / Nの + たびに",
    meaning: {
      en: `every time ${index + 1}`,
      ja: `〜する時はいつも${index + 1}`,
      zh: `每当${index + 1}`,
      vi: `mỗi khi ${index + 1}`,
    },
    usageNotes: {},
    examples: [],
    frequencyTier: "high",
    tags: [],
    textbookSlug: null,
    lessonNo: null,
    sortOrder: index + 1,
    isFree: true,
    isActive: true,
  }));
}

function absoluteTitle(title: unknown): string {
  return (title as { absolute: string }).absolute;
}

function jsonLdTypes(node: ReactNode): string[] {
  if (Array.isArray(node)) return node.flatMap(jsonLdTypes);
  if (!isValidElement<{ children?: ReactNode; data?: { "@type": string } }>(node)) return [];
  const own = node.type === JsonLd && node.props.data ? [node.props.data["@type"]] : [];
  return [...own, ...jsonLdTypes(node.props.children)];
}

describe.each(routing.locales)("%s page SEO", (locale) => {
  it.each(pages(locale))("%s title ends with the site suffix", async (_path, load, params) => {
    const metadata = await load({ params: Promise.resolve(params) } as never);
    expect(absoluteTitle(metadata.title)).toMatch(/\S · gokaku\.me$/);
  });

  it("schedule page emits no Event JSON-LD", async () => {
    const page = await SchedulePage({ params: Promise.resolve({ locale }) } as never);
    expect(jsonLdTypes(page)).not.toContain("Event");
  });

  it("provides translated JLPT overview, schedule and scoring FAQs with official sources", async () => {
    const [overview, schedule, scoring] = await Promise.all([
      jlptOverviewFaq(locale),
      scheduleFaq(locale),
      scoringFaq(locale),
    ]);
    expect(overview).toHaveLength(2);
    expect(schedule).toHaveLength(2);
    expect(scoring).toHaveLength(5);
    for (const item of [...overview, ...schedule, ...scoring]) {
      expect(item.question.trim().length).toBeGreaterThan(0);
      expect(item.answer.trim().length).toBeGreaterThan(0);
      expect(item.question).not.toMatch(/\{[^}]+\}|faq\./);
      expect(item.answer).not.toMatch(/\{[^}]+\}|faq\./);
      if (locale === "en") expect(item.answer).not.toMatch(/\bbest\b/i);
    }
    for (const item of [...overview, ...schedule, scoring[4]]) {
      expect(item.sources?.length).toBeGreaterThan(0);
      for (const { url } of item.sources ?? []) expect(new URL(url).host).toMatch(/^(info\.jees-jlpt|www\.jlpt)\.jp$/);
    }
  });

  it("vocabFaq returns 4 level-aware items without unresolved placeholders", async () => {
    const n5 = await vocabFaq(locale, "n5");
    const n3 = await vocabFaq(locale, "n3");
    expect(n5).toHaveLength(4);
    expect(n3).toHaveLength(4);
    for (const item of [...n5, ...n3]) {
      expect(item.question.trim().length).toBeGreaterThan(0);
      expect(item.answer.trim().length).toBeGreaterThan(0);
      expect(item.question).not.toMatch(/\{[^}]+\}/);
      expect(item.answer).not.toMatch(/\{[^}]+\}/);
    }
    expect(n5[2].answer).toContain("120");
    expect(n5[2].answer).toContain("38");
    expect(n3[2].answer).toContain("60");
    expect(n3[2].answer).toContain("19");
  });

  it("grammarFaq returns 4 level-aware items without unresolved placeholders", async () => {
    const n5 = await grammarFaq(locale, "n5");
    const n3 = await grammarFaq(locale, "n3");
    expect(n5).toHaveLength(4);
    expect(n3).toHaveLength(4);
    for (const item of [...n5, ...n3]) {
      expect(item.question.trim().length).toBeGreaterThan(0);
      expect(item.answer.trim().length).toBeGreaterThan(0);
      expect(item.question).not.toMatch(/\{[^}]+\}/);
      expect(item.answer).not.toMatch(/\{[^}]+\}/);
    }
    expect(n5[2].answer).toContain("120");
    expect(n5[2].answer).toContain("80");
    expect(n3[2].answer).toContain("60");
    expect(n3[2].answer).toContain("95");
  });

  it("vocabDefinedTermSet builds valid JSON-LD capped at 20 terms", () => {
    const data = vocabDefinedTermSet({
      locale,
      level: "n5",
      name: "JLPT N5 Vocabulary",
      description: "Core N5 vocabulary",
      entries: makeVocabEntries(25),
    });
    expect(data["@type"]).toBe("DefinedTermSet");
    expect(data.name).toBe("JLPT N5 Vocabulary");
    expect(data.description).toBe("Core N5 vocabulary");
    expect(data.url).toContain("/jlpt/n5/vocab");
    expect(data.inLanguage).toBe(LANGUAGES[locale].hreflang);
    expect(data.hasDefinedTerm).toHaveLength(DEFINED_TERM_LIMIT);
    expect(data.hasDefinedTerm[0]).toEqual({
      "@type": "DefinedTerm",
      name: "単語1 (たんご1)",
      description: makeVocabEntries(1)[0].meaning[locale],
    });
  });

  it("grammarDefinedTermSet builds valid JSON-LD capped at 20 terms", () => {
    const data = grammarDefinedTermSet({
      locale,
      level: "n3",
      name: "JLPT N3 Grammar",
      description: "Core N3 grammar",
      entries: makeGrammarEntries(25),
    });
    expect(data["@type"]).toBe("DefinedTermSet");
    expect(data.name).toBe("JLPT N3 Grammar");
    expect(data.description).toBe("Core N3 grammar");
    expect(data.url).toContain("/jlpt/n3/grammar");
    expect(data.inLanguage).toBe(LANGUAGES[locale].hreflang);
    expect(data.hasDefinedTerm).toHaveLength(DEFINED_TERM_LIMIT);
    expect(data.hasDefinedTerm[0]).toEqual({
      "@type": "DefinedTerm",
      name: "〜たびに1",
      description: `V辞書形 / Nの + たびに — ${makeGrammarEntries(1)[0].meaning[locale]}`,
    });
  });
});

describe("Japanese AEO definition phrasing", () => {
  it("uses とは？ phrasing for vocab and grammar AEO headings", () => {
    const ja = JSON.parse(readFileSync(join(process.cwd(), "messages", "ja.json"), "utf8"));
    expect(ja.study.vocabAeoTitle).toContain("とは？");
    expect(ja.study.grammarAeoTitle).toContain("とは？");
  });
});

describe("N2 diagnostic SEO indexing scope", () => {
  it("indexes zh and vi N2 diagnostic with site suffix, and keeps other locales/levels noindex", async () => {
    for (const locale of ["zh", "vi"] as const) {
      const meta = await diagnosticMetadata({
        params: Promise.resolve({ locale, level: "n2" }),
      } as never);
      expect(absoluteTitle(meta.title)).toMatch(/\S · gokaku\.me$/);
      expect(meta.robots).toEqual({ index: true, follow: true });
    }
    for (const [locale, level] of [
      ["en", "n2"],
      ["ja", "n2"],
      ["zh", "n3"],
      ["vi", "n5"],
    ] as const) {
      const meta = await diagnosticMetadata({
        params: Promise.resolve({ locale, level }),
      } as never);
      expect(meta.robots).toEqual({ index: false, follow: false });
    }
  });
});
