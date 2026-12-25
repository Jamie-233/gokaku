import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { StudyPlanView } from "@/components/study/StudyPlanView";
import { parseLevel, SECTIONS } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { absoluteUrl } from "@/seo/site";
import { getSignedInUser } from "@/server/access";
import { listMockQuestionIds } from "@/server/mockContent";
import { loadPracticeSet } from "@/server/practiceContent";
import { loadGrammarDeck, loadVocabDeck } from "@/server/studyContent";
import { expandMockReservedIds, type DailyTaskQuestion, type MockReservableQuestion } from "@/study/dailyTask";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/jlpt/[level]/plan">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const level = parseLevel((await params).level);
  if (!level) return {};
  const t = await getTranslations({ locale, namespace: "studyLoop" });
  const name = level.toUpperCase();
  return pageMetadata({
    locale,
    path: `/jlpt/${level}/plan`,
    title: t("planPageTitle", { level: name }),
    description: t("planPageDesc", { level: name }),
  });
}

export default async function LevelStudyPlanPage({
  params,
}: PageProps<"/[locale]/jlpt/[level]/plan">) {
  const locale = await resolveLocale(params);
  const level = parseLevel((await params).level);
  if (!level) notFound();

  const [t, levelT, navT, jlptT, user, vocabDeck, grammarDeck, rawMockQuestionIds, sets] = await Promise.all([
    getTranslations({ locale, namespace: "studyLoop" }),
    getTranslations({ locale, namespace: "level" }),
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "jlpt" }),
    getSignedInUser(),
    loadVocabDeck(level),
    loadGrammarDeck(level),
    listMockQuestionIds({ exam: "jlpt", level }),
    Promise.all(
      SECTIONS.map(
        async (section) => [section, await loadPracticeSet({ exam: "jlpt", level, section, questionTypes: null })] as const,
      ),
    ),
  ]);

  const questionPool: DailyTaskQuestion[] = [];
  const poolMeta: MockReservableQuestion[] = [];
  for (const [section, set] of sets) {
    for (const question of set.questions) {
      if (question.level !== level) continue;
      poolMeta.push({ id: question.id, groupId: question.passage?.id ?? null, audioId: question.audioId });
      questionPool.push({
        id: question.id,
        level,
        section,
        questionType: question.questionType,
        stem: question.stem,
        choices: question.choices,
        passage: question.passage?.body ?? null,
        readingAudioId: section === "REA" ? (question.passage?.id ?? null) : null,
        audioId: question.audioId,
      });
    }
  }
  const mockQuestionIds = expandMockReservedIds(poolMeta, rawMockQuestionIds);

  const name = level.toUpperCase();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <JsonLd
        data={{
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: navT("home"), item: absoluteUrl(locale, "/") },
            { "@type": "ListItem", position: 2, name: jlptT("title"), item: absoluteUrl(locale, "/jlpt") },
            { "@type": "ListItem", position: 3, name: jlptT("level", { level: name }), item: absoluteUrl(locale, `/jlpt/${level}`) },
            { "@type": "ListItem", position: 4, name: t("planPageTitle", { level: name }), item: absoluteUrl(locale, `/jlpt/${level}/plan`) },
          ],
        }}
      />
      <header className="flex items-start gap-3">
        <Link
          href={`/jlpt/${level}`}
          aria-label={levelT("back")}
          className="pressable mt-1 grid size-10 shrink-0 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-subtle)]"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {t("planPageTitle", { level: name })}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{t("planPageDesc", { level: name })}</p>
        </div>
      </header>

      <StudyPlanView
        level={level}
        vocabIds={vocabDeck.entries.map((entry) => entry.id)}
        grammarIds={grammarDeck.entries.map((entry) => entry.id)}
        initialVocabProgress={vocabDeck.progress}
        initialGrammarProgress={grammarDeck.progress}
        signedIn={vocabDeck.signedIn}
        userId={user?.id ?? null}
        questionPool={questionPool}
        mockQuestionIds={mockQuestionIds}
      />
    </div>
  );
}
