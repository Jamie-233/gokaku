import { parseMarkup, type MarkupNode } from "../content/markup.ts";
import { DEFAULT_LANGUAGE, type LanguageCode } from "../i18n/languages.ts";
import { VIDEO_COPY, XIAOHONGSHU_FOLLOW } from "./copy.ts";
import { IMAGE_SETS, slidePath, videoPath, type ImageSet } from "./files.ts";
import type { CardQuestion, DailyPlan, VideoPlan, VideoQuestion } from "./pick.ts";
import { cardCopy, profileOf, questionSlug, type VideoLanguage } from "./profile.ts";
import { X_LIMIT, xLength } from "./xLength.ts";

export const SITE_ORIGIN = "https://gokaku.me";

export const CHOICE_LABELS = ["A", "B", "C", "D"] as const;

export type UtmSource = "x" | "youtube" | "facebook";

export type Platform = "xiaohongshu" | "instagram" | "x" | "tiktok" | "youtube_shorts" | "instagram_reels";

export type Phase = "post" | "answer";

export type Caption = { platform: Platform; language: LanguageCode; phase: Phase; label: string; text: string };

export const X_POLL_OPTION_LIMIT = 25;

export function siteUrl(language: LanguageCode, path: string, source: UtmSource | null, campaign: string, content?: string): string {
  const prefix = language === DEFAULT_LANGUAGE ? "" : `/${language}`;
  const url = new URL(`${SITE_ORIGIN}${prefix}${path}`);
  if (source) {
    url.searchParams.set("utm_source", source);
    url.searchParams.set("utm_medium", "social");
    url.searchParams.set("utm_campaign", campaign);
    if (content) url.searchParams.set("utm_content", content);
  }
  return url.toString();
}

export function practiceUrl(language: LanguageCode, question: CardQuestion, source?: UtmSource): string {
  return siteUrl(language, profileOf(question).practicePath(question), source ?? null, "daily");
}

export function hashtags(tags: readonly string[]): string {
  return tags.map((tag) => `#${tag}`).join(" ");
}

function nodesToText(nodes: readonly MarkupNode[]): string {
  return nodes
    .map((node) => {
      if (node.kind === "text") return node.text;
      if (node.kind === "ruby") return node.base;
      return `【${nodesToText(node.children)}】`;
    })
    .join("");
}

export function plainText(markup: string): string {
  const parsed = parseMarkup(markup);
  return parsed.ok ? nodesToText(parsed.nodes) : markup;
}

const FIRST_SENTENCE = /^.+?(?:[。！？]|(?<!\b(?:Mr|Ms|Mrs|Dr|sth|sb)|\.\.)[.!?](?=\s|$))/u;

export function oneLine(text: string, maxLength = 90): string {
  const plain = plainText(text).replace(/\s+/g, " ").trim();
  const sentence = FIRST_SENTENCE.exec(plain)?.[0] ?? plain;
  const chars = [...sentence];
  if (chars.length <= maxLength) return sentence;
  let cut = chars.slice(0, maxLength - 1).join("");
  if (/[A-Za-z0-9]$/.test(cut) && /^[A-Za-z0-9]/.test(chars[maxLength - 1] ?? "")) {
    const boundary = cut.lastIndexOf(" ");
    if (boundary > Math.floor(maxLength * 0.6)) cut = cut.slice(0, boundary);
  }
  return `${cut.trimEnd()}…`;
}

function firstFitting(drafts: readonly string[]): string {
  return drafts.find((draft) => xLength(draft) <= X_LIMIT) ?? drafts[drafts.length - 1];
}

function choiceLines(question: CardQuestion): string[] {
  return question.choices.map((choice, index) => `${CHOICE_LABELS[index]}) ${plainText(choice)}`);
}

function answerLine(question: CardQuestion): string {
  return `${CHOICE_LABELS[question.answer - 1]}) ${plainText(question.choices[question.answer - 1])}`;
}

function typeName(question: CardQuestion, language: LanguageCode): string {
  const profile = profileOf(question);
  const official = profile.officialTypeName(question);
  const local = profile.typeLabel(question, language);
  return official === null ? local : `${official}（${local}）`;
}

function shortTypeName(question: CardQuestion, language: LanguageCode): string {
  const profile = profileOf(question);
  return profile.officialTypeName(question) ?? profile.typeLabel(question, language);
}

function xHeading(question: CardQuestion, language: "en" | "ja"): string {
  const profile = profileOf(question);
  if (language === "ja") return `${profile.label(question)}・${shortTypeName(question, language)}`;
  const official = profile.officialTypeName(question);
  const local = profile.typeLabel(question, language);
  return `${profile.label(question)} · ${official === null ? local : `${local} (${official})`}`;
}

export function pollOptions(question: CardQuestion): string[] {
  return question.choices.map((choice, index) => {
    const option = `${CHOICE_LABELS[index]} ${plainText(choice)}`;
    const chars = [...option];
    return chars.length <= X_POLL_OPTION_LIMIT ? option : `${chars.slice(0, X_POLL_OPTION_LIMIT - 1).join("")}…`;
  });
}

function xPost(question: CardQuestion, language: "en" | "ja"): string {
  const header = `${xHeading(question, language)}\n${cardCopy(question).hook[language]}`;
  const call = language === "en" ? "Reply A, B, C or D. Answer in the thread." : "A〜Dで答えてね。答えはスレッドで。";
  const choicesInImage = language === "en" ? "Choices A–D are in the image." : "選択肢A〜Dは画像で。";
  const tags = hashtags(profileOf(question).tags.x[language](question));
  const stem = plainText(question.stem);
  const choices = choiceLines(question).join("\n");
  return firstFitting([
    `${header}\n\n${stem}\n\n${choices}\n\n${call}\n${tags}`,
    `${header}\n\n${choices}\n\n${call}\n${tags}`,
    `${header}\n\n${choicesInImage}\n${call}\n${tags}`,
    `${header}\n\n${choicesInImage}\n${call}`,
  ]);
}

function xAnswer(question: CardQuestion, language: "en" | "ja"): string {
  const url = practiceUrl(language, question, "x");
  const label = profileOf(question).label(question);
  const explanation = question.explanations[language];
  const head = language === "en" ? `Answer: ${answerLine(question)}` : `正解：${answerLine(question)}`;
  const more = language === "en" ? `More free ${label} practice: ${url}` : `${label}の練習問題（無料）：${url}`;
  return firstFitting([
    explanation ? `${head}\n${oneLine(explanation)}\n\n${more}` : `${head}\n\n${more}`,
    explanation ? `${head}\n${oneLine(explanation, 60)}\n\n${more}` : `${head}\n\n${more}`,
    `${head}\n\n${more}`,
  ]);
}

export function xiaohongshuTitle(question: CardQuestion): string {
  return `${profileOf(question).xiaohongshuLabel(question)} ${cardCopy(question).hook.zh}`;
}

function xiaohongshuBody(question: CardQuestion): string {
  const profile = profileOf(question);
  return [
    `每日一题 · ${profile.label(question)} · ${typeName(question, "zh")}`,
    "",
    "📌 第 2 张是题目，先自己选，再滑到第 3 张看答案和解析",
    "✍️ 评论区留下你的答案：A / B / C / D",
    "💡 第 4 张是这类题的小技巧",
    "",
    `${XIAOHONGSHU_FOLLOW}，陪你备考到考试日。`,
    "",
    hashtags(profile.tags.xiaohongshu(question)),
  ].join("\n");
}

function instagramBody(question: CardQuestion): string {
  const profile = profileOf(question);
  return [
    `${cardCopy(question).hook.en} Daily ${profile.label(question)} question · ${typeName(question, "en")}`,
    "",
    "Swipe for the question, then the answer and a quick tip.",
    "Comment A, B, C or D before you check slide 3.",
    "",
    "Free practice questions: link in bio.",
    "",
    hashtags(profile.tags.instagram(question)),
  ].join("\n");
}

export function cardCaptions(question: CardQuestion): Caption[] {
  return [
    { platform: "xiaohongshu", language: "zh", phase: "post", label: "标题", text: xiaohongshuTitle(question) },
    { platform: "xiaohongshu", language: "zh", phase: "post", label: "正文", text: xiaohongshuBody(question) },
    { platform: "instagram", language: "en", phase: "post", label: "Caption", text: instagramBody(question) },
    { platform: "x", language: "en", phase: "post", label: "Post 1 (with question image)", text: xPost(question, "en") },
    { platform: "x", language: "en", phase: "post", label: "Poll options (post a poll instead of the image)", text: pollOptions(question).join("\n") },
    { platform: "x", language: "en", phase: "answer", label: "Reply (with answer image, a few hours later)", text: xAnswer(question, "en") },
    { platform: "x", language: "ja", phase: "post", label: "Post 1 (with question image)", text: xPost(question, "ja") },
    { platform: "x", language: "ja", phase: "answer", label: "Reply (with answer image, a few hours later)", text: xAnswer(question, "ja") },
  ];
}

const VIDEO_LINES: Record<VideoLanguage, { comment: string; bio: string; more: string }> = {
  en: {
    comment: "Comment your answer before the reveal.",
    bio: "Free practice: link in bio.",
    more: "Free practice:",
  },
  zh: {
    comment: "先在评论区写下答案，再看揭晓。",
    bio: "免费练习：主页简介有网址。",
    more: "免费练习：",
  },
  vi: {
    comment: "Bình luận đáp án trước khi xem kết quả.",
    bio: "Luyện tập miễn phí: link ở bio.",
    more: "Luyện tập miễn phí:",
  },
};

const VIDEO_LANGUAGES: readonly VideoLanguage[] = ["en", "zh", "vi"];

function videoHead(question: VideoQuestion, language: VideoLanguage): string {
  return `${VIDEO_COPY[question.questionType].hook[language]} ${profileOf(question).label(question)} · ${typeName(question, language)}`;
}

export function videoCaptions(question: VideoQuestion): Caption[] {
  const { listening } = profileOf(question);
  if (!listening) return [];
  return VIDEO_LANGUAGES.flatMap((language): Caption[] => {
    const tags = hashtags(listening.tags[language](question));
    const lines = VIDEO_LINES[language];
    const head = videoHead(question, language);
    const short = `${head}\n${lines.comment}\n${lines.bio}\n\n${tags}`;
    const shortsUrl = practiceUrl(language, question, "youtube");
    return [
      { platform: "tiktok", language, phase: "post", label: "Caption", text: short },
      { platform: "instagram_reels", language, phase: "post", label: "Caption", text: short },
      { platform: "youtube_shorts", language, phase: "post", label: "Title", text: `${head} #Shorts` },
      {
        platform: "youtube_shorts",
        language,
        phase: "post",
        label: "Description",
        text: `${lines.comment}\n${lines.more} ${shortsUrl}\n\n${tags}`,
      },
    ];
  });
}

const PLATFORM_HEADINGS: Record<Platform, string> = {
  xiaohongshu: "小红书",
  instagram: "Instagram",
  x: "X",
  tiktok: "TikTok",
  youtube_shorts: "YouTube Shorts",
  instagram_reels: "Instagram Reels",
};

function captionSections(captions: readonly Caption[]): string[] {
  const lines: string[] = [];
  let heading = "";
  for (const caption of captions) {
    const next = `### ${PLATFORM_HEADINGS[caption.platform]}（${caption.language}）`;
    if (next !== heading) lines.push(next, "");
    heading = next;
    lines.push(`${caption.label}：`, "", "```text", caption.text, "```", "");
  }
  return lines;
}

function imageList(question: CardQuestion, set: ImageSet): string {
  return IMAGE_SETS[set].slides.map((slide) => slidePath(questionSlug(question), set, slide)).join("、");
}

function xThreadLine(question: CardQuestion, set: ImageSet, label: string): string {
  return `- ${label}：Post 1 配 ${slidePath(questionSlug(question), set, "question")}；几小时后 Reply 配 ${slidePath(questionSlug(question), set, "answer")}`;
}

function videoSection(video: VideoPlan): string[] {
  if (video.kind === "skipped") return ["## 听力短视频", "", `今天不发视频：${video.reason}`, ""];
  const { question } = video.listening;
  return [
    `## 听力短视频 · ${profileOf(question).label(question)} · ${shortTypeName(question, "zh")} · ${question.id}`,
    "",
    `- TikTok / YouTube Shorts / Instagram Reels：${videoPath(question.id)}`,
    "",
    ...captionSections(videoCaptions(question)),
  ];
}

export function captionsMarkdown(plan: DailyPlan, video: VideoPlan): string {
  const lines = [`# 每日一题 ${plan.date}`, ""];
  for (const question of plan.cards) {
    lines.push(
      `## ${profileOf(question).label(question)} · ${shortTypeName(question, "zh")} · ${question.id}`,
      "",
      `- 小红书（图文，按顺序上传）：${imageList(question, "xiaohongshu")}`,
      `- Instagram（轮播，按顺序上传）：${imageList(question, "instagram")}`,
      xThreadLine(question, "instagram", "X（en）"),
      xThreadLine(question, "x-ja", "X（ja）"),
      "",
      ...captionSections(cardCaptions(question)),
    );
  }
  lines.push(...videoSection(video));
  return lines.join("\n");
}
