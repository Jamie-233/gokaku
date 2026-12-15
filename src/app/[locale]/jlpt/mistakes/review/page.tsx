import { ExamMistakesReviewPage } from "@/components/mistakes/ExamMistakesReviewPage";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";

export const metadata = PRIVATE_PAGE;

export default async function JlptMistakesReviewPage({
  params,
  searchParams,
}: PageProps<"/[locale]/jlpt/mistakes/review">) {
  await resolveLocale(params);
  return <ExamMistakesReviewPage exam="jlpt" searchParams={await searchParams} />;
}
