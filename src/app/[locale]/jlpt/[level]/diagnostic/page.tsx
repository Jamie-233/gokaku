import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/EmptyState";
import { DiagnosticSession } from "@/components/study/DiagnosticSession";
import { parseLevel, SECTIONS, type Section } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { loadPracticeSet } from "@/server/practiceContent";
import { selectDiagnosticQuestions, type DiagnosticQuestion } from "@/study/diagnostic";

export const metadata = PRIVATE_PAGE;

export default async function LevelDiagnosticPage({
  params,
}: PageProps<"/[locale]/jlpt/[level]/diagnostic">) {
  const locale = await resolveLocale(params);
  const level = parseLevel((await params).level);
  if (!level) notFound();

  const [t, levelT, practiceT, sets] = await Promise.all([
    getTranslations({ locale, namespace: "studyLoop" }),
    getTranslations({ locale, namespace: "level" }),
    getTranslations({ locale, namespace: "practice" }),
    Promise.all(SECTIONS.map(async (section) => [section, await loadPracticeSet({ exam: "jlpt", level, section, questionTypes: null })] as const)),
  ]);

  const bySection: Partial<Record<Section, DiagnosticQuestion[]>> = {};
  for (const [section, set] of sets) {
    bySection[section] = set.questions
      .filter((question) => question.level === level)
      .map((question) => ({
        id: question.id,
        level,
        section,
        questionType: question.questionType,
        stem: question.stem,
        choices: question.choices,
        passage: question.passage?.body ?? null,
        readingAudioId: section === "REA" ? (question.passage?.id ?? null) : null,
        audioId: question.audioId,
      }));
  }

  const picked = selectDiagnosticQuestions(bySection);
  const name = level.toUpperCase();

  if (picked.length === 0) {
    return (
      <EmptyState
        scene="hungry-push"
        title={practiceT("emptyTitle")}
        body={practiceT("emptyBody")}
        action={
          <Link
            href={`/jlpt/${level}/plan`}
            className="pressable pop mt-2 inline-flex h-12 items-center rounded-full bg-brand-500 px-6 font-semibold text-white"
          >
            {practiceT("close")}
          </Link>
        }
      />
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header className="flex items-start gap-3">
        <Link
          href={`/jlpt/${level}/plan`}
          aria-label={levelT("back")}
          className="pressable mt-1 grid size-10 shrink-0 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-subtle)]"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {t("diagPageTitle", { level: name })}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{t("diagPageDesc", { level: name })}</p>
        </div>
      </header>

      <DiagnosticSession level={level} questions={picked} />
    </div>
  );
}
