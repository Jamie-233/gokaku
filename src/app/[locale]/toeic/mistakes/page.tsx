import { ExamMistakesPage } from "@/components/mistakes/ExamMistakesPage";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";

export const metadata = PRIVATE_PAGE;

export default async function ToeicMistakesPage({
  params,
  searchParams,
}: PageProps<"/[locale]/toeic/mistakes">) {
  await resolveLocale(params);
  return <ExamMistakesPage exam="toeic" searchParams={await searchParams} />;
}
