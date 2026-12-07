import type { MetadataRoute } from "next";
import { LEVELS } from "@/domain/jlpt";
import { routing } from "@/i18n/routing";
import { absoluteUrl, languageAlternates } from "@/seo/site";
import { listTextbooks } from "@/server/studyContent";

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

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const textbooks = await listTextbooks();
  const paths = [...PUBLIC_PATHS, ...textbooks.map((tb) => `/jlpt/textbooks/${tb.slug}`)];
  return paths.flatMap((path) =>
    routing.locales.map((locale) => ({
      url: absoluteUrl(locale, path),
      alternates: { languages: languageAlternates(path) },
    })),
  );
}
