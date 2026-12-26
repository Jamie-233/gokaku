import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { FaqItem } from "@/components/Faq";
import { EXAM_SCORING, TOEIC_OVERVIEW_FAQ, type GuideExam } from "@/domain/examScoring";
import { orderedExams } from "@/domain/examUi";
import { LANGUAGES } from "@/i18n/languages";

export function formatCheckedOn(locale: Locale, isoDate: string): string {
  return new Intl.DateTimeFormat(LANGUAGES[locale].hreflang, { dateStyle: "long", timeZone: "UTC" }).format(new Date(isoDate));
}

export async function examScoringFaq(locale: Locale, exam: GuideExam): Promise<FaqItem[]> {
  const [t, names] = await Promise.all([
    getTranslations({ locale, namespace: "examScoring" }),
    getTranslations({ locale, namespace: "play.exams" }),
  ]);
  const list = new Intl.ListFormat(LANGUAGES[locale].hreflang, { type: "conjunction" });
  const values = {
    ...EXAM_SCORING[exam].facts,
    openExams: list.format(orderedExams(locale).live.map((id) => names(id))),
  };
  switch (exam) {
    case "toeic":
      return EXAM_SCORING.toeic.faq.map(({ key, sources }) => ({ question: t(`toeic.faq.q${key}`, values), answer: t(`toeic.faq.a${key}`, values), sources }));
    case "itpassport":
      return EXAM_SCORING.itpassport.faq.map(({ key, sources }) => ({ question: t(`itpassport.faq.q${key}`, values), answer: t(`itpassport.faq.a${key}`, values), sources }));
    case "eiken":
      return EXAM_SCORING.eiken.faq.map(({ key, sources }) => ({ question: t(`eiken.faq.q${key}`, values), answer: t(`eiken.faq.a${key}`, values), sources }));
  }
}

export async function toeicOverviewFaq(locale: Locale): Promise<FaqItem[]> {
  const t = await getTranslations({ locale, namespace: "examScoring" });
  return TOEIC_OVERVIEW_FAQ.map(({ key, sources }) => ({ question: t(`toeic.overviewFaq.q${key}`), answer: t(`toeic.overviewFaq.a${key}`), sources }));
}
