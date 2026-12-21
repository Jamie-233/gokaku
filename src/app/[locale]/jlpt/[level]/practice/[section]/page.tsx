import { dailySet, parseDailyLimit } from "@/practice/dailySet";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { notFound } from "next/navigation";
import { getNow, getTranslations } from "next-intl/server";
import { PracticeSetView } from "@/components/practice/PracticeSetView";
import { parseLevel, parseSection, type Section } from "@/domain/jlpt";
import { resolveLocale } from "@/i18n/locale";
import { isAiFollowupEnabled } from "@/server/aiFollowup";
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
  searchParams,
}: PageProps<"/[locale]/jlpt/[level]/practice/[section]">) {
  const locale = await resolveLocale(params);
  const { level: rawLevel, section: rawSection } = await params;
  const level = parseLevel(rawLevel);
  const section =
    rawSection === rawSection.toLowerCase()
      ? parseSection(rawSection.toUpperCase())
      : null;
  if (!level || !section) notFound();
  const sections = await getTranslations({ locale, namespace: "sections" });
  const nextSection = NEXT_SECTION[section];
  const set = await loadPracticeSet({ exam: "jlpt", level, section, questionTypes: null });
  const limit = parseDailyLimit((await searchParams).daily);
  const questions = limit ? dailySet(set.questions, limit, (await getNow({ locale })).getTime()) : set.questions;
  const exitHref = limit ? `/jlpt/${level}/plan` : `/jlpt/${level}`;

  return (
    <PracticeSetView
      locale={locale}
      set={{ ...set, questions }}
      dailyLimit={limit}
      section={section}
      exitHref={exitHref}
      next={limit ? undefined : { href: `/jlpt/${level}/practice/${nextSection.toLowerCase()}`, label: sections(`${nextSection}.name`) }}
      readingAudio={section === "REA"}
      aiFollowup={await isAiFollowupEnabled()}
    />
  );
}
