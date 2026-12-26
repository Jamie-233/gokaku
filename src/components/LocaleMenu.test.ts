import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import en from "../../messages/en.json";
import ja from "../../messages/ja.json";
import viMessages from "../../messages/vi.json";
import zh from "../../messages/zh.json";
import { LANGUAGE_CODES, LANGUAGES, type LanguageCode } from "@/i18n/languages";
import { LocaleMenu } from "./LocaleMenu";

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/toeic",
  Link: ({ locale, prefetch, ...props }: Record<string, unknown>) => {
    void prefetch;
    return createElement("a", { ...props, "data-locale": locale });
  },
}));

const MESSAGES: Record<LanguageCode, typeof en> = { en, ja, zh, vi: viMessages };

function renderMenu(locale: LanguageCode) {
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale,
    messages: MESSAGES[locale],
    timeZone: "Asia/Tokyo",
    children: createElement(LocaleMenu),
  };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl));
}

describe("LocaleMenu", () => {
  it.each(LANGUAGE_CODES)("renders flag-only trigger and full flag list for %s", (locale) => {
    const html = renderMenu(locale);
    const button = /<button\b([^>]*)>(.*?)<\/button>/.exec(html);
    expect(button).not.toBeNull();
    const [, attrs, content] = button!;

    expect(attrs).toMatch(/popovertarget="locale-menu"/i);
    expect(attrs).toContain(`aria-label="${MESSAGES[locale].localeSwitcher.label}: ${LANGUAGES[locale].nativeName}"`);
    expect(attrs).toContain("min-h-11");
    expect(attrs).toContain("min-w-11");
    expect(content).toContain(`data-flag="${LANGUAGES[locale].flag}"`);
    expect(content).toContain("block!");
    expect(content.replace(/<svg[\s\S]*?<\/svg>/g, "").trim()).toBe("");

    expect(html).toContain('id="locale-menu"');
    expect(html).toContain('popover="auto"');
    expect(html).not.toMatch(/<img\b|\b(?:src|href)="https?:\/\//);

    const items = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
    expect(items).toHaveLength(LANGUAGE_CODES.length);
    for (const code of LANGUAGE_CODES) {
      const match = items.find(([, linkAttrs]) => linkAttrs.includes(`data-locale="${code}"`));
      expect(match).toBeDefined();
      const [, linkAttrs, linkContent] = match!;
      expect(linkContent).toContain(`data-flag="${LANGUAGES[code].flag}"`);
      expect(linkContent).toContain(LANGUAGES[code].nativeName);
      expect(linkAttrs.includes('aria-current="true"')).toBe(code === locale);
    }
  });
});
