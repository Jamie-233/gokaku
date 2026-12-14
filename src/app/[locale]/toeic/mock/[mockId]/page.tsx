import { notFound } from "next/navigation";
import { MockExamScreen } from "@/components/mock/MockExamScreen";
import { parseMockTarget } from "@/domain/mockExam";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";

export const metadata = PRIVATE_PAGE;

export default async function ToeicMockExamPage({ params }: PageProps<"/[locale]/toeic/mock/[mockId]">) {
  const locale = await resolveLocale(params);
  const target = parseMockTarget((await params).mockId);
  if (target?.exam !== "toeic") notFound();
  return <MockExamScreen locale={locale} target={target} />;
}
