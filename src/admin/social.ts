import type { Level, Section } from "../domain/jlpt.ts";
import { pickExplanation, type Explanations, type LanguageCode } from "../i18n/languages.ts";

export type SocialQuestion = {
  id: string;
  level: Level;
  section: Section;
  questionType: string;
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

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const clean = text.replace(/\r?\n/g, " ").trim();
  if (!clean) return [];
  const lines: string[] = [];
  let current = "";
  for (const char of clean) {
    current += char;
    if (current.length >= maxChars) {
      lines.push(current.trim());
      current = "";
      if (lines.length >= maxLines) break;
    }
  }
  if (current.trim() && lines.length < maxLines) lines.push(current.trim());
  return lines;
}

function formatSrtTime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.round((seconds - Math.floor(seconds)) * 1000);
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

const HOOKS: Record<LanguageCode, { hook: string; cta: string; answerLabel: string; tags: string }> = {
  en: {
    hook: "Can you pass this JLPT {level} question in 5 seconds?",
    cta: "Try today's 5-question omikuji free at gokaku.me",
    answerLabel: "Answer",
    tags: "#JLPT #LearnJapanese #JapaneseGrammar #StudyJapanese #gokakume",
  },
  ja: {
    hook: "JLPT {level}、5秒で正解できますか？",
    cta: "gokaku.me で今日のおみくじ5問に挑戦！",
    answerLabel: "正解",
    tags: "#JLPT #日本語能力試験 #日本語勉強 #合格 #gokakume",
  },
  zh: {
    hook: "这道 JLPT {level} 题，5 秒内能选对吗？",
    cta: "来 gokaku.me 免费刷今日御神签 5 题，马上看解析！",
    answerLabel: "正确答案",
    tags: "#JLPT #日语学习 #日语能力考 #N2备考 #gokakume",
  },
  vi: {
    hook: "Bạn có giải đúng câu JLPT {level} này trong 5 giây không?",
    cta: "Luyện miễn phí 5 câu mỗi ngày tại gokaku.me!",
    answerLabel: "Đáp án",
    tags: "#JLPT #HocTiengNhat #LuyenThiJLPT #gokakume",
  },
};

export function buildInstagramCaption(question: SocialQuestion, language: LanguageCode): string {
  const copy = HOOKS[language];
  const level = question.level.toUpperCase();
  const stem = stripMarkupPlain(question.stem);
  const choices = question.choices.map((choice, index) => `${index + 1}. ${stripMarkupPlain(choice)}`).join("\n");
  const explanation = pickExplanation(question.explanations, language);
  const answerText = stripMarkupPlain(question.choices[question.answer - 1] ?? "");

  return [
    copy.hook.replace("{level}", level),
    "",
    stem,
    choices,
    "",
    `↓ ${copy.answerLabel}: ${question.answer}. ${answerText}`,
    explanation ? stripMarkupPlain(explanation.text) : "",
    "",
    copy.cta,
    "",
    `${copy.tags} #JLPT${level}`,
  ]
    .filter((line, index, arr) => !(line === "" && arr[index - 1] === ""))
    .join("\n");
}

export function buildYouTubeShortsScript(question: SocialQuestion, language: LanguageCode): string {
  const copy = HOOKS[language];
  const level = question.level.toUpperCase();
  const stem = stripMarkupPlain(question.stem);
  const choices = question.choices.map((choice, index) => `${index + 1}) ${stripMarkupPlain(choice)}`).join("  ");
  const explanation = pickExplanation(question.explanations, language);
  const answerChoice = stripMarkupPlain(question.choices[question.answer - 1] ?? "");

  return [
    `[00:00 - 00:03 | HOOK]`,
    copy.hook.replace("{level}", level),
    "",
    `[00:03 - 00:12 | QUESTION + 5s COUNTDOWN]`,
    stem,
    choices,
    ...(question.transcript ? ["", `Transcript: ${stripMarkupPlain(question.transcript)}`] : []),
    "",
    `[00:12 - 00:25 | ANSWER & EXPLANATION]`,
    `${copy.answerLabel}: ${question.answer} — ${answerChoice}`,
    explanation ? stripMarkupPlain(explanation.text) : "",
    "",
    `[00:25 - 00:30 | CTA]`,
    copy.cta,
  ].join("\n");
}

export function buildYouTubeSrt(question: SocialQuestion, language: LanguageCode): string {
  const copy = HOOKS[language];
  const level = question.level.toUpperCase();
  const stem = stripMarkupPlain(question.stem);
  const answerChoice = stripMarkupPlain(question.choices[question.answer - 1] ?? "");
  const explanation = pickExplanation(question.explanations, language);

  const cues: { start: number; end: number; text: string }[] = [
    { start: 0, end: 3, text: copy.hook.replace("{level}", level) },
    { start: 3, end: 11, text: stem || stripMarkupPlain(question.transcript ?? "") },
    { start: 11, end: 16, text: `${copy.answerLabel}: ${question.answer}. ${answerChoice}` },
    { start: 16, end: 25, text: explanation ? stripMarkupPlain(explanation.text) : answerChoice },
    { start: 25, end: 30, text: copy.cta },
  ];

  return cues
    .map(
      (cue, index) =>
        `${index + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${cue.text}\n`,
    )
    .join("\n");
}

export function buildInstagramSlideSvg(question: SocialQuestion, slide: SlideKind, language: LanguageCode): string {
  const copy = HOOKS[language];
  const level = question.level.toUpperCase();
  const stem = stripMarkupPlain(question.stem);
  const explanation = pickExplanation(question.explanations, language);
  const answerChoice = stripMarkupPlain(question.choices[question.answer - 1] ?? "");

  const header = `
    <rect x="0" y="0" width="1080" height="1350" fill="#FAF8F4"/>
    <rect x="48" y="48" width="984" height="1254" rx="44" fill="#FFFFFF" stroke="#1C2333" stroke-width="5"/>
    <rect x="96" y="102" width="196" height="58" rx="29" fill="#E1312F"/>
    <text x="194" y="140" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="800" fill="#FFFFFF">JLPT ${escapeXml(level)}</text>
    <text x="984" y="142" text-anchor="end" font-family="sans-serif" font-size="30" font-weight="800" fill="#1C2333">gokaku<tspan fill="#E1312F">.me</tspan></text>
  `;

  if (slide === "question") {
    const stemLines = wrapLines(stem, 20, 4);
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
          <text x="152" y="${y + 62}" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="800" fill="#FFFFFF">${i + 1}</text>
          <text x="204" y="${y + 64}" font-family="sans-serif" font-size="38" font-weight="600" fill="#1C2333">${escapeXml(stripMarkupPlain(choice).slice(0, 26))}</text>
        `;
      })
      .join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350" width="1080" height="1350">${header}${stemSvg}${choicesSvg}<text x="540" y="1230" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="700" fill="#606D85">${escapeXml(copy.hook.replace("{level}", level))}</text></svg>`;
  }

  if (slide === "answer") {
    const expLines = wrapLines(explanation ? stripMarkupPlain(explanation.text) : "", 26, 7);
    const expSvg = expLines
      .map(
        (line, i) =>
          `<text x="108" y="${620 + i * 64}" font-family="sans-serif" font-size="38" font-weight="500" fill="#3F4A61">${escapeXml(line)}</text>`,
      )
      .join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350" width="1080" height="1350">${header}
      <rect x="96" y="250" width="888" height="230" rx="32" fill="#E7F8F3" stroke="#1F8A70" stroke-width="4"/>
      <text x="140" y="325" font-family="sans-serif" font-size="30" font-weight="800" fill="#1F8A70">${escapeXml(copy.answerLabel)}</text>
      <text x="140" y="425" font-family="sans-serif" font-size="60" font-weight="800" fill="#1C2333">${question.answer}. ${escapeXml(answerChoice.slice(0, 18))}</text>
      ${expSvg}
      <text x="540" y="1230" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="700" fill="#E1312F">gokaku.me</text>
    </svg>`;
  }

  const ctaLines = wrapLines(copy.cta, 22, 3);
  const ctaSvg = ctaLines
    .map(
      (line, i) =>
        `<text x="540" y="${730 + i * 74}" text-anchor="middle" font-family="sans-serif" font-size="48" font-weight="800" fill="#1C2333">${escapeXml(line)}</text>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350" width="1080" height="1350">${header}
    <circle cx="540" cy="430" r="170" fill="#E1312F" stroke="#1C2333" stroke-width="8"/>
    <ellipse cx="540" cy="400" rx="108" ry="88" fill="#FFF8EE" stroke="#1C2333" stroke-width="6"/>
    <circle cx="492" cy="400" r="24" fill="#1C2333"/>
    <circle cx="588" cy="400" r="24" fill="#1C2333"/>
    <circle cx="499" cy="392" r="7" fill="#FFFFFF"/>
    <circle cx="595" cy="392" r="7" fill="#FFFFFF"/>
    <path d="M510 448 Q540 474 570 448" fill="none" stroke="#1C2333" stroke-width="8" stroke-linecap="round"/>
    <path d="M460 540 Q540 572 620 540" fill="none" stroke="#FBBF24" stroke-width="14" stroke-linecap="round"/>
    ${ctaSvg}
    <rect x="270" y="1010" width="540" height="104" rx="28" fill="#E1312F" stroke="#1C2333" stroke-width="5"/>
    <text x="540" y="1077" text-anchor="middle" font-family="sans-serif" font-size="44" font-weight="800" fill="#FFFFFF">gokaku.me</text>
  </svg>`;
}
