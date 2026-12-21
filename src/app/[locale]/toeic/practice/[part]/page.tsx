import { notFound } from "next/navigation";
import { getNow, getTranslations } from "next-intl/server";
import { PracticeSetView } from "@/components/practice/PracticeSetView";
import { EXAMS } from "@/domain/exams";
import { TOEIC_PARTS, nextToeicPart, parseToeicPartSlug, toeicPartSlug } from "@/domain/toeic";
import { resolveLocale } from "@/i18n/locale";
import { dailySet } from "@/practice/dailySet";
import { parseRound, parseShortSet, parseToeicTarget, shortSetQuery, targetTags } from "@/practice/shortSet";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { loadPracticeSet } from "@/server/practiceContent";

export const metadata = PRIVATE_PAGE;

export default async function ToeicPracticePage({ params, searchParams }: PageProps<"/[locale]/toeic/practice/[part]">) {
  const locale = await resolveLocale(params);
  const part = parseToeicPartSlug((await params).part);
  if (part === null) notFound();
  const t = await getTranslations({ locale, namespace: "toeic" });
  const { section, questionTypes } = TOEIC_PARTS[part];
  const query = await searchParams;
  const shortSet = parseShortSet(query.set);
  const target = shortSet ? parseToeicTarget(query.target) : null;
  const round = parseRound(query.round);
  const scope = { exam: EXAMS.toeic.id, level: "all", section, questionTypes };
  const set = await loadPracticeSet(target ? { ...scope, tags: targetTags(target) } : scope);
  const questions = shortSet ? dailySet(set.questions, shortSet, (await getNow({ locale })).getTime(), round) : set.questions;
  const nextPart = nextToeicPart(part);

  return (
    <PracticeSetView
      locale={locale}
      set={{ ...set, questions }}
      query={shortSet ? shortSetQuery(target, round) : undefined}
      section={section}
      exitHref="/toeic"
      next={{ href: `/toeic/practice/${toeicPartSlug(nextPart)}`, label: t(`parts.${nextPart}.name`) }}
      readingAudio={false}
    />
  );
}
