import { redirect } from "next/navigation";
import { LegacyMistakesRedirect } from "@/components/mistakes/LegacyMistakesRedirect";
import { resolveLocale } from "@/i18n/locale";
import { parseMistakeFilter, reviewHref } from "@/practice/mistakeFilter";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { localizedPath } from "@/seo/site";

export const metadata = PRIVATE_PAGE;

export default async function ReviewPage({
  params,
  searchParams,
}: PageProps<"/[locale]/mistakes/review">) {
  const locale = await resolveLocale(params);
  const query = await searchParams;
  const level = typeof query.level === "string" ? query.level : undefined;
  const section = typeof query.section === "string" ? query.section : undefined;
  const part = typeof query.part === "string" ? query.part : undefined;
  const jlptFilter = parseMistakeFilter("jlpt", { level, section });
  if (jlptFilter) redirect(localizedPath(locale, reviewHref("jlpt", jlptFilter)));
  const toeicFilter = parseMistakeFilter("toeic", { part });
  if (toeicFilter) redirect(localizedPath(locale, reviewHref("toeic", toeicFilter)));
  return <LegacyMistakesRedirect mode="review" />;
}
