import { ExamStatsPage } from "@/components/stats/ExamStatsPage";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";

export const dynamic = "force-dynamic";
export const metadata = PRIVATE_PAGE;

export default async function ToeicStatsPage({ params }: PageProps<"/[locale]/toeic/stats">) {
  const locale = await resolveLocale(params);
  return <ExamStatsPage exam="toeic" locale={locale} />;
}
