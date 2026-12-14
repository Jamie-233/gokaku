import { notFound } from "next/navigation";
import { MockExamScreen } from "@/components/mock/MockExamScreen";
import { parseMockTarget } from "@/domain/mockExam";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";

export const metadata = PRIVATE_PAGE;

export default async function MockExamPage({
  params,
}: PageProps<"/[locale]/jlpt/[level]/mock/[mockId]">) {
  const locale = await resolveLocale(params);
  const { level, mockId } = await params;
  const target = parseMockTarget(mockId);
  if (target?.exam !== "jlpt" || target.level !== level) notFound();
  return <MockExamScreen locale={locale} target={target} />;
}
