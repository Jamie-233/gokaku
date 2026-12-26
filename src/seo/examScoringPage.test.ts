import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createTranslator, type Locale } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { EXAM_SCORING, GUIDE_EXAMS } from "@/domain/examScoring";
import { EXAMS } from "@/domain/exams";
import { orderedExams } from "@/domain/examUi";
import { routing } from "@/i18n/routing";

function loadMessages(locale: Locale) {
  return JSON.parse(readFileSync(join(process.cwd(), "messages", `${locale}.json`), "utf8"));
}

vi.mock("next-intl/server", () => ({
  setRequestLocale: () => {},
  getTranslations: async ({ locale, namespace }: { locale: Locale; namespace: string }) =>
    createTranslator({ locale, namespace, messages: loadMessages(locale) }),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: (props: Record<string, unknown>) => createElement("a", props),
}));

const { default: ExamScoringPage, generateMetadata, generateStaticParams } = await import("@/app/[locale]/[exam]/scoring/page");
const { examScoringFaq, toeicOverviewFaq } = await import("./examScoringFaq");
const { openExamList } = await import("./examList");

function jsonLd(html: string) {
  return [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((match) => JSON.parse(match[1]));
}

const cases = routing.locales.flatMap((locale) => GUIDE_EXAMS.map((exam) => [locale, exam] as const));

describe.each(cases)("%s %s scoring page", (locale, exam) => {
  const messages = loadMessages(locale);
  const props = { params: Promise.resolve({ locale, exam }) } as never;

  async function renderPage() {
    const intl: ComponentProps<typeof NextIntlClientProvider> = {
      locale,
      messages,
      timeZone: "Asia/Tokyo",
      children: await ExamScoringPage(props),
    };
    return renderToStaticMarkup(createElement(NextIntlClientProvider, intl));
  }

  it("answers first, cites the sources and leaves no placeholder", async () => {
    const html = await renderPage();
    const text = html.replace(/<script.*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
    expect(text).not.toMatch(/[{}]|examScoring\./);
    expect(html.indexOf("<table")).toBeGreaterThan(html.indexOf('id="why-title"'));
    for (const { url } of EXAM_SCORING[exam].sources) expect(html).toContain(`href="${url}"`);
  });

  it("emits one FAQPage and a breadcrumb that only links to existing pages", async () => {
    const html = await renderPage();
    const data = jsonLd(html);
    expect(data.map((entry) => entry["@type"]).sort()).toEqual(["BreadcrumbList", "FAQPage"]);
    const faq = data.find((entry) => entry["@type"] === "FAQPage");
    expect(faq.mainEntity).toHaveLength(EXAM_SCORING[exam].faq.length);
    expect(JSON.stringify(faq)).not.toMatch(/\{[a-zA-Z]+\}/);
    const items = await examScoringFaq(locale, exam);
    for (const item of items) {
      expect(item.question.trim().length).toBeGreaterThan(0);
      expect(item.answer.trim().length).toBeGreaterThan(0);
      expect(item.question).not.toMatch(/\{[^}]+\}|examScoring\./);
      expect(item.answer).not.toMatch(/\{[^}]+\}|examScoring\./);
      if (locale === "en") expect(item.answer).not.toMatch(/\bbest\b/i);
      for (const { url } of item.sources ?? []) expect(html).toContain(`href="${url}"`);
    }
    const breadcrumbItems = data.find((entry) => entry["@type"] === "BreadcrumbList").itemListElement;
    expect(breadcrumbItems).toHaveLength(EXAMS[exam].status === "live" ? 3 : 2);
    expect(breadcrumbItems.at(-1).item).toMatch(new RegExp(`/${exam}/scoring$`));
  });

  it("links practice only for open exams", async () => {
    const html = await renderPage();
    const soon = EXAMS[exam].status !== "live";
    expect(html.includes(`href="/${exam}"`)).toBe(!soon);
    expect(html.includes('href="/jlpt"')).toBe(soon);
  });

  it("has a canonical, a site suffix and a description of normal length", async () => {
    const metadata = await generateMetadata(props);
    const { absolute } = metadata.title as { absolute: string };
    expect(metadata.alternates?.canonical).toMatch(new RegExp(`/${exam}/scoring$`));
    expect(absolute).toMatch(/\S · gokaku\.me$/);
    expect(absolute.length).toBeLessThanOrEqual(65);
    expect(metadata.description?.length).toBeLessThanOrEqual(160);
  });
});

describe("exam scoring routes", () => {
  it("prerenders every exam in the scoring data", () => {
    expect(generateStaticParams()).toEqual(GUIDE_EXAMS.map((exam) => ({ exam })));
  });
});

describe.each(routing.locales)("%s open exam list", (locale) => {
  it("lists only open exams in order", async () => {
    const { live } = orderedExams(locale);
    const { itemListElement } = await openExamList(locale);
    expect(itemListElement.map(({ position }) => position)).toEqual(live.map((_, index) => index + 1));
    expect(itemListElement.map(({ url }) => url.split("/").at(-1))).toEqual(live);
  });

  it("names the open exams and the review intervals in the home description", () => {
    const { title, description } = loadMessages(locale).seo.home;
    for (const exam of ["JLPT", "TOEIC"]) expect(title).toContain(exam);
    expect(title).toMatch(/ · gokaku\.me$/);
    expect(description).toMatch(/10.*4.*1.*3.*7/);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it("provides translated TOEIC overview FAQs with official sources", async () => {
    const items = await toeicOverviewFaq(locale);
    expect(items).toHaveLength(1);
    for (const item of items) {
      expect(item.question.trim().length).toBeGreaterThan(0);
      expect(item.answer.trim().length).toBeGreaterThan(0);
      expect(item.question).not.toMatch(/\{[^}]+\}|examScoring\./);
      expect(item.answer).not.toMatch(/\{[^}]+\}|examScoring\./);
      if (locale === "en") expect(item.answer).not.toMatch(/\bbest\b/i);
      expect(item.sources?.length).toBeGreaterThan(0);
    }
  });

  it("states both the March 2027 and April 2027 IT Passport field versions", async () => {
    const [aprilChange] = await examScoringFaq(locale, "itpassport");
    expect(aprilChange.answer).toMatch(/2027/);
    expect(aprilChange.answer).toMatch(/March 2027|2027年3月|2027 年 3 月|3\/2027/);
    expect(aprilChange.answer).toMatch(/April 2027|2027年4月|2027 年 4 月|4\/2027/);
    expect(aprilChange.sources?.map(({ url }) => url)).toContain("https://www.ipa.go.jp/shiken/syllabus/henkou/2026/20261222.html");
  });
});
