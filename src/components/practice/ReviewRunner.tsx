"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { EmptyState } from "@/components/EmptyState";
import { isLocalImageId } from "@/content/localImages";
import type { AttemptSource } from "@/domain/attemptSource";
import type { ExamId } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { matchesMistakeFilter, mistakesHref, type MistakeFilter } from "@/practice/mistakeFilter";
import { dueReviews } from "@/practice/progress";
import { useNow, useProgress } from "@/practice/useLearner";
import { PracticeSession } from "./PracticeSession";
import type { SessionQuestion } from "./types";

type ReviewRunnerProps = {
  exam: ExamId;
  cloudQuestions: SessionQuestion[] | null;
  filter?: MistakeFilter | null;
  source?: AttemptSource;
  aiFollowup?: boolean;
};

export function ReviewRunner({ exam, cloudQuestions, filter = null, source = "mistakes", aiFollowup = false }: ReviewRunnerProps) {
  const t = useTranslations("mistakes");
  const [progress] = useProgress();
  const now = useNow();
  const locale = useLocale();
  const [frozen, setFrozen] = useState<SessionQuestion[] | null>(null);
  const exitHref = mistakesHref(exam, filter);

  if (cloudQuestions !== null) {
    if (cloudQuestions.length === 0) {
      return (
        <EmptyState
          scene="all-correct"
          title={t("nothingDueTitle")}
          body={t("nothingDueBody")}
          action={
            <Link href={exitHref} className="pressable pop mt-2 inline-flex h-12 items-center rounded-full bg-brand-500 px-6 font-semibold text-white">
              {t("back")}
            </Link>
          }
        />
      );
    }
    return <PracticeSession questions={cloudQuestions} exitHref={exitHref} lockedCount={0} source={source} aiFollowup={aiFollowup} />;
  }

  if (now === null) return null;

  const due =
    frozen ??
    dueReviews(progress, now)
      .filter((item) => matchesMistakeFilter(exam, item, filter))
      .map(
        (item): SessionQuestion => ({
          id: item.questionId,
          level: item.level,
          section: item.section,
          questionType: item.questionType ?? undefined,
          stem: item.snapshot.stem,
          choices: item.snapshot.choices,
          passage: item.snapshot.passage,
          audioId: null,
          imageId: isLocalImageId(item.snapshot.imageId) ? item.snapshot.imageId : null,
          known: {
            answer: item.snapshot.answer,
            explanation: item.snapshot.explanation,
            explanationLanguage: item.snapshot.explanationLanguage ?? locale,
          },
        }),
      );

  if (due.length === 0) {
    return (
      <EmptyState
        scene="all-correct"
        title={t("nothingDueTitle")}
        body={t("nothingDueBody")}
        action={
          <Link href={exitHref} className="pressable pop mt-2 inline-flex h-12 items-center rounded-full bg-brand-500 px-6 font-semibold text-white">
            {t("back")}
          </Link>
        }
      />
    );
  }

  if (frozen === null) setFrozen(due);
  return <PracticeSession questions={due} exitHref={exitHref} lockedCount={0} source={source} aiFollowup={aiFollowup} />;
}
