import { notFound } from "next/navigation";
import { MockResultScreen } from "@/components/mock/MockResultScreen";
import { parseMockTarget } from "@/domain/mockExam";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";

export const metadata = PRIVATE_PAGE;

export default async function ToeicMockResultPage({ params }: PageProps<"/[locale]/toeic/mock/[mockId]/result/[sessionId]">) {
  const locale = await resolveLocale(params);
  const { mockId, sessionId } = await params;
  const target = parseMockTarget(mockId);
  if (target?.exam !== "toeic") notFound();
  return <MockResultScreen locale={locale} target={target} sessionId={sessionId} />;
}
