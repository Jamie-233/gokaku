import type { MetadataRoute } from "next";
import { EXAM_IDS, EXAMS } from "@/domain/exams";
import { LEVELS } from "@/domain/jlpt";
import { LANGUAGES } from "@/i18n/languages";
import { routing } from "@/i18n/routing";
import { examHomeHref, examScheduleHref, examScoringHref } from "@/practice/examContext";
import { absoluteUrl, languageAlternates } from "@/seo/site";
import { listTextbookSlugs } from "@/server/studyContent";

const PUBLIC_PATHS = [
  "/",
  ...EXAM_IDS.filter((exam) => EXAMS[exam].status === "live").map(examHomeHref),
  ...EXAM_IDS.map(examScoringHref),
  ...EXAM_IDS.map(examScheduleHref),
  "/jlpt/textbooks",
  ...LEVELS.flatMap((level) => [`/jlpt/${level}`, `/jlpt/${level}/vocab`, `/jlpt/${level}/grammar`]),
  "/pricing",
  "/privacy",
  "/terms",
  "/tokushoho",
];

const N2_DIAGNOSTIC_PATH = "/jlpt/n2/diagnostic";
const N2_DIAGNOSTIC_LOCALES = ["zh", "vi"] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const textbookSlugs = await listTextbookSlugs();
  const paths = [...PUBLIC_PATHS, ...textbookSlugs.map((slug) => `/jlpt/textbooks/${slug}`)];
  const standardEntries = paths.flatMap((path) =>
    routing.locales.map((locale) => ({
      url: absoluteUrl(locale, path),
      alternates: { languages: languageAlternates(path) },
    })),
  );
  const diagnosticAlternates = Object.fromEntries([
    ...N2_DIAGNOSTIC_LOCALES.map((locale) => [LANGUAGES[locale].hreflang, absoluteUrl(locale, N2_DIAGNOSTIC_PATH)]),
    ["x-default", absoluteUrl("zh", N2_DIAGNOSTIC_PATH)],
  ]);
  const diagnosticEntries = N2_DIAGNOSTIC_LOCALES.map((locale) => ({
    url: absoluteUrl(locale, N2_DIAGNOSTIC_PATH),
    alternates: { languages: diagnosticAlternates },
  }));
  return [...standardEntries, ...diagnosticEntries];
}
