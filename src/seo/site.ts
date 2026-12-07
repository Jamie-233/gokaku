import type { Locale } from "next-intl";
import { LANGUAGES } from "@/i18n/languages";
import { routing } from "@/i18n/routing";

export const SITE_NAME = "gokaku.me";

export const BRAND_NAME = "Gokaku";

export const OFFICIAL_PROFILES = ["https://www.youtube.com/@gokakume", "https://x.com/gokakume", "https://www.reddit.com/user/gokakume/"] as const;

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://gokaku.me"
).replace(/\/$/, "");

export function localizedPath(locale: Locale, path: string): string {
  if (locale === routing.defaultLocale) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

export function absoluteUrl(locale: Locale, path: string): string {
  return `${SITE_URL}${localizedPath(locale, path)}`;
}

export function languageAlternates(path: string): Record<string, string> {
  return {
    ...Object.fromEntries(
      routing.locales.map((locale) => [
        LANGUAGES[locale].hreflang,
        absoluteUrl(locale, path),
      ]),
    ),
    "x-default": absoluteUrl(routing.defaultLocale, path),
  };
}
