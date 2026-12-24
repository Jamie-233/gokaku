"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { EmptyState } from "@/components/EmptyState";
import type { AttemptSource } from "@/domain/attemptSource";
import type { ExamId } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { matchesMistakeFilter, mistakesHref, type MistakeFilter } from "@/practice/mistakeFilter";
import { dueReviews } from "@/practice/progress";
import { relativeTime } from "@/practice/relativeTime";
import { reviewOutlook, type ReviewOutlook } from "@/practice/reviewOutlook";
import { useNow, useProgress } from "@/practice/useLearner";
import { PracticeSession } from "./PracticeSession";
import { localReviewQuestion } from "./localReviewQuestion";
import type { SessionQuestion } from "./types";

type ReviewRunnerProps = {
  exam: ExamId;
  cloudQuestions: SessionQuestion[] | null;
  filter?: MistakeFilter | null;
  source?: AttemptSource;
  aiFollowup?: boolean;
};

type ReviewEmptyProps = { exam: ExamId; exitHref: string; outlook: ReviewOutlook; now: number | null };

function ReviewEmpty({ exam, exitHref, outlook, now }: ReviewEmptyProps) {
  const t = useTranslations("mistakes");
  const locale = useLocale();
  const finished = outlook.kind === "finished";
  const copy =
    outlook.kind === "scheduled" && now !== null
      ? { title: t("notDueTitle"), body: t("notDueBody", { count: outlook.count, time: relativeTime(locale, outlook.nextDueAt, now) }) }
      : finished
        ? { title: t("nothingDueTitle"), body: t("nothingDueBody") }
        : { title: t("title"), body: t("filterEmpty") };
  return (
    <EmptyState
      scene="all-correct"
      title={copy.title}
      body={copy.body}
      action={
        <Link
          href={outlook.kind === "otherTypes" ? mistakesHref(exam) : exitHref}
          className="pressable pop mt-2 inline-flex min-h-12 items-center rounded-full bg-brand-500 px-6 font-semibold text-white"
        >
          {t(finished ? "back" : "openList")}
        </Link>
      }
    />
  );
}

export function ReviewRunner({ exam, cloudQuestions, filter = null, source = "mistakes", aiFollowup = false }: ReviewRunnerProps) {
  const [progress] = useProgress();
  const now = useNow();
  const locale = useLocale();
  const [frozen, setFrozen] = useState<SessionQuestion[] | null>(null);
  const exitHref = mistakesHref(exam, filter);

  if (cloudQuestions !== null) {
    if (cloudQuestions.length === 0) {
      return <ReviewEmpty exam={exam} exitHref={exitHref} outlook={{ kind: filter ? "otherTypes" : "finished" }} now={now} />;
    }
    return <PracticeSession questions={cloudQuestions} exitHref={exitHref} lockedCount={0} source={source} aiFollowup={aiFollowup} />;
  }

  if (now === null) return null;

  const due =
    frozen ??
    dueReviews(progress, now)
      .filter((item) => matchesMistakeFilter(exam, item, filter))
      .map((item) => localReviewQuestion(item, locale));

  if (due.length === 0) {
    return <ReviewEmpty exam={exam} exitHref={exitHref} outlook={reviewOutlook(progress, exam, filter)} now={now} />;
  }

  if (frozen === null) setFrozen(due);
  return <PracticeSession questions={due} exitHref={exitHref} lockedCount={0} source={source} aiFollowup={aiFollowup} />;
}
