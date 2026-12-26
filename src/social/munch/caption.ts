import type { LanguageCode } from "../../i18n/languages.ts";
import { hashtags, plainText, siteUrl, type UtmSource } from "../captions.ts";
import { cardCopy, profileOf } from "../profile.ts";
import { X_LIMIT, xLength } from "../xLength.ts";
import { MUNCH_COPY, XIAOHONGSHU_ENDING } from "./copy.ts";
import type { MunchEdition } from "./editions.ts";
import type { MunchQuestion } from "./pick.ts";

export const TITLE_LIMIT = 100;

export const XIAOHONGSHU_TITLE_LIMIT = 20;

export const MUNCH_PLATFORMS = ["youtube", "instagram", "tiktok", "x", "facebook", "xiaohongshu"] as const;

export type MunchPlatform = (typeof MUNCH_PLATFORMS)[number];

export type MunchCaption = { title: string; description: string; tags: string[] };

export type MunchPost = { platform: MunchPlatform; title: string | null; text: string; tags: string[] };

export function checkUrl(question: MunchQuestion, language: LanguageCode, source: UtmSource): string {
  return siteUrl(language, profileOf(question).munch.path(question), source, "munch", question.id.toLowerCase());
}

type Parts = { prompt: string; stem: string; invite: string; bio: string; tags: string[] };

function captionParts(question: MunchQuestion, language: LanguageCode): Parts {
  const copy = MUNCH_COPY[language];
  const { munch } = profileOf(question);
  return {
    prompt: cardCopy(question).hook[language],
    stem: plainText(question.stem),
    invite: `${munch.cta[language](question)} · ${copy.note}`,
    bio: copy.bio,
    tags: [...munch.tags[language](question)],
  };
}

export function munchCaption(question: MunchQuestion, language: LanguageCode): MunchCaption {
  const profile = profileOf(question);
  const { prompt, stem, invite, tags } = captionParts(question, language);
  return {
    title: `${profile.label(question)} ${profile.typeLabel(question, language)} | ${MUNCH_COPY[language].question}`,
    description: [prompt, stem, "", invite, checkUrl(question, language, "youtube"), "", hashtags(tags)].join("\n"),
    tags,
  };
}

const EXAM_TAGS = 2;

function xText(question: MunchQuestion, language: LanguageCode): string {
  const { prompt, stem, invite, tags } = captionParts(question, language);
  const url = checkUrl(question, language, "x");
  const examTags = hashtags(tags.slice(0, EXAM_TAGS));
  const drafts = [
    [prompt, stem, "", invite, url, "", hashtags(tags)],
    [prompt, stem, "", invite, url, "", examTags],
    [prompt, "", invite, url, "", examTags],
  ].map((lines) => lines.join("\n"));
  return drafts.find((draft) => xLength(draft) <= X_LIMIT) ?? drafts[drafts.length - 1];
}

function xiaohongshuPost(question: MunchQuestion, language: LanguageCode): MunchPost {
  const { prompt, stem, tags } = captionParts(question, language);
  const { cta, note } = XIAOHONGSHU_ENDING;
  return {
    platform: "xiaohongshu",
    title: `${profileOf(question).xiaohongshuLabel(question)} ${prompt}`,
    text: [prompt, stem, "", `${note}。${cta}`, "", hashtags(tags)].join("\n"),
    tags,
  };
}

export function munchPosts(question: MunchQuestion, { language, showsDomain }: MunchEdition): MunchPost[] {
  if (!showsDomain) return [xiaohongshuPost(question, language)];
  const { prompt, stem, invite, bio, tags } = captionParts(question, language);
  const bioText = [prompt, stem, "", invite, bio, "", hashtags(tags)].join("\n");
  const { title, description } = munchCaption(question, language);
  return [
    { platform: "youtube", title, text: description, tags },
    { platform: "instagram", title: null, text: bioText, tags },
    { platform: "tiktok", title: null, text: bioText, tags },
    { platform: "x", title: null, text: xText(question, language), tags },
    { platform: "facebook", title: null, text: [prompt, stem, "", invite, checkUrl(question, language, "facebook")].join("\n"), tags },
  ];
}
