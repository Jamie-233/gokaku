import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { examPickerEntries } from "@/domain/examUi";
import type { ExamId } from "@/domain/exams";
import { examHomeHref } from "@/practice/examContext";
import { absoluteUrl } from "./site";

export function openExams(locale: Locale): ExamId[] {
  return examPickerEntries(locale, {}).flatMap(({ exam, kind }) => (kind === "live" ? [exam] : []));
}

export async function openExamList(locale: Locale) {
  const t = await getTranslations({ locale, namespace: "play.exams" });
  return {
    "@type": "ItemList",
    itemListElement: openExams(locale).map((exam, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: t(exam),
      url: absoluteUrl(locale, examHomeHref(exam)),
    })),
  };
}
