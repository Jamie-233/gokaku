import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createTranslator, type Locale } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { EXAM_SCORING, GUIDE_EXAMS } from "@/domain/examScoring";
import { EXAMS } from "@/domain/exams";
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
    const data = jsonLd(await renderPage());
    expect(data.map((entry) => entry["@type"]).sort()).toEqual(["BreadcrumbList", "FAQPage"]);
    const faq = data.find((entry) => entry["@type"] === "FAQPage");
    expect(faq.mainEntity).toHaveLength(4);
    expect(JSON.stringify(faq)).not.toMatch(/\{[a-zA-Z]+\}/);
    const items = data.find((entry) => entry["@type"] === "BreadcrumbList").itemListElement;
    expect(items).toHaveLength(EXAMS[exam].status === "live" ? 3 : 2);
    expect(items.at(-1).item).toMatch(new RegExp(`/${exam}/scoring$`));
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
    const { itemListElement } = await openExamList(locale);
    expect(itemListElement.map(({ position }) => position)).toEqual([1, 2]);
    expect(itemListElement.map(({ url }) => url.split("/").at(-1)).sort()).toEqual(["jlpt", "toeic"]);
  });

  it("names the open exams and the review intervals in the home description", () => {
    const { title, description } = loadMessages(locale).seo.home;
    for (const exam of ["JLPT", "TOEIC"]) expect(title).toContain(exam);
    expect(title).toMatch(/ · gokaku\.me$/);
    expect(description).toMatch(/10.*4.*1.*3.*7/);
    expect(description.length).toBeLessThanOrEqual(160);
  });
});
