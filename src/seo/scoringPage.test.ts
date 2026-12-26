import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, isValidElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createTranslator, type Locale } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { LEVELS } from "@/domain/jlpt";
import { SCORING_SOURCE } from "@/domain/jlptScore";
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

vi.mock("@/server/practiceContent", () => ({
  countQuestions: async () => ({ VOC: 1, GRA: 1, REA: 1, LIS: 1 }),
}));
vi.mock("@/server/mockContent", () => ({ listMocks: async () => [] }));
vi.mock("@/server/studyContent", () => ({ countStudyItems: async () => ({ vocab: 0, grammar: 0 }) }));

const { default: ScoringPage, generateMetadata } = await import("@/app/[locale]/jlpt/scoring/page");
const { default: LevelPage } = await import("@/app/[locale]/jlpt/[level]/page");

function hrefs(node: ReactNode): string[] {
  if (Array.isArray(node)) return node.flatMap(hrefs);
  if (!isValidElement<{ children?: ReactNode; href?: string }>(node)) return [];
  return [...(node.props.href ? [node.props.href] : []), ...hrefs(node.props.children)];
}

describe.each(routing.locales)("%s scoring page", (locale) => {
  const messages = loadMessages(locale);

  async function renderPage() {
    const page = await ScoringPage({ params: Promise.resolve({ locale }) } as never);
    const intl: ComponentProps<typeof NextIntlClientProvider> = { locale, messages, timeZone: "Asia/Tokyo", children: page };
    return renderToStaticMarkup(createElement(NextIntlClientProvider, intl));
  }

  it("renders the answer, the N2 comparison and its listening link on the server before the checker", async () => {
    const html = await renderPage();
    const order = [
      messages.scoring.title,
      messages.scoring.whyTitle,
      messages.scoring.whyAnswer,
      "<table",
      'href="/jlpt/n2/practice/lis"',
      'id="check-n2"',
      "<form",
      'id="rules-title"',
    ].map((fragment) => html.indexOf(fragment));
    expect(order.every((position) => position >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));

    const table = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
    const scores = [...table.matchAll(/data-score="true"[^>]*>(\d+)</g)].map((match) => Number(match[1]));
    expect(scores).toEqual([40, 40, 32, 31, 18, 19, 90, 90]);
    expect(html).toMatch(/<a[^>]*href="\/jlpt\/n2\/practice\/lis"[^>]*data-scoring-practice="true"/);
  });

  it("keeps one FAQPage, the level links, the source and unnamed score inputs", async () => {
    const html = await renderPage();
    expect(html.match(/"FAQPage"/g)).toHaveLength(1);
    expect(html.match(/"BreadcrumbList"/g)).toHaveLength(1);
    expect(html).toContain(messages.faq.scoringSectionalA);
    expect(html).toContain(messages.faq.scoringExpiryA);
    expect(html).toContain('href="https://info.jees-jlpt.jp/faq/results.html"');
    for (const level of LEVELS) expect(html).toContain(`href="/jlpt/${level}"`);
    expect(html).toContain(`href="${SCORING_SOURCE.url}"`);
    expect(html).toMatch(new RegExp(`<label for="score-level"[^>]*>${messages.scoring.level}</label>`));
    const inputs = html.match(/<input[^>]*>/g) ?? [];
    expect(inputs).toHaveLength(3);
    for (const input of inputs) expect(input).not.toContain("name=");
  });

  it("keeps a canonical without level or score", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale }) } as never);
    expect(metadata.alternates?.canonical).toMatch(/\/jlpt\/scoring$/);
  });

  it.each(LEVELS)("%s page links to the checker with its own level", async (level) => {
    const page = await LevelPage({ params: Promise.resolve({ locale, level }) } as never);
    expect(hrefs(page).filter((href) => href.startsWith("/jlpt/scoring"))).toEqual([`/jlpt/scoring#check-${level}`]);
  });
});
