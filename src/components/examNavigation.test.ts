import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "../../messages/zh.json";
import { BottomNav } from "./BottomNav";
import { ExamNavLinks } from "./ExamNavLinks";
import { SiteFooter } from "./SiteFooter";

const route = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => route.pathname,
  Link: (props: Record<string, unknown>) => createElement("a", props),
}));

function links(Component: typeof ExamNavLinks | typeof BottomNav | typeof SiteFooter) {
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale: "zh",
    messages,
    timeZone: "Asia/Tokyo",
    children: createElement(Component),
  };
  const html = renderToStaticMarkup(createElement(NextIntlClientProvider, intl));
  return [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
}

describe("exam navigation", () => {
  it("does not sell a pass or recommend another exam on TOEIC routes", () => {
    route.pathname = "/toeic";
    const top = links(ExamNavLinks);
    expect(top).not.toContain("/pricing");
    expect(top).toContain("/#exams");
    const footer = links(SiteFooter);
    expect(footer).toEqual(expect.arrayContaining(["/toeic", "/privacy", "/terms", "/tokushoho"]));
    expect([...top, ...footer].some((href) => /^\/(pricing|jlpt)/.test(href))).toBe(false);
    expect(links(BottomNav)).toEqual(["/", "/toeic", "/toeic/mistakes", "/toeic/stats", "/account"]);
  });

  it("keeps JLPT resources and explicit JLPT pricing links", () => {
    route.pathname = "/jlpt/n2";
    expect(links(ExamNavLinks)).toContain("/pricing?exam=jlpt");
    const footer = links(SiteFooter);
    expect(footer).toEqual(expect.arrayContaining(["/jlpt", "/jlpt/schedule", "/jlpt/textbooks", "/pricing?exam=jlpt", "/privacy", "/terms"]));
    expect(footer).not.toContain("/toeic");
  });

  it("offers exam selection without assuming an exam on a fresh visit", () => {
    route.pathname = "/";
    expect(links(ExamNavLinks)).toEqual(["#features", "#pricing"]);
    expect(links(BottomNav)).toEqual(["/", "/#exams", "/account"]);
    expect(links(SiteFooter)).toEqual(expect.arrayContaining(["/#exams", "/privacy", "/terms"]));
    const all = [...links(ExamNavLinks), ...links(BottomNav), ...links(SiteFooter)];
    expect(all.some((href) => /^\/(pricing|jlpt|toeic)/.test(href))).toBe(false);
  });

  it.each(["/toeic/practice/part-4", "/jlpt/n2/mock/n2-01", "/jlpt/mistakes/review"])("hides bottom navigation during %s", (path) => {
    route.pathname = path;
    expect(links(BottomNav)).toEqual([]);
  });
});
