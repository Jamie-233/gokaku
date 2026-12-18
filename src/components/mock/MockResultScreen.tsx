import type { Locale } from "next-intl";
import { notFound } from "next/navigation";
import type { MockTarget } from "@/domain/mockExam";
import { loadMockResult } from "@/server/mockContent";
import { MockResultView } from "./MockResultView";

export async function MockResultScreen({ locale, target, sessionId }: { locale: Locale; target: MockTarget; sessionId: string }) {
  const detail = await loadMockResult(target.mockId, sessionId, locale);
  if (!detail) notFound();
  return <MockResultView target={detail.target} mode={detail.mode} grade={detail.grade} review={detail.review} tally={detail.tally} paper={detail.paper} />;
}
