import type { MetadataRoute } from "next";
import { LEVELS } from "@/domain/jlpt";
import { routing } from "@/i18n/routing";
import { absoluteUrl, languageAlternates } from "@/seo/site";
import { listTextbookSlugs } from "@/server/studyContent";

const PUBLIC_PATHS = [
  "/",
  "/jlpt",
  "/toeic",
  "/jlpt/schedule",
  "/jlpt/scoring",
  "/jlpt/textbooks",
  ...LEVELS.flatMap((level) => [`/jlpt/${level}`, `/jlpt/${level}/vocab`, `/jlpt/${level}/grammar`]),
  "/pricing",
  "/privacy",
  "/terms",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const textbookSlugs = await listTextbookSlugs();
  const paths = [...PUBLIC_PATHS, ...textbookSlugs.map((slug) => `/jlpt/textbooks/${slug}`)];
  return paths.flatMap((path) =>
    routing.locales.map((locale) => ({
      url: absoluteUrl(locale, path),
      alternates: { languages: languageAlternates(path) },
    })),
  );
}
