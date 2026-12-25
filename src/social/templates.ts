import { parseMarkup, type MarkupNode } from "../content/markup.ts";
import type { JlptQuestion } from "../content/model.ts";
import { QUESTION_TYPES } from "../content/questionTypes.ts";
import { LANGUAGES, pickExplanation, type LanguageCode } from "../i18n/languages.ts";
import { CHOICE_LABELS, oneLine } from "./captions.ts";
import { CARD_COPY, VIDEO_COPY } from "./copy.ts";
import type { CardLanguage, ImageSetSpec } from "./files.ts";
import type { CardQuestion, DailyListening, VideoQuestion } from "./pick.ts";
import type { VideoFrame } from "./timeline.ts";
import { tipFor } from "./tips.ts";

export const CARD_SIZE = { width: 1080, height: 1350 } as const;

export const VIDEO_SIZE = { width: 1080, height: 1920 } as const;

export const FONT_FAMILIES = ["Baloo 2", "M PLUS Rounded 1c", "Noto Sans JP", "Noto Sans SC"] as const;

const FONT_STYLESHEET =
  "https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&family=M+PLUS+Rounded+1c:wght@400;500;700;800&family=Noto+Sans+JP:wght@400;500;700&family=Noto+Sans+SC:wght@400;500;700;800&display=block";

export type Brand = { markSvg: string };

type CardStyle = Pick<ImageSetSpec, "language" | "showsDomain">;

const LABELS = {
  zh: {
    daily: "每日一题",
    swipe: "滑动看题 →",
    answer: "正解",
    explanation: "解析",
    tip: "小技巧",
    cta: "每天一题，陪你备考到考试日",
    ctaSub: "免费练习：主页简介有网址",
  },
  en: {
    daily: "Daily JLPT question",
    swipe: "Swipe for the question →",
    answer: "Answer",
    explanation: "Why",
    tip: "Tip",
    cta: "One question a day, all the way to exam day",
    ctaSub: "Free practice at gokaku.me",
  },
  ja: {
    daily: "毎日1問",
    swipe: "スワイプで問題へ →",
    answer: "正解",
    explanation: "解説",
    tip: "コツ",
    cta: "1日1問、試験の日まで一緒に",
    ctaSub: "無料で練習：gokaku.me",
  },
} as const satisfies Record<CardLanguage, Record<string, string>>;

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function plainNodesLength(nodes: readonly MarkupNode[]): number {
  return nodes.reduce((sum, node) => {
    if (node.kind === "text") return sum + [...node.text].length;
    if (node.kind === "ruby") return sum + [...node.base].length;
    return sum + plainNodesLength(node.children);
  }, 0);
}

function nodesToHtml(nodes: readonly MarkupNode[]): string {
  return nodes
    .map((node) => {
      if (node.kind === "text") return escapeHtml(node.text).replace(/\n/g, "<br>");
      if (node.kind === "ruby") return `<ruby>${escapeHtml(node.base)}<rt>${escapeHtml(node.reading)}</rt></ruby>`;
      const classAttr = plainNodesLength(node.children) <= 8 ? ` class="word"` : "";
      return `<u${classAttr}>${nodesToHtml(node.children)}</u>`;
    })
    .join("");
}

export function markupHtml(markup: string): string {
  const parsed = parseMarkup(markup);
  return parsed.ok ? nodesToHtml(parsed.nodes) : escapeHtml(markup);
}

const STYLE = `
:root {
  --page: #faf8f4; --card: #ffffff; --subtle: #f3efe7; --ink: #1a2130; --ink-2: #4e596c; --muted: #768196;
  --accent: #e1312f; --accent-soft: #fdeceb; --highlight: #fdecc8; --line: rgba(26, 33, 48, 0.11); --line-strong: rgba(26, 33, 48, 0.18);
  --ok: #1f8a70; --ok-soft: #e7f8f3;
  --display: "Baloo 2", "M PLUS Rounded 1c", sans-serif;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: var(--w); height: var(--h); overflow: hidden; }
body {
  background: var(--page); color: var(--ink);
  font-family: "M PLUS Rounded 1c", "Noto Sans JP", sans-serif;
  font-weight: 400; -webkit-font-smoothing: antialiased;
}
:lang(zh) { font-family: "Noto Sans SC", sans-serif; }
:lang(en) { font-family: "M PLUS Rounded 1c", sans-serif; }
:lang(ja) { font-family: "M PLUS Rounded 1c", "Noto Sans JP", sans-serif; }
.frame { position: relative; width: 100%; height: 100%; display: flex; flex-direction: column; padding: var(--pad); gap: 32px; }
.frame::before { content: ""; position: absolute; inset: 0; background:
  radial-gradient(circle at 100% 0%, rgba(225, 49, 47, 0.08) 0 260px, transparent 261px),
  radial-gradient(circle at 0% 100%, rgba(251, 191, 36, 0.12) 0 220px, transparent 221px); z-index: -1; }
header { display: flex; align-items: center; gap: 16px; }
.pill { display: inline-flex; align-items: center; height: 64px; padding: 0 28px; border-radius: 999px; font-size: 32px; font-weight: 700; letter-spacing: 0.02em; }
.pill.level { background: var(--accent); color: #fff; font-family: var(--display); font-weight: 800; }
.pill.type { background: var(--card); border: 2px solid var(--line-strong); color: var(--ink); }
header .date { margin-left: auto; font-size: 28px; color: var(--muted); font-weight: 600; }
.card { background: var(--card); border: 2px solid var(--line); border-radius: 40px; box-shadow: 0 10px 0 rgba(26, 33, 48, 0.05); }
.prompt { font-size: 34px; color: var(--ink-2); font-weight: 600; }
.fit { flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; gap: 28px; padding-bottom: 12px; }
.stem { padding: 44px 48px; font-size: 1.45em; line-height: 2.1; font-weight: 600; }
.stem.small { font-size: 1em; line-height: 2; color: var(--ink-2); padding: 32px 40px; }
ruby rt { font-size: 0.46em; color: var(--ink-2); font-weight: 500; letter-spacing: 0; }
u { text-decoration: underline; text-decoration-color: var(--accent); text-decoration-thickness: 0.09em; text-underline-offset: 0.28em; }
u.word { white-space: nowrap; }
.choices { list-style: none; display: flex; flex-direction: column; gap: 18px; }
.choices li { display: flex; align-items: center; gap: 26px; padding: 20px 30px; font-size: 1.15em; line-height: 1.75; font-weight: 600; }
.choices .label { flex: none; display: grid; place-items: center; width: 1.9em; height: 1.9em; border-radius: 50%; background: var(--subtle); color: var(--ink); font-family: var(--display); font-weight: 800; font-size: 0.85em; }
.choices li.dim { opacity: 0.42; }
.choices li.correct { background: var(--ok-soft); border-color: var(--ok); border-width: 4px; }
.choices li.correct .label { background: var(--ok); color: #fff; }
.choices .badge { margin-left: auto; flex: none; padding: 6px 18px; border-radius: 999px; background: var(--ok); color: #fff; font-size: 0.6em; font-weight: 700; }
.note { padding: 30px 36px; background: var(--highlight); border-radius: 32px; font-size: 34px; line-height: 1.6; font-weight: 600; }
.note b { display: block; font-size: 26px; color: var(--ink-2); margin-bottom: 8px; letter-spacing: 0.06em; }
footer { display: flex; align-items: center; gap: 14px; font-size: 30px; font-weight: 800; color: var(--ink); font-family: var(--display); }
footer svg { width: 52px; height: 52px; }
footer .me { color: var(--accent); }
footer .tagline { margin-left: auto; font-size: 26px; font-weight: 600; color: var(--muted); font-family: inherit; }
.hero { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 36px; }
.hero .big-level { font-family: var(--display); font-size: 200px; line-height: 1; font-weight: 800; color: var(--accent); letter-spacing: -0.04em; }
.hero h1 { text-wrap: balance; font-size: 96px; line-height: 1.3; font-weight: 800; }
.hero h1:lang(en) { font-family: var(--display); font-size: 92px; line-height: 1.15; letter-spacing: -0.01em; }
.hero .sub { font-size: 40px; line-height: 1.5; color: var(--ink-2); font-weight: 600; }
.hero .mark { position: absolute; right: 70px; bottom: 210px; width: 300px; height: 300px; transform: rotate(8deg); }
.swipe { align-self: flex-start; padding: 22px 40px; border-radius: 999px; background: var(--ink); color: #fff; font-size: 34px; font-weight: 700; }
.hero .pill { align-self: flex-start; }
.tip-text { text-wrap: pretty; font-size: 58px; line-height: 1.65; font-weight: 700; }
.cta { padding: 40px 44px; display: flex; flex-direction: column; gap: 10px; }
.cta strong { font-size: 40px; line-height: 1.4; }
.cta span { font-size: 32px; color: var(--accent); font-weight: 700; }
.safe-top { flex: none; height: 100px; }
.video-body .stem { font-size: 0.85em; line-height: 1.9; padding: 32px 40px; }
.safe-bottom { flex: none; height: 200px; }
.video-title { flex: none; height: 154px; display: flex; align-items: flex-end; font-family: var(--display); font-size: 64px; line-height: 1.2; font-weight: 800; }
.spoken { display: block; margin-bottom: 0.4em; font-size: 1.15em; color: var(--ink); }
.hint { font-size: 0.7em; color: var(--ink-2); }
.slot.fit { flex: none; height: 280px; justify-content: center; gap: 0; }
.slot .note { font-size: 1em; }
.countdown { align-self: center; width: 260px; height: 260px; border-radius: 50%; background: var(--accent); color: #fff; display: grid; place-items: center; font-family: var(--display); font-size: 170px; font-weight: 800; box-shadow: 0 14px 0 rgba(26, 33, 48, 0.12); }
.listen { align-self: flex-start; display: inline-flex; align-items: center; gap: 16px; padding: 20px 36px; border-radius: 999px; background: var(--ink); color: #fff; font-size: 40px; font-weight: 700; }
.listen i { display: inline-flex; gap: 8px; align-items: flex-end; height: 40px; }
.listen i s { display: block; width: 8px; background: #fff; border-radius: 4px; }
`;

export const READY_SELECTOR = "html[data-ready]";

const FIT_SCRIPT = `
document.body.getBoundingClientRect();
document.fonts.ready.then(() => {
  for (const box of document.querySelectorAll(".fit")) {
    let size = Number(box.dataset.size);
    box.style.fontSize = size + "px";
    while (box.scrollHeight > box.clientHeight + 1 && size > 18) {
      size -= 1;
      box.style.fontSize = size + "px";
    }
  }
  document.documentElement.dataset.ready = "true";
});
`;

function page(size: { width: number; height: number }, padding: number, body: string): string {
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><link rel="stylesheet" href="${FONT_STYLESHEET}"><style>:root{--w:${size.width}px;--h:${size.height}px;--pad:${padding}px}${STYLE}</style></head><body>${body}<script>${FIT_SCRIPT}</script></body></html>`;
}

function header(question: JlptQuestion, date: string | null): string {
  const dateHtml = date ? `<span class="date">${escapeHtml(date)}</span>` : "";
  return `<header><span class="pill level">JLPT ${question.level.toUpperCase()}</span><span class="pill type" lang="ja">${escapeHtml(
    QUESTION_TYPES[question.questionType].name,
  )}</span>${dateHtml}</header>`;
}

function footer(brand: Brand, style: CardStyle, tagline: string): string {
  if (!style.showsDomain) {
    return `<footer>${brand.markSvg}<span lang="${style.language}">Gokaku · ${escapeHtml(tagline)}</span></footer>`;
  }
  return `<footer>${brand.markSvg}<span>gokaku<span class="me">.me</span></span><span class="tagline" lang="${style.language}">${escapeHtml(tagline)}</span></footer>`;
}

function choicesHtml(question: JlptQuestion, reveal: { language: CardLanguage } | null): string {
  const items = question.choices
    .map((choice, index) => {
      const correct = index === question.answer - 1;
      const state = reveal ? (correct ? " correct" : " dim") : "";
      const badge = reveal && correct ? `<span class="badge" lang="${reveal.language}">${LABELS[reveal.language].answer}</span>` : "";
      return `<li class="card${state}"><span class="label">${CHOICE_LABELS[index]}</span><span lang="ja">${markupHtml(choice)}</span>${badge}</li>`;
    })
    .join("");
  return `<ol class="choices">${items}</ol>`;
}

function explanationLine(question: JlptQuestion, language: CardLanguage): { language: LanguageCode; text: string } | null {
  const picked = pickExplanation(question.explanations, language);
  return picked ? { language: picked.language, text: oneLine(picked.text, 150) } : null;
}

export function coverCard(question: CardQuestion, date: string, style: CardStyle, brand: Brand): string {
  const { language } = style;
  const labels = LABELS[language];
  const hook = CARD_COPY[question.questionType].hook[language];
  return page(
    CARD_SIZE,
    80,
    `<main class="frame">${header(question, date)}
      <section class="hero">
        <div class="big-level">${question.level.toUpperCase()}</div>
        <h1 lang="${language}">${escapeHtml(hook)}</h1>
        <p class="sub" lang="${language}">${escapeHtml(labels.daily)} · <span lang="ja">${escapeHtml(QUESTION_TYPES[question.questionType].name)}</span></p>
        <span class="swipe" lang="${language}">${escapeHtml(labels.swipe)}</span>
      </section>
      <div class="hero"><div class="mark">${brand.markSvg}</div></div>
      ${footer(brand, style, labels.daily)}</main>`,
  );
}

export function questionCard(question: CardQuestion, date: string, style: CardStyle, brand: Brand): string {
  return page(
    CARD_SIZE,
    72,
    `<main class="frame">${header(question, date)}
      <p class="prompt" lang="ja">${escapeHtml(CARD_COPY[question.questionType].promptJa)}</p>
      <section class="fit" data-size="44">
        <div class="card stem" lang="ja">${markupHtml(question.stem)}</div>
        ${choicesHtml(question, null)}
      </section>
      ${footer(brand, style, LABELS[style.language].daily)}</main>`,
  );
}

export function answerCard(question: CardQuestion, date: string, style: CardStyle, brand: Brand): string {
  const { language } = style;
  const labels = LABELS[language];
  const explanation = explanationLine(question, language);
  const note = explanation
    ? `<div class="note" lang="${explanation.language}"><b lang="${language}">${labels.explanation}${
        explanation.language === language ? "" : ` · ${LANGUAGES[explanation.language].nativeName}`
      }</b>${escapeHtml(explanation.text)}</div>`
    : "";
  return page(
    CARD_SIZE,
    72,
    `<main class="frame">${header(question, date)}
      <section class="fit" data-size="40">
        <div class="card stem small" lang="ja">${markupHtml(question.stem)}</div>
        ${choicesHtml(question, { language })}
      </section>
      ${note}
      ${footer(brand, style, labels.daily)}</main>`,
  );
}

export function tipCard(question: CardQuestion, date: string, style: CardStyle, brand: Brand): string {
  const { language } = style;
  const labels = LABELS[language];
  return page(
    CARD_SIZE,
    80,
    `<main class="frame">${header(question, date)}
      <section class="hero">
        <span class="pill type" lang="${language}">${labels.tip}</span>
        <p class="tip-text" lang="${language}">${escapeHtml(tipFor(question)[language])}</p>
      </section>
      <div class="card cta" lang="${language}"><strong>${escapeHtml(labels.cta)}</strong><span>${escapeHtml(labels.ctaSub)}</span></div>
      ${footer(brand, style, labels.daily)}</main>`,
  );
}

const VIDEO_STYLE: CardStyle = { language: "en", showsDomain: true };

const VIDEO_PROMPT = { ja: "音声を聞いて、最もよい返事を選んでください。", en: "Listen and pick the best reply." } as const;

function promptHtml(listening: DailyListening, frame: VideoFrame): string {
  const { question, spokenPrompt } = listening;
  if (VIDEO_COPY[question.questionType].showsStem) return markupHtml(question.stem);
  const hint = `<span class="hint" lang="en">${escapeHtml(VIDEO_PROMPT.en)}</span>`;
  if (spokenPrompt && frame.kind !== "hook") return `<span class="spoken">${markupHtml(spokenPrompt)}</span>${hint}`;
  return `${escapeHtml(VIDEO_PROMPT.ja)}<br>${hint}`;
}

function listeningBody(listening: DailyListening, frame: VideoFrame): string {
  const reveal = frame.kind === "answer" ? { language: "en" as const } : null;
  return `<section class="fit video-body" data-size="60"><div class="card stem" lang="ja">${promptHtml(listening, frame)}</div>${choicesHtml(
    listening.question,
    reveal,
  )}</section>`;
}

const LISTEN_PILL = `<span class="listen" lang="en"><i><s style="height:18px"></s><s style="height:34px"></s><s style="height:24px"></s></i>Listen</span>`;

function videoSlot(question: VideoQuestion, frame: Exclude<VideoFrame, { kind: "hook" }>): string {
  if (frame.kind === "listen") return LISTEN_PILL;
  if (frame.kind === "countdown") return `<div class="countdown">${frame.count}</div>`;
  const explanation = explanationLine(question, "en");
  return explanation
    ? `<div class="note" lang="${explanation.language}"><b lang="en">Why</b>${escapeHtml(explanation.text)}</div>`
    : "";
}

export function videoFrame(listening: DailyListening, frame: VideoFrame, brand: Brand): string {
  const { question } = listening;
  const hook = VIDEO_COPY[question.questionType].hook;
  if (frame.kind === "hook") {
    return page(
      VIDEO_SIZE,
      80,
      `<main class="frame"><div class="safe-top"></div>${header(question, null)}
        <section class="hero">
          <div class="big-level">${question.level.toUpperCase()}</div>
          <h1 lang="en" style="font-size:120px">${escapeHtml(hook.en)}</h1>
          <p class="sub" lang="ja" style="font-size:60px">${escapeHtml(hook.ja)}</p>
          ${LISTEN_PILL}
        </section>
        <div class="safe-bottom"></div></main>`,
    );
  }
  const title = frame.kind === "answer" ? `Answer: ${CHOICE_LABELS[question.answer - 1]}` : hook.en;
  return page(
    VIDEO_SIZE,
    80,
    `<main class="frame"><div class="safe-top"></div>${header(question, null)}
      <h1 lang="en" class="video-title">${escapeHtml(title)}</h1>
      ${listeningBody(listening, frame)}
      <div class="slot fit" data-size="42">${videoSlot(question, frame)}</div>
      ${footer(brand, VIDEO_STYLE, "Daily JLPT listening")}
      <div class="safe-bottom"></div></main>`,
  );
}
