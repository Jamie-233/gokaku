import { PRIVATE_PAGE } from "@/seo/metadata";
import { FlaskConical, Lock } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/EmptyState";
import { PracticeSession } from "@/components/practice/PracticeSession";
import type { SessionQuestion } from "@/components/practice/types";
import { parseLevel, parseSection, type Section } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { loadPracticeSet } from "@/server/practiceContent";

export const metadata = PRIVATE_PAGE;

const NEXT_SECTION: Record<Section, Section> = {
  VOC: "GRA",
  GRA: "REA",
  REA: "LIS",
  LIS: "VOC",
};

export default async function PracticePage({
  params,
}: PageProps<"/[locale]/jlpt/[level]/practice/[section]">) {
  const locale = await resolveLocale(params);
  const { level: rawLevel, section: rawSection } = await params;
  const level = parseLevel(rawLevel);
  const section =
    rawSection === rawSection.toLowerCase()
      ? parseSection(rawSection.toUpperCase())
      : null;
  if (!level || !section) notFound();
  const t = await getTranslations({ locale, namespace: "practice" });
  const sections = await getTranslations({ locale, namespace: "sections" });
  const nextSection = NEXT_SECTION[section];
  const set = await loadPracticeSet({ exam: "jlpt", level, section, questionTypes: null });
  const exitHref = `/jlpt/${level}`;

  if (set.questions.length === 0 && set.lockedCount > 0) {
    return (
      <EmptyState
        scene="body-normal"
        title={t("lockedTitle")}
        body={t("lockedBody", { count: set.lockedCount })}
        action={
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/pricing"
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
    );
  }

  if (set.questions.length === 0) {
    return (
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
  }

  const questions: SessionQuestion[] = set.questions.map((question) => ({
    id: question.id,
    level: question.level,
    section,
    questionType: question.questionType,
    stem: question.stem,
    choices: question.choices,
    passage: question.passage?.body ?? null,
    readingAudioId: section === "REA" ? (question.passage?.id ?? null) : null,
    audioId: question.audioId,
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
      <PracticeSession
        questions={questions}
        exitHref={exitHref}
        lockedCount={set.lockedCount}
        source="practice"
        next={{ href: `/jlpt/${level}/practice/${nextSection.toLowerCase()}`, label: sections(`${nextSection}.name`) }}
      />
    </div>
  );
}
