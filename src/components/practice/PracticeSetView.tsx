import { FlaskConical, Lock } from "lucide-react";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/EmptyState";
import { Link } from "@/i18n/navigation";
import { examFromPathname, examPricingHref } from "@/practice/examContext";
import { getSignedInUser } from "@/server/access";
import type { PracticeSet } from "@/server/practiceContent";
import { ClearEmptyPractice, PracticeSession } from "./PracticeSession";
import type { SessionQuestion } from "./types";

type PracticeSetViewProps = {
  locale: Locale;
  set: PracticeSet;
  section: string;
  exitHref: string;
  dailyLimit?: number | null;
  query?: string;
  next?: { href: string; label: string };
  readingAudio: boolean;
  aiFollowup?: boolean;
};

export async function PracticeSetView({
  locale,
  set,
  section,
  exitHref,
  next,
  dailyLimit,
  query,
  readingAudio,
  aiFollowup = false,
}: PracticeSetViewProps) {
  const [t, user] = await Promise.all([getTranslations({ locale, namespace: "practice" }), getSignedInUser()]);
  const userId = user?.id ?? null;
  const dailyLabel = dailyLimit ? await getTranslations({ locale, namespace: "studyLoop" }) : null;

  if (set.questions.length === 0) {
    const exam = examFromPathname(exitHref);
    const pricingHref = examPricingHref(exam);
    const passT = await getTranslations({ locale, namespace: "pricing.passes" });
    const empty = set.lockedCount > 0 && exam && pricingHref ? (
      <EmptyState
        scene="body-normal"
        title={t("lockedTitle")}
        body={t("lockedBody", { count: set.lockedCount, pass: passT(`${exam}.eyebrow`) })}
        action={
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={pricingHref}
              className="pressable pop inline-flex h-12 items-center gap-2 rounded-full bg-brand-500 px-6 font-bold text-white"
            >
              <Lock className="size-4" aria-hidden />
              {t("unlockCta")}
            </Link>
            <Link
              href={exitHref}
              className="pressable inline-flex h-12 items-center rounded-full px-5 font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
            >
              {t("close")}
            </Link>
          </div>
        }
      />
    ) : (
      <EmptyState
        scene="hungry-push"
        title={t("emptyTitle")}
        body={t("emptyBody")}
        action={
          <Link
            href={exitHref}
            className="pressable pop mt-2 inline-flex h-12 items-center rounded-full bg-brand-500 px-6 font-semibold text-white"
          >
            {t("close")}
          </Link>
        }
      />
    );
    return (
      <>
        <ClearEmptyPractice userId={userId} query={query} />
        {empty}
      </>
    );
  }

  const questions: SessionQuestion[] = set.questions.map((question) => ({
    id: question.id,
    level: question.level,
    section,
    questionType: question.questionType,
    stem: question.stem,
    choices: question.choices,
    passage: question.passage?.body ?? null,
    readingAudioId: readingAudio ? (question.passage?.id ?? null) : null,
    audioId: question.audioId,
    imageId: question.imageId,
    known: null,
  }));

  return (
    <div className="flex flex-col gap-4">
      {set.source === "sample" && (
        <p className="mx-auto inline-flex max-w-2xl items-center gap-2 self-center rounded-full border-2 border-[var(--border-strong)] bg-[var(--highlight-bg)] px-3 py-1 text-xs font-semibold text-[var(--highlight-text)]">
          <FlaskConical className="size-3.5" aria-hidden />
          {t("sample")}
        </p>
      )}
      {dailyLabel && (
        <p className="text-center text-sm font-semibold text-[var(--text-secondary)]">
          {dailyLabel("dailySet", { count: questions.length })}
        </p>
      )}
      <PracticeSession
        query={query}
        questions={questions}
        resumeUserId={userId}
        exitHref={exitHref}
        lockedCount={set.lockedCount}
        source="practice"
        next={next}
        aiFollowup={aiFollowup}
      />
    </div>
  );
}
