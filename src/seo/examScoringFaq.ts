import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { FaqItem } from "@/components/Faq";
import { EXAM_SCORING, type GuideExam } from "@/domain/examScoring";
import { orderedExams } from "@/domain/examUi";
import { LANGUAGES } from "@/i18n/languages";

const FAQ_KEYS = ["1", "2", "3", "4"] as const;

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
  return FAQ_KEYS.map((key) => ({
    question: t(`${exam}.faq.q${key}`, values),
    answer: t(`${exam}.faq.a${key}`, values),
  }));
}
