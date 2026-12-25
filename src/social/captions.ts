import { parseMarkup, type MarkupNode } from "../content/markup.ts";
import type { JlptQuestion } from "../content/model.ts";
import { QUESTION_TYPES, type JlptQuestionType } from "../content/questionTypes.ts";
import { DEFAULT_LANGUAGE, type LanguageCode } from "../i18n/languages.ts";
import en from "../../messages/en.json" with { type: "json" };
import vi from "../../messages/vi.json" with { type: "json" };
import zh from "../../messages/zh.json" with { type: "json" };
import { CARD_COPY, SECTION_TAGS, VIDEO_COPY } from "./copy.ts";
import { IMAGE_SETS, slidePath, videoPath, type ImageSet } from "./files.ts";
import type { CardQuestion, DailyPlan, VideoPlan, VideoQuestion } from "./pick.ts";

export const SITE_ORIGIN = "https://gokaku.me";

export const CHOICE_LABELS = ["A", "B", "C", "D"] as const;

export type UtmSource = "x" | "youtube" | "facebook";

export type Platform = "xiaohongshu" | "instagram" | "x" | "tiktok" | "youtube_shorts" | "instagram_reels";

export type Phase = "post" | "answer";

export type Caption = { platform: Platform; language: LanguageCode; phase: Phase; label: string; text: string };

export const X_LIMIT = 280;

export const X_POLL_OPTION_LIMIT = 25;

const TYPE_LABELS: Record<"en" | "zh" | "vi", Record<JlptQuestionType, string>> = {
  en: en.practice.types,
  zh: zh.practice.types,
  vi: vi.practice.types,
};

export function practiceUrl(language: LanguageCode, question: JlptQuestion, source?: UtmSource): string {
  const prefix = language === DEFAULT_LANGUAGE ? "" : `/${language}`;
  const url = new URL(`${SITE_ORIGIN}${prefix}/jlpt/${question.level}/practice/${question.section.toLowerCase()}`);
  if (source) {
    url.searchParams.set("utm_source", source);
    url.searchParams.set("utm_medium", "social");
    url.searchParams.set("utm_campaign", "daily");
  }
  return url.toString();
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

export function oneLine(text: string, maxLength = 90): string {
  const plain = plainText(text).replace(/\s+/g, " ").trim();
  const sentence = /^.+?(?:[。！？]|[.!?](?=\s|$))/u.exec(plain)?.[0] ?? plain;
  const chars = [...sentence];
  if (chars.length <= maxLength) return sentence;
  let cut = chars.slice(0, maxLength - 1).join("");
  if (/[A-Za-z0-9]$/.test(cut) && /^[A-Za-z0-9]/.test(chars[maxLength - 1] ?? "")) {
    const boundary = cut.lastIndexOf(" ");
    if (boundary > Math.floor(maxLength * 0.6)) cut = cut.slice(0, boundary);
  }
  return `${cut.trimEnd()}…`;
}

const URL_PATTERN = /https?:\/\/\S+/g;

const X_URL_WEIGHT = 23;

function xCharWeight(codePoint: number): number {
  const light =
    codePoint <= 0x10ff ||
    (codePoint >= 0x2000 && codePoint <= 0x200d) ||
    (codePoint >= 0x2010 && codePoint <= 0x201f) ||
    (codePoint >= 0x2032 && codePoint <= 0x2037);
  return light ? 1 : 2;
}

export function xLength(text: string): number {
  const urls = text.match(URL_PATTERN) ?? [];
  const rest = text.replace(URL_PATTERN, "");
  return urls.length * X_URL_WEIGHT + [...rest].reduce((sum, char) => sum + xCharWeight(char.codePointAt(0) ?? 0), 0);
}

function firstFitting(drafts: readonly string[]): string {
  return drafts.find((draft) => xLength(draft) <= X_LIMIT) ?? drafts[drafts.length - 1];
}

function choiceLines(question: JlptQuestion): string[] {
  return question.choices.map((choice, index) => `${CHOICE_LABELS[index]}) ${plainText(choice)}`);
}

function answerLine(question: JlptQuestion): string {
  return `${CHOICE_LABELS[question.answer - 1]}) ${plainText(question.choices[question.answer - 1])}`;
}

function levelTag(question: JlptQuestion): string {
  return question.level.toUpperCase();
}

function typeName(question: JlptQuestion, language: "en" | "zh" | "vi"): string {
  return `${QUESTION_TYPES[question.questionType].name}（${TYPE_LABELS[language][question.questionType]}）`;
}

export function pollOptions(question: JlptQuestion): string[] {
  return question.choices.map((choice, index) => {
    const option = `${CHOICE_LABELS[index]} ${plainText(choice)}`;
    const chars = [...option];
    return chars.length <= X_POLL_OPTION_LIMIT ? option : `${chars.slice(0, X_POLL_OPTION_LIMIT - 1).join("")}…`;
  });
}

function xPost(question: CardQuestion, language: "en" | "ja"): string {
  const level = levelTag(question);
  const hook = CARD_COPY[question.questionType].hook[language];
  const header =
    language === "en"
      ? `JLPT ${level} · ${TYPE_LABELS.en[question.questionType]} (${QUESTION_TYPES[question.questionType].name})\n${hook}`
      : `JLPT ${level}・${QUESTION_TYPES[question.questionType].name}\n${hook}`;
  const call = language === "en" ? "Reply A, B, C or D. Answer in the thread." : "A〜Dで答えてね。答えはスレッドで。";
  const choicesInImage = language === "en" ? "Choices A–D are in the image." : "選択肢A〜Dは画像で。";
  const tags = language === "en" ? `#JLPT #JLPT${level} #LearnJapanese` : `#JLPT #日本語能力試験 #JLPT${level}`;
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
  const level = levelTag(question);
  const explanation = question.explanations[language];
  const head = language === "en" ? `Answer: ${answerLine(question)}` : `正解：${answerLine(question)}`;
  const more = language === "en" ? `More free JLPT ${level} practice: ${url}` : `JLPT ${level}の練習問題（無料）：${url}`;
  return firstFitting([
    explanation ? `${head}\n${oneLine(explanation)}\n\n${more}` : `${head}\n\n${more}`,
    explanation ? `${head}\n${oneLine(explanation, 60)}\n\n${more}` : `${head}\n\n${more}`,
    `${head}\n\n${more}`,
  ]);
}

export function xiaohongshuTitle(question: CardQuestion): string {
  return `${levelTag(question)} ${CARD_COPY[question.questionType].hook.zh}`;
}

function xiaohongshuTags(question: JlptQuestion): string {
  return ["#日语学习", "#JLPT", `#日语${levelTag(question)}`, "#日语能力考", "#每日一题", SECTION_TAGS[question.section].zh, "#日语打卡"].join(
    " ",
  );
}

function xiaohongshuBody(question: CardQuestion): string {
  return [
    `每日一题 · JLPT ${levelTag(question)} · ${typeName(question, "zh")}`,
    "",
    "📌 第 2 张是题目，先自己选，再滑到第 3 张看答案和解析",
    "✍️ 评论区留下你的答案：A / B / C / D",
    "💡 第 4 张是这类题的小技巧",
    "",
    "每天一题，陪你备考到考试日。免费练习网站：主页简介有网址",
    "",
    xiaohongshuTags(question),
  ].join("\n");
}

function instagramBody(question: CardQuestion): string {
  const level = levelTag(question);
  return [
    `${CARD_COPY[question.questionType].hook.en} Daily JLPT ${level} question · ${typeName(question, "en")}`,
    "",
    "Swipe for the question, then the answer and a quick tip.",
    "Comment A, B, C or D before you check slide 3.",
    "",
    "Free practice questions: link in bio.",
    "",
    `#JLPT #JLPT${level} #LearnJapanese #Japanese #JapaneseLanguage ${SECTION_TAGS[question.section].en} #StudyJapanese`,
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

type VideoLanguage = "en" | "zh" | "vi";

const VIDEO_LINES: Record<VideoLanguage, { comment: string; bio: string; more: string; tags: (level: string) => string }> = {
  en: {
    comment: "Comment your answer before the reveal.",
    bio: "Free practice: link in bio.",
    more: "Free practice:",
    tags: (level) => `#JLPT #JLPT${level} #LearnJapanese #JapaneseListening #Japanese`,
  },
  zh: {
    comment: "先在评论区写下答案，再看揭晓。",
    bio: "免费练习：主页简介有网址。",
    more: "免费练习：",
    tags: (level) => `#日语听力 #JLPT #日语${level} #日语学习 #每日一题`,
  },
  vi: {
    comment: "Bình luận đáp án trước khi xem kết quả.",
    bio: "Luyện tập miễn phí: link ở bio.",
    more: "Luyện tập miễn phí:",
    tags: (level) => `#JLPT #JLPT${level} #HocTiengNhat #TiengNhat #NgheTiengNhat`,
  },
};

const VIDEO_LANGUAGES: readonly VideoLanguage[] = ["en", "zh", "vi"];

function videoHead(question: VideoQuestion, language: VideoLanguage): string {
  return `${VIDEO_COPY[question.questionType].hook[language]} JLPT ${levelTag(question)} · ${typeName(question, language)}`;
}

export function videoCaptions(question: VideoQuestion): Caption[] {
  const level = levelTag(question);
  return VIDEO_LANGUAGES.flatMap((language): Caption[] => {
    const lines = VIDEO_LINES[language];
    const head = videoHead(question, language);
    const short = `${head}\n${lines.comment}\n${lines.bio}\n\n${lines.tags(level)}`;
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
        text: `${lines.comment}\n${lines.more} ${shortsUrl}\n\n${lines.tags(level)}`,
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
  return IMAGE_SETS[set].slides.map((slide) => slidePath(question.level, set, slide)).join("、");
}

function xThreadLine(question: CardQuestion, set: ImageSet, label: string): string {
  return `- ${label}：Post 1 配 ${slidePath(question.level, set, "question")}；几小时后 Reply 配 ${slidePath(question.level, set, "answer")}`;
}

function videoSection(video: VideoPlan): string[] {
  if (video.kind === "skipped") return ["## 听力短视频", "", `今天不发视频：${video.reason}`, ""];
  const { question } = video.listening;
  return [
    `## 听力短视频 · JLPT ${levelTag(question)} · ${QUESTION_TYPES[question.questionType].name} · ${question.id}`,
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
      `## JLPT ${levelTag(question)} · ${QUESTION_TYPES[question.questionType].name} · ${question.id}`,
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
