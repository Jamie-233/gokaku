import { PRIVATE_PAGE } from "@/seo/metadata";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/EmptyState";
import { PracticeSession } from "@/components/practice/PracticeSession";
import { parseLevel } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { isAiFollowupEnabled } from "@/server/aiFollowup";
import { loadTodaySet } from "@/server/practiceContent";

export const metadata = PRIVATE_PAGE;

export default async function OmikujiPage({ params }: PageProps<"/[locale]/jlpt/[level]/omikuji">) {
  const locale = await resolveLocale(params);
  const level = parseLevel((await params).level);
  if (!level) notFound();
  const t = await getTranslations({ locale, namespace: "play.omikuji" });
  await connection();
  const questions = await loadTodaySet(level);

  if (questions.length === 0) {
    return (
      <EmptyState
        scene="hungry-push"
        title={t("title")}
        body={t("empty")}
        action={
          <Link href="/" className="pressable pop mt-2 inline-flex h-12 items-center rounded-full bg-brand-500 px-6 font-semibold text-white">
            {t("back")}
          </Link>
        }
      />
    );
  }

  return (
    <PracticeSession
        aiFollowup={await isAiFollowupEnabled()}
      omikuji
      source="omikuji"
      exitHref="/"
      lockedCount={0}
      questions={questions.map((question) => ({
        id: question.id,
        level: question.level,
        section: question.section,
        stem: question.stem,
        choices: question.choices,
        passage: question.passage?.body ?? null,
        readingAudioId: question.section === "REA" ? (question.passage?.id ?? null) : null,
        audioId: question.audioId,
        known: null,
      }))}
    />
  );
}
