import { notFound } from "next/navigation";
import { MockResultView } from "@/components/mock/MockResultView";
import { parseLevel } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { loadMockResult } from "@/server/mockContent";

export const metadata = PRIVATE_PAGE;

const MOCK_ID_PATTERN = /^n[1-5]-[0-9]{2}$/;

export default async function MockResultPage({
  params,
}: PageProps<"/[locale]/jlpt/[level]/mock/[mockId]/result/[sessionId]">) {
  const locale = await resolveLocale(params);
  const { level: rawLevel, mockId, sessionId } = await params;
  const level = parseLevel(rawLevel);
  if (!level || !MOCK_ID_PATTERN.test(mockId) || !mockId.startsWith(`${level}-`)) {
    notFound();
  }

  const detail = await loadMockResult(level, mockId, sessionId, locale);
  if (!detail) notFound();

  return (
    <MockResultView
      mockId={detail.mockId}
      mode={detail.mode}
      score={detail.score}
      review={detail.review}
      breakdown={detail.breakdown}
    />
  );
}
