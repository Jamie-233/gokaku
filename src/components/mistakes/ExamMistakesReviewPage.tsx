import { ReviewRunner } from "@/components/practice/ReviewRunner";
import type { SessionQuestion } from "@/components/practice/types";
import type { ExamId } from "@/domain/exams";
import { matchesMistakeFilter, parseMistakeFilter } from "@/practice/mistakeFilter";
import { getSignedInUser } from "@/server/access";
import { isAiFollowupEnabled } from "@/server/aiFollowup";
import { loadCloudMistakes } from "@/server/attempts";

type SearchParams = Record<string, string | string[] | undefined>;

function readParam(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  return typeof value === "string" ? value : undefined;
}

export async function ExamMistakesReviewPage({
  exam,
  searchParams,
}: {
  exam: ExamId;
  searchParams: SearchParams;
}) {
  const filter = parseMistakeFilter(exam, {
    level: readParam(searchParams, "level"),
    section: readParam(searchParams, "section"),
    part: readParam(searchParams, "part"),
  });
  const user = await getSignedInUser();
  const cloudItems = user ? ((await loadCloudMistakes(user.id, exam))?.items ?? null) : null;
  const cloudQuestions: SessionQuestion[] | null = cloudItems
    ? cloudItems
        .filter((item) => matchesMistakeFilter(exam, item, filter))
        .map((item) => ({
          id: item.questionId,
          level: item.level,
          section: item.section,
          questionType: item.questionType ?? undefined,
          stem: item.stem,
          choices: item.choices,
          passage: item.passage,
          audioId: item.audioId,
          imageId: item.imageId,
          known: null,
        }))
    : null;
  return (
    <ReviewRunner
      exam={exam}
      cloudQuestions={cloudQuestions}
      filter={filter}
      source="mistakes"
      aiFollowup={exam === "jlpt" ? await isAiFollowupEnabled() : false}
    />
  );
}
