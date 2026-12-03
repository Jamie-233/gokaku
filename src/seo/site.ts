import type { Locale } from "next-intl";
import { routing } from "@/i18n/routing";

export const SITE_NAME = "gokaku.me";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://gokaku.me").replace(/\/$/, "");

export const OPEN_GRAPH_LOCALES: Record<Locale, string> = { vi: "vi_VN", zh: "zh_CN", en: "en_US" };

export const HREFLANG: Record<Locale, string> = { vi: "vi", zh: "zh-Hans", en: "en" };

export function localizedPath(locale: Locale, path: string): string {
  if (locale === routing.defaultLocale) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

export function absoluteUrl(locale: Locale, path: string): string {
  return `${SITE_URL}${localizedPath(locale, path)}`;
}

export function languageAlternates(path: string): Record<string, string> {
  return {
    ...Object.fromEntries(routing.locales.map((locale) => [HREFLANG[locale], absoluteUrl(locale, path)])),
    "x-default": absoluteUrl(routing.defaultLocale, path),
  };
}
