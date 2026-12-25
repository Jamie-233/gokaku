import { DEFAULT_LANGUAGE, type LanguageCode } from "../../i18n/languages.ts";
import { SITE_ORIGIN, X_LIMIT, plainText, xLength, type UtmSource } from "../captions.ts";
import { CARD_COPY } from "../copy.ts";
import { MUNCH_COPY, MUNCH_TYPE_LABELS } from "./copy.ts";
import type { MunchEdition } from "./editions.ts";
import type { MunchQuestion } from "./pick.ts";

export const TITLE_LIMIT = 100;

export const XIAOHONGSHU_TITLE_LIMIT = 20;

export const MUNCH_PLATFORMS = ["youtube", "instagram", "tiktok", "x", "facebook", "xiaohongshu"] as const;

export type MunchPlatform = (typeof MUNCH_PLATFORMS)[number];

export type MunchCaption = { title: string; description: string; tags: string[] };

export type MunchPost = { platform: MunchPlatform; title: string | null; text: string; tags: string[] };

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

type Parts = { level: string; prompt: string; stem: string; invite: string; bio: string; tags: string[]; hashtags: string };

function captionParts(question: MunchQuestion, language: LanguageCode): Parts {
  const copy = MUNCH_COPY[language];
  const level = question.level.toUpperCase();
  const tags = ["JLPT", `JLPT${level}`, ...LANGUAGE_TAGS[language]];
  return {
    level,
    prompt: CARD_COPY[question.questionType].hook[language],
    stem: plainText(question.stem),
    invite: `${copy.cta(level)} · ${copy.note}`,
    bio: copy.bio,
    tags,
    hashtags: tags.map((tag) => `#${tag}`).join(" "),
  };
}

export function munchCaption(question: MunchQuestion, language: LanguageCode): MunchCaption {
  const { level, prompt, stem, invite, tags, hashtags } = captionParts(question, language);
  return {
    title: `JLPT ${level} ${MUNCH_TYPE_LABELS[language][question.questionType]} | ${MUNCH_COPY[language].question}`,
    description: [prompt, stem, "", invite, diagnosticUrl(question, language, "youtube"), "", hashtags].join("\n"),
    tags,
  };
}

function xText(question: MunchQuestion, language: LanguageCode): string {
  const { level, prompt, stem, invite, hashtags } = captionParts(question, language);
  const url = diagnosticUrl(question, language, "x");
  const drafts = [
    [prompt, stem, "", invite, url, "", hashtags],
    [prompt, stem, "", invite, url, "", `#JLPT #JLPT${level}`],
    [prompt, "", invite, url, "", `#JLPT #JLPT${level}`],
  ].map((lines) => lines.join("\n"));
  return drafts.find((draft) => xLength(draft) <= X_LIMIT) ?? drafts[drafts.length - 1];
}

export function munchPosts(question: MunchQuestion, { language, showsDomain }: MunchEdition): MunchPost[] {
  const { level, prompt, stem, invite, bio, tags, hashtags } = captionParts(question, language);
  const bioText = [prompt, stem, "", invite, bio, "", hashtags].join("\n");
  if (!showsDomain) return [{ platform: "xiaohongshu", title: `${level} ${prompt}`, text: bioText, tags }];
  const { title, description } = munchCaption(question, language);
  return [
    { platform: "youtube", title, text: description, tags },
    { platform: "instagram", title: null, text: bioText, tags },
    { platform: "tiktok", title: null, text: bioText, tags },
    { platform: "x", title: null, text: xText(question, language), tags },
    { platform: "facebook", title: null, text: [prompt, stem, "", invite, diagnosticUrl(question, language, "facebook")].join("\n"), tags },
  ];
}
