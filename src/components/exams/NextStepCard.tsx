"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { parseLevel } from "@/domain/jlpt";
import { Link } from "@/i18n/navigation";
import { examMistakesHref } from "@/practice/examContext";
import { answeredToday, dueReviewsForExam } from "@/practice/progress";
import { nextJlptStep, nextToeicStep, roundOf, SHORT_SET_SIZE, type TargetCounts } from "@/practice/shortSet";
import { useNow, useProgress } from "@/practice/useLearner";
import { useStudyGoal } from "@/practice/useStudyGoal";
import { localWeakSpot } from "@/practice/weakSpots";
import { useDiagnosedSection } from "@/study/useStudySrs";

type NextStepCardProps = { userId: string | null } & ({ exam: "toeic"; counts: TargetCounts } | { exam: "jlpt"; level: string; sections: readonly string[] });

export function NextStepCard(props: NextStepCardProps) {
  const { exam, userId } = props;
  const locale = useLocale();
  const t = useTranslations("nextStep");
  const goalText = useTranslations("studyGoal");
  const toeic = useTranslations("toeic.parts");
  const sections = useTranslations("sections");
  const goal = useStudyGoal(exam, userId);
  const diagnosed = useDiagnosedSection(props.exam === "jlpt" ? parseLevel(props.level) : null);
  const [progress] = useProgress();
  const now = useNow();
  if (now === null) return <div className="min-h-36" aria-hidden />;
  const situation = {
    goal,
    due: dueReviewsForExam(progress, exam, now).length,
    round: roundOf(answeredToday(progress, now)),
    weak: localWeakSpot(Object.values(progress.reviews), exam),
    diagnosed,
  };
  const step =
    props.exam === "toeic"
      ? nextToeicStep(situation, props.counts)
      : nextJlptStep(props.level, situation, Object.keys(progress.solved).some((id) => id.startsWith(`${props.level.toUpperCase()}-`)), props.sections);
  if (!step) return null;

  const title =
    step.kind === "review"
      ? t("reviewTitle", { count: step.count })
      : step.kind === "diagnostic"
        ? t("diagnosticTitle")
        : t("setTitle", { topic: step.part ? toeic(`${step.part}.name`) : sections(`${step.section}.name`), count: SHORT_SET_SIZE });
  const reason =
    step.kind === "review"
      ? t("reviewReason")
      : step.kind === "diagnostic"
        ? t("diagnosticReason")
        : [
            step.reason === "focus" ? t("focusReason") : step.reason === "diagnosed" ? t("diagnosedReason") : step.reason === "weak" ? t("weakReason") : step.reason === "start" ? t("startReason") : null,
            step.target && t("targetReason", { target: goalText("points", { n: step.target }) }),
          ]
            .filter(Boolean)
            .join(locale === "ja" || locale === "zh" ? "" : " ");
  const href = step.kind === "review" ? examMistakesHref(exam) : step.href;
  return (
    <section aria-labelledby="next-step-title" className="home-type home-field rounded-3xl p-5 sm:p-6">
      <p className="text-sm font-bold">{t("title")}</p>
      <div className="mt-1 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 id="next-step-title" className="text-2xl leading-snug font-extrabold text-balance">{title}</h2>
          <p className="mt-1 leading-relaxed">{reason}</p>
        </div>
        <Link href={href} className="pressable inline-flex min-h-13 shrink-0 items-center justify-between gap-3 rounded-full bg-[var(--field-button)] px-6 font-bold text-[var(--field-button-text)]">
          {t("go")}
          <ArrowRight className="size-5" aria-hidden />
        </Link>
      </div>
    </section>
  );
}
