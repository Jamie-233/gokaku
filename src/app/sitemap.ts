import type { MetadataRoute } from "next";
import { LEVELS } from "@/domain/jlpt";
import { routing } from "@/i18n/routing";
import { absoluteUrl, languageAlternates } from "@/seo/site";

const PUBLIC_PATHS = [
  "/",
  "/jlpt",
  "/jlpt/schedule",
  "/jlpt/scoring",
  "/jlpt/textbooks",
  ...LEVELS.flatMap((level) => [`/jlpt/${level}`, `/jlpt/${level}/vocab`, `/jlpt/${level}/grammar`]),
  "/pricing",
  "/privacy",
  "/terms",
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.flatMap((path) =>
    routing.locales.map((locale) => ({
      url: absoluteUrl(locale, path),
      alternates: { languages: languageAlternates(path) },
    })),
  );
}
