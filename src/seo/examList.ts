import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { orderedExams } from "@/domain/examUi";
import { examHomeHref } from "@/practice/examContext";
import { absoluteUrl } from "./site";

export async function openExamList(locale: Locale) {
  const t = await getTranslations({ locale, namespace: "play.exams" });
  return {
    "@type": "ItemList",
    itemListElement: orderedExams(locale).live.map((exam, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: t(exam),
      url: absoluteUrl(locale, examHomeHref(exam)),
    })),
  };
}
