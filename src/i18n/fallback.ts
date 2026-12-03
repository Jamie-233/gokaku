import { routing } from "./routing.ts";

export const FALLBACK_LOCALE = "en";

export function needsFallback(acceptLanguage: string | null): boolean {
  if (!acceptLanguage) return false;
  const languages = acceptLanguage
    .split(",")
    .map((entry) => entry.split(";")[0].trim().toLowerCase().split("-")[0])
    .filter((language) => language !== "" && language !== "*");
  if (languages.length === 0) return false;
  return !languages.some((language) => (routing.locales as readonly string[]).includes(language));
}
