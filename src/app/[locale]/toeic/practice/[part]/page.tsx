import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PracticeSetView } from "@/components/practice/PracticeSetView";
import { EXAMS } from "@/domain/exams";
import { TOEIC_PARTS, nextToeicPart, parseToeicPartSlug, toeicPartSlug } from "@/domain/toeic";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { loadPracticeSet } from "@/server/practiceContent";

export const metadata = PRIVATE_PAGE;

export default async function ToeicPracticePage({ params }: PageProps<"/[locale]/toeic/practice/[part]">) {
  const locale = await resolveLocale(params);
  const part = parseToeicPartSlug((await params).part);
  if (part === null) notFound();
  const t = await getTranslations({ locale, namespace: "toeic" });
  const { section, questionTypes } = TOEIC_PARTS[part];
  const set = await loadPracticeSet({ exam: EXAMS.toeic.id, level: "all", section, questionTypes });
  const nextPart = nextToeicPart(part);

  return (
    <PracticeSetView
      locale={locale}
      set={set}
      section={section}
      exitHref="/toeic"
      next={{ href: `/toeic/practice/${toeicPartSlug(nextPart)}`, label: t(`parts.${nextPart}.name`) }}
      readingAudio={false}
    />
  );
}
