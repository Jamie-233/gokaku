import { BRAND_TEXT, WASURE_SVG } from "../brand/wasureSvg.ts";
import type { ExamId } from "../domain/exams.ts";
import { pickExplanation, type Explanations, type LanguageCode } from "../i18n/languages.ts";
import { CLOSING_LINE } from "../social/copy.ts";

export type SocialQuestion = {
  id: string;
  exam: ExamId;
  label: string;
  tags: Record<LanguageCode, readonly string[]>;
  markers: readonly string[];
  stem: string;
  choices: string[];
  answer: number;
  explanations: Explanations;
  transcript: string | null;
};

export type SlideKind = "question" | "answer" | "cta";

export function stripMarkupPlain(text: string): string {
  return text
    .replace(/\{([^|{}]+)\|[^|{}]+\}/g, "$1")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const LATIN_WIDTH = 0.55;

const WRAP_UNIT = /[\u0021-\u2fff]+\s*|./gu;

function lineWidth(text: string): number {
  return [...text.trimEnd()].reduce((sum, char) => sum + (char < "\u2000" ? LATIN_WIDTH : 1), 0);
}

function wrapLines(text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const unit of text.replace(/\s+/g, " ").trim().match(WRAP_UNIT) ?? []) {
    if (current !== "" && lineWidth(current + unit) > maxWidth) {
      lines.push(current.trim());
      current = "";
    }
    current += unit;
  }
  if (current.trim()) lines.push(current.trim());
  return lines.slice(0, maxLines);
}

function formatSrtTime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.round((seconds - Math.floor(seconds)) * 1000);
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

const COPY: Record<LanguageCode, { hook: string; practice: string; answerLabel: string }> = {
  en: { hook: "Can you pass this {label} question in 5 seconds?", practice: "Free practice at gokaku.me", answerLabel: "Answer" },
  ja: { hook: "{label}、5秒で正解できますか？", practice: "無料で練習：gokaku.me", answerLabel: "正解" },
  zh: { hook: "这道 {label} 题，5 秒内能选对吗？", practice: "免费练习：gokaku.me", answerLabel: "正确答案" },
  vi: { hook: "Bạn có giải đúng câu {label} này trong 5 giây không?", practice: "Luyện miễn phí tại gokaku.me", answerLabel: "Đáp án" },
};

const SITE_TAG = "gokakume";

function studioCopy(question: SocialQuestion, language: LanguageCode) {
  const { hook, practice, answerLabel } = COPY[language];
  const separator = language === "ja" || language === "zh" ? "" : " ";
  return {
    hook: hook.replace("{label}", question.label),
    closing: CLOSING_LINE[language].join(separator),
    practice,
    answerLabel,
    tags: [...question.tags[language], SITE_TAG].map((tag) => `#${tag}`).join(" "),
  };
}

function answerMarker(question: SocialQuestion): string {
  return question.markers[question.answer - 1] ?? String(question.answer);
}

export function buildInstagramCaption(question: SocialQuestion, language: LanguageCode): string {
  const copy = studioCopy(question, language);
  const stem = stripMarkupPlain(question.stem);
  const choices = question.choices.map((choice, index) => `${question.markers[index]}. ${stripMarkupPlain(choice)}`).join("\n");
  const explanation = pickExplanation(question.explanations, language);
  const answerText = stripMarkupPlain(question.choices[question.answer - 1] ?? "");

  return [
    copy.hook,
    "",
    stem,
    choices,
    "",
    `↓ ${copy.answerLabel}: ${answerMarker(question)}. ${answerText}`,
    explanation ? stripMarkupPlain(explanation.text) : "",
    "",
    copy.closing,
    copy.practice,
    "",
    copy.tags,
  ]
    .filter((line, index, arr) => !(line === "" && arr[index - 1] === ""))
    .join("\n");
}

export function buildYouTubeShortsScript(question: SocialQuestion, language: LanguageCode): string {
  const copy = studioCopy(question, language);
  const stem = stripMarkupPlain(question.stem);
  const choices = question.choices.map((choice, index) => `${question.markers[index]}) ${stripMarkupPlain(choice)}`).join("  ");
  const explanation = pickExplanation(question.explanations, language);
  const answerChoice = stripMarkupPlain(question.choices[question.answer - 1] ?? "");

  return [
    `[00:00 - 00:03 | HOOK]`,
    copy.hook,
    "",
    `[00:03 - 00:12 | QUESTION + 5s COUNTDOWN]`,
    stem,
    choices,
    ...(question.transcript ? ["", `Transcript: ${stripMarkupPlain(question.transcript)}`] : []),
    "",
    `[00:12 - 00:25 | ANSWER & EXPLANATION]`,
    `${copy.answerLabel}: ${answerMarker(question)} — ${answerChoice}`,
    explanation ? stripMarkupPlain(explanation.text) : "",
    "",
    `[00:25 - 00:30 | CTA]`,
    copy.closing,
    copy.practice,
  ].join("\n");
}

export function buildYouTubeSrt(question: SocialQuestion, language: LanguageCode): string {
  const copy = studioCopy(question, language);
  const stem = stripMarkupPlain(question.stem);
  const answerChoice = stripMarkupPlain(question.choices[question.answer - 1] ?? "");
  const explanation = pickExplanation(question.explanations, language);

  const cues: { start: number; end: number; text: string }[] = [
    { start: 0, end: 3, text: copy.hook },
    { start: 3, end: 11, text: stem || stripMarkupPlain(question.transcript ?? "") },
    { start: 11, end: 16, text: `${copy.answerLabel}: ${answerMarker(question)}. ${answerChoice}` },
    { start: 16, end: 25, text: explanation ? stripMarkupPlain(explanation.text) : answerChoice },
    { start: 25, end: 30, text: `${copy.closing}\n${copy.practice}` },
  ];

  return cues
    .map(
      (cue, index) =>
        `${index + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${cue.text}\n`,
    )
    .join("\n");
}

export function buildInstagramSlideSvg(question: SocialQuestion, slide: SlideKind, language: LanguageCode): string {
  const copy = studioCopy(question, language);
  const stem = stripMarkupPlain(question.stem);
  const explanation = pickExplanation(question.explanations, language);
  const answerChoice = stripMarkupPlain(question.choices[question.answer - 1] ?? "");

  const pillWidth = Math.max(196, question.label.length * 17 + 56);
  const header = `
    <rect x="0" y="0" width="1080" height="1350" fill="#FAF8F4"/>
    <rect x="48" y="48" width="984" height="1254" rx="44" fill="#FFFFFF" stroke="#1C2333" stroke-width="5"/>
    <rect x="96" y="102" width="${pillWidth}" height="58" rx="29" fill="${BRAND_TEXT}"/>
    <text x="${96 + pillWidth / 2}" y="140" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="800" fill="#FFFFFF">${escapeXml(question.label)}</text>
    <text x="984" y="142" text-anchor="end" font-family="sans-serif" font-size="30" font-weight="800" fill="#1C2333">gokaku<tspan fill="${BRAND_TEXT}">.me</tspan></text>
  `;

  if (slide === "question") {
    const stemLines = wrapLines(stem, 18, 5);
    const stemSvg = stemLines
      .map(
        (line, i) =>
          `<text x="96" y="${300 + i * 74}" font-family="sans-serif" font-size="48" font-weight="700" fill="#1C2333">${escapeXml(line)}</text>`,
      )
      .join("");
    const choicesSvg = question.choices
      .map((choice, i) => {
        const y = 640 + i * 132;
        return `
          <rect x="96" y="${y}" width="888" height="104" rx="24" fill="#FAF8F4" stroke="#1C2333" stroke-width="3.5"/>
          <circle cx="152" cy="${y + 52}" r="28" fill="#1C2333"/>
          <text x="152" y="${y + 62}" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="800" fill="#FFFFFF">${escapeXml(question.markers[i])}</text>
          <text x="204" y="${y + 64}" font-family="sans-serif" font-size="38" font-weight="600" fill="#1C2333">${escapeXml(wrapLines(stripMarkupPlain(choice), 20, 1)[0] ?? "")}</text>
        `;
      })
      .join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350" width="1080" height="1350">${header}${stemSvg}${choicesSvg}<text x="540" y="1230" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="700" fill="#606D85">${escapeXml(copy.hook)}</text></svg>`;
  }

  if (slide === "answer") {
    const expLines = wrapLines(explanation ? stripMarkupPlain(explanation.text) : "", 22, 8);
    const expSvg = expLines
      .map(
        (line, i) =>
          `<text x="108" y="${620 + i * 64}" font-family="sans-serif" font-size="38" font-weight="500" fill="#3F4A61">${escapeXml(line)}</text>`,
      )
      .join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350" width="1080" height="1350">${header}
      <rect x="96" y="250" width="888" height="230" rx="32" fill="#E7F8F3" stroke="#1F8A70" stroke-width="4"/>
      <text x="140" y="325" font-family="sans-serif" font-size="30" font-weight="800" fill="#1F8A70">${escapeXml(copy.answerLabel)}</text>
      <text x="140" y="425" font-family="sans-serif" font-size="60" font-weight="800" fill="#1C2333">${answerMarker(question)}. ${escapeXml(wrapLines(answerChoice, 12, 1)[0] ?? "")}</text>
      ${expSvg}
      <text x="540" y="1230" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="700" fill="${BRAND_TEXT}">gokaku.me</text>
    </svg>`;
  }

  const ctaSvg = CLOSING_LINE[language]
    .map(
      (line, i) =>
        `<text x="540" y="${730 + i * 74}" text-anchor="middle" font-family="sans-serif" font-size="48" font-weight="800" fill="#1C2333">${escapeXml(line)}</text>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350" width="1080" height="1350">${header}
    <g transform="translate(330 210) scale(1.75)">${WASURE_SVG.hero}</g>
    ${ctaSvg}
    <rect x="270" y="1010" width="540" height="104" rx="28" fill="${BRAND_TEXT}" stroke="#1C2333" stroke-width="5"/>
    <text x="540" y="1077" text-anchor="middle" font-family="sans-serif" font-size="44" font-weight="800" fill="#FFFFFF">gokaku.me</text>
  </svg>`;
}
