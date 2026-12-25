import { DEFAULT_LANGUAGE, type LanguageCode } from "../../i18n/languages.ts";
import { SITE_ORIGIN, plainText, type UtmSource } from "../captions.ts";
import { CARD_COPY } from "../copy.ts";
import { MUNCH_COPY, MUNCH_TYPE_LABELS } from "./copy.ts";
import type { MunchQuestion } from "./pick.ts";

export const TITLE_LIMIT = 100;

export type MunchCaption = { title: string; description: string; tags: string[] };

const LANGUAGE_TAGS: Readonly<Record<LanguageCode, readonly string[]>> = {
  en: ["LearnJapanese", "StudyJapanese"],
  ja: ["日本語能力試験", "日本語勉強"],
  zh: ["日语学习", "日语能力考"],
  vi: ["HocTiengNhat", "LuyenThiJLPT"],
};

export function diagnosticUrl(question: MunchQuestion, language: LanguageCode, source: UtmSource): string {
  const prefix = language === DEFAULT_LANGUAGE ? "" : `/${language}`;
  const url = new URL(`${SITE_ORIGIN}${prefix}/jlpt/${question.level}/diagnostic`);
  url.searchParams.set("utm_source", source);
  url.searchParams.set("utm_medium", "social");
  url.searchParams.set("utm_campaign", "munch");
  url.searchParams.set("utm_content", question.id.toLowerCase());
  return url.toString();
}

export function munchCaption(question: MunchQuestion, language: LanguageCode, source: UtmSource): MunchCaption {
  const copy = MUNCH_COPY[language];
  const level = question.level.toUpperCase();
  const tags = ["JLPT", `JLPT${level}`, ...LANGUAGE_TAGS[language]];
  return {
    title: `JLPT ${level} ${MUNCH_TYPE_LABELS[language][question.questionType]} | ${copy.question}`,
    description: [
      CARD_COPY[question.questionType].hook[language],
      plainText(question.stem),
      "",
      `${copy.cta(level)} · ${copy.note}`,
      diagnosticUrl(question, language, source),
      "",
      tags.map((tag) => `#${tag}`).join(" "),
    ].join("\n"),
    tags,
  };
}
