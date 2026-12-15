import { ExamMistakesReviewPage } from "@/components/mistakes/ExamMistakesReviewPage";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";

export const metadata = PRIVATE_PAGE;

export default async function ToeicMistakesReviewPage({
  params,
  searchParams,
}: PageProps<"/[locale]/toeic/mistakes/review">) {
  await resolveLocale(params);
  return <ExamMistakesReviewPage exam="toeic" searchParams={await searchParams} />;
}
