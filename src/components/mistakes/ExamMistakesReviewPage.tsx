import { getNow } from "next-intl/server";
import { ReviewRunner } from "@/components/practice/ReviewRunner";
import type { SessionQuestion } from "@/components/practice/types";
import type { ExamId } from "@/domain/exams";
import { parseMistakeFilter } from "@/practice/mistakeFilter";
import { reviewOutlook, reviewQueue } from "@/practice/reviewOutlook";
import { getSignedInUser } from "@/server/access";
import { isAiFollowupEnabled } from "@/server/aiFollowup";
import { loadCloudMistakes, type CloudMistakeItem } from "@/server/attempts";

type SearchParams = Record<string, string | string[] | undefined>;

function readParam(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  return typeof value === "string" ? value : undefined;
}

function cloudReviewQuestion(item: CloudMistakeItem): SessionQuestion {
  return {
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
  };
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
  const items = user ? ((await loadCloudMistakes(user.id, exam))?.items ?? null) : null;
  const cloudReview = items && {
    due: reviewQueue(items, exam, filter, (await getNow()).getTime()).map(cloudReviewQuestion),
    outlook: reviewOutlook(items, exam, filter),
  };
  return (
    <ReviewRunner
      exam={exam}
      cloudReview={cloudReview}
      filter={filter}
      source="mistakes"
      aiFollowup={exam === "jlpt" ? await isAiFollowupEnabled() : false}
    />
  );
}
