import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LANGUAGE_CODES, type LanguageCode } from "./languages";
import { Link } from "./navigation";

function hrefIn(locale: LanguageCode, href: string) {
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale,
    messages: {},
    timeZone: "Asia/Tokyo",
    children: createElement(Link, { href }, "exams"),
  };
  return /href="([^"]*)"/.exec(renderToStaticMarkup(createElement(NextIntlClientProvider, intl)))?.[1];
}

beforeEach(() => {
  vi.stubEnv("__NEXT_MANUAL_TRAILING_SLASH", "true");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Link", () => {
  it.each(LANGUAGE_CODES)("points at a section of the %s home page without a slash before the hash", (locale) => {
    const home = hrefIn(locale, "/");
    expect(hrefIn(locale, "/#exams")).toBe(home === "/" ? "/#exams" : `${home}#exams`);
  });

  it("keeps the address of other pages", () => {
    expect(hrefIn("zh", "/")).toBe("/zh");
    expect(hrefIn("zh", "/?exam=toeic")).toBe("/zh?exam=toeic");
    expect(hrefIn("zh", "/jlpt/scoring#dates")).toBe("/zh/jlpt/scoring#dates");
    expect(hrefIn("en", "/toeic")).toBe("/toeic");
  });
});
