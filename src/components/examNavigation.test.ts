import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EXAM_IDS, type ExamId } from "@/domain/exams";
import { examScheduleHref, examScoringHref } from "@/practice/examContext";
import messages from "../../messages/zh.json";
import { BottomNav } from "./BottomNav";
import { ExamNavLinks } from "./ExamNavLinks";
import { SiteFooter } from "./SiteFooter";

const route = vi.hoisted(() => ({ pathname: "/", remembered: null as ExamId | null }));

vi.mock("@/practice/useActiveExam", async () => {
  const { activeExamOf } = await import("@/practice/examContext");
  return { useActiveExam: () => activeExamOf(route.pathname, route.remembered) };
});

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => route.pathname,
  Link: (props: Record<string, unknown>) => createElement("a", props),
}));

type Navigation = typeof ExamNavLinks | typeof BottomNav | typeof SiteFooter;

function render(Component: Navigation) {
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale: "zh",
    messages,
    timeZone: "Asia/Tokyo",
    children: createElement(Component),
  };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl));
}

function links(Component: Navigation) {
  return [...render(Component).matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
}

function isGuide(href: string) {
  return /\/(schedule|scoring)$/.test(href);
}

function current(Component: Navigation) {
  return [...render(Component).matchAll(/<a [^>]*>/g)]
    .filter(([tag]) => tag.includes('aria-current="page"'))
    .map(([tag]) => /href="([^"]+)"/.exec(tag)?.[1]);
}

function buttons(Component: Navigation) {
  return [...render(Component).matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, content]) => ({
    attrs,
    content,
    text: content.replace(/<svg[\s\S]*?<\/svg>|<[^>]+>/g, "").trim(),
  }));
}

function navLinks(Component: Navigation) {
  const nav = /<nav\b[^>]*>([\s\S]*?)<\/nav>/.exec(render(Component))?.[1] ?? "";
  return [...nav.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
}

function popoverLinks(Component: Navigation, id: string) {
  const pattern = new RegExp(`<div\\b[^>]*id="${id}"[^>]*>([\\s\\S]*?)<\\/div>`);
  const popover = pattern.exec(render(Component))?.[1] ?? "";
  return [...popover.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
}

beforeEach(() => {
  route.pathname = "/";
  route.remembered = null;
});

describe("exam navigation", () => {
  it("does not sell a pass or recommend another exam on TOEIC routes", () => {
    route.pathname = "/toeic";
    const top = links(ExamNavLinks);
    expect(popoverLinks(ExamNavLinks, "exam-menu")).toEqual(["/toeic", "/toeic/stats", "/#exams"]);
    expect(navLinks(ExamNavLinks)).toEqual(["/today", "/toeic/mistakes"]);
    expect(buttons(ExamNavLinks).map(({ text }) => text)).toEqual(["TOEIC"]);
    expect(buttons(ExamNavLinks)[0].attrs).toMatch(/popovertarget="exam-menu"/i);
    expect(buttons(ExamNavLinks)[0].attrs).toContain('data-active="true"');
    const footer = links(SiteFooter);
    expect(footer).toEqual(expect.arrayContaining(["/toeic", "/toeic/schedule", "/toeic/scoring", "/privacy", "/terms", "/tokushoho"]));
    expect([...top, ...footer].some((href) => /^\/(pricing|jlpt)/.test(href))).toBe(false);
    expect(links(BottomNav)).toEqual(["/", "/toeic", "/today", "/toeic/mistakes", "/account"]);
  });

  it("keeps JLPT resources and explicit JLPT pricing links inside the exam menu", () => {
    route.pathname = "/jlpt/n2";
    expect(popoverLinks(ExamNavLinks, "exam-menu")).toEqual(["/jlpt", "/jlpt/stats", "/pricing?exam=jlpt", "/#exams"]);
    expect(navLinks(ExamNavLinks)).toEqual(["/today", "/jlpt/mistakes"]);
    expect(buttons(ExamNavLinks).map(({ text }) => text)).toEqual(["JLPT"]);
    expect(links(BottomNav)).toEqual(["/", "/jlpt", "/today", "/jlpt/mistakes", "/account"]);
    const footer = links(SiteFooter);
    expect(footer).toEqual(expect.arrayContaining(["/jlpt", "/jlpt/schedule", "/jlpt/textbooks", "/jlpt/scoring", "/pricing?exam=jlpt", "/privacy", "/terms"]));
    expect(footer.some((href) => href.startsWith("/toeic"))).toBe(false);
  });

  it("offers exam selection without assuming an exam on a fresh visit", () => {
    expect(buttons(ExamNavLinks)).toEqual([]);
    expect(navLinks(ExamNavLinks)).toEqual(["/#exams", "/today", "/mistakes"]);
    expect(links(ExamNavLinks)).toEqual(["/#exams", "/today", "/mistakes"]);
    expect(links(BottomNav)).toEqual(["/", "/#exams", "/today", "/mistakes", "/account"]);
    const footer = links(SiteFooter);
    expect(footer).toEqual(expect.arrayContaining(["/#exams", "/privacy", "/terms"]));
    expect(footer.filter(isGuide)).toEqual([...EXAM_IDS.map(examScheduleHref), ...EXAM_IDS.map(examScoringHref)]);
    const all = [...links(ExamNavLinks), ...links(BottomNav), ...footer.filter((href) => !isGuide(href))];
    expect(all.some((href) => /^\/(pricing|jlpt|toeic)/.test(href))).toBe(false);
  });

  it("follows the remembered exam on shared pages without selling on the home page", () => {
    route.remembered = "jlpt";
    expect(buttons(ExamNavLinks)).toEqual([]);
    expect(links(ExamNavLinks)).toEqual(["/#exams", "/today", "/jlpt/mistakes"]);
    expect(links(BottomNav)).toEqual(["/", "/jlpt", "/today", "/jlpt/mistakes", "/account"]);
    route.pathname = "/today";
    route.remembered = "toeic";
    expect(buttons(ExamNavLinks).map(({ text }) => text)).toEqual(["TOEIC"]);
    expect(buttons(ExamNavLinks)[0].attrs).not.toContain('data-active="true"');
    expect(popoverLinks(ExamNavLinks, "exam-menu")).toEqual(["/toeic", "/toeic/stats", "/#exams"]);
    expect(navLinks(ExamNavLinks)).toEqual(["/today", "/toeic/mistakes"]);
  });

  it.each(["/itpassport/scoring", "/itpassport/schedule", "/eiken/schedule"])(
    "does not carry the remembered exam onto %s",
    (path) => {
      route.pathname = path;
      route.remembered = "toeic";
      expect(buttons(ExamNavLinks)).toEqual([]);
      expect(navLinks(ExamNavLinks)).toEqual(["/#exams", "/today", "/mistakes"]);
      expect(links(ExamNavLinks)).toEqual(["/#exams", "/today", "/mistakes"]);
      expect(links(BottomNav)).toEqual(["/", "/#exams", "/today", "/mistakes", "/account"]);
      const footer = links(SiteFooter);
      expect(footer).not.toContain("/toeic");
      expect(footer.filter(isGuide)).toEqual([...EXAM_IDS.map(examScheduleHref), ...EXAM_IDS.map(examScoringHref)]);
    },
  );

  it.each([
    ["/", "/"],
    ["/today", "/today"],
    ["/jlpt", "/jlpt"],
    ["/jlpt/n2", "/jlpt"],
    ["/jlpt/stats", "/jlpt"],
    ["/toeic/mistakes", "/toeic/mistakes"],
    ["/account", "/account"],
  ])("marks exactly one bottom item as current on %s", (path, href) => {
    route.pathname = path;
    expect(current(BottomNav)).toEqual([href]);
  });

  it("marks the stats link in the exam menu and highlights the exam button", () => {
    route.pathname = "/toeic/stats";
    expect(current(ExamNavLinks)).toEqual(["/toeic/stats"]);
    expect(buttons(ExamNavLinks)[0].attrs).toContain('data-active="true"');
  });

  it("shows an icon and a text label for every item", () => {
    route.pathname = "/jlpt";
    for (const Component of [ExamNavLinks, BottomNav]) {
      for (const [, content] of render(Component).matchAll(/<a [^>]*>(.*?)<\/a>/g)) {
        expect(content).toMatch(/<svg|>10</);
        expect(content.replace(/<svg.*?<\/svg>|<span.*?<\/span>/g, "").trim()).not.toBe("");
      }
    }
    for (const button of buttons(ExamNavLinks)) {
      expect(button.content).toContain("<svg");
      expect(button.text).not.toBe("");
    }
  });

  it.each(["/toeic/practice/part-4", "/jlpt/n2/mock/n2-01", "/jlpt/mistakes/review"])("hides bottom navigation during %s", (path) => {
    route.pathname = path;
    expect(links(BottomNav)).toEqual([]);
  });
});
