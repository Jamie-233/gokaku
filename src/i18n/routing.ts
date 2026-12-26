import { defineRouting } from "next-intl/routing";
import { DEFAULT_LANGUAGE, LANGUAGE_CODES } from "./languages.ts";

export const routing = defineRouting({
  locales: LANGUAGE_CODES,
  defaultLocale: DEFAULT_LANGUAGE,
  alternateLinks: false,
  localeCookie: false,
  localeDetection: false,
  localePrefix: "as-needed",
});
