import { PRIVATE_PAGE } from "@/seo/metadata";
import { resolveLocale } from "@/i18n/locale";
import { ReviewRunner } from "@/components/practice/ReviewRunner";
import type { SessionQuestion } from "@/components/practice/types";
import { matchesType, parseMistakeType } from "@/practice/mistakeFilter";
import { getSignedInUser } from "@/server/access";
import { isAiFollowupEnabled } from "@/server/aiFollowup";
import { loadCloudMistakes } from "@/server/attempts";

export const metadata = PRIVATE_PAGE;

export default async function ReviewPage({
  params,
  searchParams,
}: PageProps<"/[locale]/mistakes/review">) {
  await resolveLocale(params);
  const { level, section } = await searchParams;
  const type = parseMistakeType(typeof level === "string" ? level : undefined, typeof section === "string" ? section : undefined);
  const user = await getSignedInUser();
  const cloudItems = user ? await loadCloudMistakes(user.id) : null;
  const cloudQuestions: SessionQuestion[] | null = cloudItems
    ? cloudItems
        .filter((item) => matchesType(item, type))
        .map((item) => ({
          id: item.questionId,
          level: item.level,
          section: item.section,
          stem: item.stem,
          choices: item.choices,
          passage: item.passage,
          audioId: item.audioId,
          known: null,
        }))
    : null;
  return <ReviewRunner cloudQuestions={cloudQuestions} type={type} source="mistakes" aiFollowup={await isAiFollowupEnabled()} />;
}
