"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { EmptyState } from "@/components/EmptyState";
import type { AttemptSource } from "@/domain/attemptSource";
import { Link } from "@/i18n/navigation";
import { matchesType, mistakesHref, type MistakeType } from "@/practice/mistakeFilter";
import { dueReviews } from "@/practice/progress";
import { useNow, useProgress } from "@/practice/useLearner";
import { PracticeSession } from "./PracticeSession";
import type { SessionQuestion } from "./types";

type ReviewRunnerProps = {
  cloudQuestions: SessionQuestion[] | null;
  type?: MistakeType | null;
  source?: AttemptSource;
  aiFollowup?: boolean;
};

export function ReviewRunner({ cloudQuestions, type = null, source = "mistakes", aiFollowup = false }: ReviewRunnerProps) {
  const t = useTranslations("mistakes");
  const [progress] = useProgress();
  const now = useNow();
  const locale = useLocale();
  const [frozen, setFrozen] = useState<SessionQuestion[] | null>(null);
  const exitHref = mistakesHref(type);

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
      .filter((item) => matchesType(item, type))
      .map(
        (item): SessionQuestion => ({
          id: item.questionId,
          level: item.level,
          section: item.section,
          stem: item.snapshot.stem,
          choices: item.snapshot.choices,
          passage: item.snapshot.passage,
          audioId: null,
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
