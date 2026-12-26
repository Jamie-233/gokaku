import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createTranslator, type Locale } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXAM_DATES } from "@/domain/examDates";
import { EXAM_IDS, EXAMS, type ExamId } from "@/domain/exams";
import { orderedExams } from "@/domain/examUi";
import { routing } from "@/i18n/routing";

function loadMessages(locale: Locale) {
  return JSON.parse(readFileSync(join(process.cwd(), "messages", `${locale}.json`), "utf8"));
}

function failOnMissingText(error: Error): never {
  throw error;
}

vi.mock("next-intl/server", () => ({
  setRequestLocale: () => {},
  getTranslations: async ({ locale, namespace }: { locale: Locale; namespace: string }) =>
    createTranslator({ locale, namespace, messages: loadMessages(locale), onError: failOnMissingText }),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: (props: Record<string, unknown>) => createElement("a", props),
}));

const examRoute = await import("@/app/[locale]/[exam]/schedule/page");
const jlptRoute = await import("@/app/[locale]/jlpt/schedule/page");
const { scoringFaq } = await import("./jlptFaq");
const { examScoringFaq } = await import("./examScoringFaq");

const TODAY = "2026-12-26T09:00:00+09:00";
const LATER = [
  "2027-01-07T15:00:00+09:00",
  "2027-02-10T09:00:00+09:00",
  "2027-04-10T09:00:00+09:00",
  "2027-07-05T09:00:00+09:00",
  "2029-01-01T09:00:00+09:00",
];

function routeOf(exam: ExamId) {
  return exam === "jlpt" ? jlptRoute : examRoute;
}

function propsOf(locale: Locale, exam: ExamId): never {
  return { params: Promise.resolve({ locale, exam }) } as never;
}

async function renderPage(locale: Locale, exam: ExamId, now = TODAY) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(now));
  const page = (await routeOf(exam).default(propsOf(locale, exam))) as ReactElement<object, (props: object) => Promise<ReactElement>>;
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale,
    messages: loadMessages(locale),
    timeZone: "Asia/Tokyo",
    onError: failOnMissingText,
    children: await page.type(page.props),
  };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl));
}

function textOf(html: string) {
  return html
    .replace(/<script.*?<\/script>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ");
}

function jsonLd(html: string) {
  const entries = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(([, json]) => JSON.parse(json));
  return Object.fromEntries(entries.map((entry) => [entry["@type"], entry]));
}

function practiceLinks(html: string): ExamId[] {
  return EXAM_IDS.filter((exam) => new RegExp(`href="/${exam}(/(?!schedule|scoring)[^"]*)?"`).test(html));
}

afterEach(() => {
  vi.useRealTimers();
});

describe.each(routing.locales.flatMap((locale) => EXAM_IDS.map((exam) => [locale, exam] as const)))("%s %s dates", (locale, exam) => {
  it("answers before the first table and cites every source", async () => {
    const html = await renderPage(locale, exam);
    expect(html.indexOf('id="next-title"')).toBeGreaterThan(-1);
    expect(html.indexOf("<table")).toBeGreaterThan(html.indexOf('id="next-title"'));
    for (const { url } of [...EXAM_DATES[exam].sources, ...EXAM_DATES[exam].faq.flatMap(({ sources }) => sources)]) {
      expect(html).toContain(`href="${url}"`);
    }
  });

  it.each([TODAY, ...LATER])("has no gap in the text at %s", async (now) => {
    const text = textOf(await renderPage(locale, exam, now));
    expect(text).not.toMatch(/[{}]|examSchedule\.|undefined|Invalid|NaN/);
  });

  it("marks up the questions and the path to the page", async () => {
    const html = await renderPage(locale, exam);
    const { FAQPage, BreadcrumbList, ...rest } = jsonLd(html);
    expect(rest).toEqual({});
    expect(FAQPage.mainEntity).toHaveLength(EXAM_DATES[exam].faq.length);
    const visible = textOf(html);
    for (const { name, acceptedAnswer } of FAQPage.mainEntity) {
      expect(visible).toContain(name);
      expect(visible).toContain(acceptedAnswer.text);
    }
    expect(BreadcrumbList.itemListElement).toHaveLength(EXAMS[exam].status === "live" ? 3 : 2);
    expect(BreadcrumbList.itemListElement.at(-1).item).toMatch(new RegExp(`/${exam}/schedule$`));
  });

  it("asks nothing that the scoring page already answers", async () => {
    const { FAQPage } = jsonLd(await renderPage(locale, exam));
    const scoring = exam === "jlpt" ? await scoringFaq(locale) : await examScoringFaq(locale, exam);
    const asked = FAQPage.mainEntity.map(({ name }: { name: string }) => name);
    for (const { question } of scoring) expect(asked).not.toContain(question);
  });

  it("links to practice for this exam only, or for the open exams while it is closed", async () => {
    const expected = EXAMS[exam].status === "live" ? [exam] : orderedExams(locale).live;
    expect(practiceLinks(await renderPage(locale, exam)).toSorted()).toEqual(expected.toSorted());
  });

  it("has a canonical address and a title and description of normal length", async () => {
    const metadata = await routeOf(exam).generateMetadata(propsOf(locale, exam));
    const { absolute } = metadata.title as { absolute: string };
    expect(metadata.alternates?.canonical).toMatch(new RegExp(`/${exam}/schedule$`));
    expect(absolute).toMatch(/\S · gokaku\.me$/);
    expect(absolute.length).toBeLessThanOrEqual(65);
    expect(metadata.description?.length).toBeLessThanOrEqual(160);
  });
});

describe("exam date routes", () => {
  it("prerenders every exam and refreshes each hour", () => {
    expect(examRoute.generateStaticParams()).toEqual(EXAM_IDS.filter((exam) => exam !== "jlpt").map((exam) => ({ exam })));
    expect([examRoute.revalidate, jlptRoute.revalidate]).toEqual([3600, 3600]);
  });
});

describe("dates as readers see them", () => {
  const seen = async (locale: Locale, exam: ExamId, now?: string) => textOf(await renderPage(locale, exam, now)).replaceAll(" ", "");

  it.each<[Locale, string, string]>([
    ["en", "Open until Thu, January 7 at 15:00", "Sign-up is open for the test on Sun, February 14, 2027"],
    ["ja", "受付中（1月7日(木) 15:00まで）", "申込受付中：2027年2月14日(日)の試験"],
    ["zh", "报名中，1月7日（周四）15:00截止", "正在报名：2027年2月14日（周日）的考试"],
    ["vi", "Đang mở, hạn chót lúc 15:00 Thứ 5, 7 tháng 1", "Đang nhận đăng ký cho kỳ thi CN, 14 tháng 2, 2027"],
  ])("shows the open TOEIC sign-up in %s", async (locale, signUp, lead) => {
    const text = await seen(locale, "toeic");
    expect(text).toContain(signUp.replaceAll(" ", ""));
    expect(text).toContain(lead.replaceAll(" ", ""));
  });

  it("switches to the next sign-up on the minute the last one closes", async () => {
    expect(await seen("zh", "toeic", "2027-01-07T14:59:59+09:00")).toContain("正在报名：2027年2月14日（周日）的考试");
    expect(await seen("zh", "toeic", "2027-01-07T15:00:00+09:00")).toContain("正在报名：2027年3月6日（周六）的考试");
  });

  it.each<[Locale, string, string]>([
    ["en", "February 15, 17–21", "January 23, 2028"],
    ["ja", "2月15・17〜21日", "2028年1月23日"],
    ["zh", "2月15、17–21日", "2028年1月23日"],
    ["vi", "15, 17–21 tháng 2", "23 tháng 1, 2028"],
  ])("groups test days and names the year only when it differs in %s", async (locale, days, nextYear) => {
    const text = await seen(locale, "eiken");
    expect(text).toContain(days.replaceAll(" ", ""));
    expect(text).toContain(nextYear.replaceAll(" ", ""));
  });

  it("names the publisher of the July 2027 JLPT date and says that Japan has not announced it", async () => {
    const text = textOf(await renderPage("en", "jlpt"));
    expect(text).toContain("The Japan Foundation, Sydney has published this date.");
    expect(text).toContain("JEES has not announced the test dates or sign-up periods for Japan yet.");
  });
});
