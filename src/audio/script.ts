import { parseMarkup, type MarkupNode } from "../content/markup.ts";
import { EXAMS, type ExamId } from "../domain/exams.ts";
import { parseLevel, type Level } from "../domain/jlpt.ts";

export type VoiceRole = "narrator" | "male" | "male2" | "female" | "female2";

export type SpeechLanguage = "ja" | "en";

export type Accent = "US" | "GB" | "AU";

export type ScriptSegment =
  | { kind: "speech"; role: VoiceRole; text: string; accent?: Accent }
  | { kind: "pause"; seconds: number };

export type ScriptResult = { ok: true; segments: ScriptSegment[] } | { ok: false; message: string };

export const VOICES: Readonly<Record<VoiceRole, string>> = {
  narrator: "ja-JP-Chirp3-HD-Kore",
  male: "ja-JP-Chirp3-HD-Charon",
  male2: "ja-JP-Chirp3-HD-Fenrir",
  female: "ja-JP-Chirp3-HD-Aoede",
  female2: "ja-JP-Chirp3-HD-Leda",
};

const ENGLISH_VOICE_NAMES: Readonly<Record<VoiceRole, string>> = {
  narrator: "Kore",
  male: "Charon",
  male2: "Fenrir",
  female: "Aoede",
  female2: "Leda",
};

const ACCENT_LOCALES: Readonly<Record<Accent, string>> = { US: "en-US", GB: "en-GB", AU: "en-AU" };

export const VOICE_TABLES: Readonly<Record<SpeechLanguage, unknown>> = {
  ja: VOICES,
  en: { names: ENGLISH_VOICE_NAMES, locales: ACCENT_LOCALES },
};

export function speechVoice(language: SpeechLanguage, segment: { role: VoiceRole; accent?: Accent }): { languageCode: string; name: string } {
  if (language === "ja") return { languageCode: "ja-JP", name: VOICES[segment.role] };
  const locale = ACCENT_LOCALES[segment.accent ?? "US"];
  return { languageCode: locale, name: `${locale}-Chirp3-HD-${ENGLISH_VOICE_NAMES[segment.role]}` };
}

export const DIALOGUE_GAP_SECONDS: Readonly<Record<Level, number>> = {
  n1: 0.55,
  n2: 0.6,
  n3: 0.65,
  n4: 0.75,
  n5: 0.85,
};

export const PAUSE_SECONDS = {
  lead: 0.3,
  tail: 0.5,
  afterSetup: 1.8,
  beforeQuestion: 1.5,
  beforeChoiceNumber: 2.0,
  afterChoiceNumber: 1.0,
  paragraph: 1.0,
} as const;

const SPEAKER_ROLES: Readonly<Record<string, VoiceRole>> = {
  ナレーター: "narrator",
  男: "male",
  男1: "male",
  男の人: "male",
  父: "male",
  先生: "male",
  店の人: "male",
  男2: "male2",
  女: "female",
  女1: "female",
  女の人: "female",
  母: "female",
  学生: "female",
  女2: "female2",
  娘: "female2",
};

const ALTERNATE_ROLES: Readonly<Partial<Record<VoiceRole, VoiceRole>>> = {
  male: "male2",
  male2: "male",
  female: "female2",
  female2: "female",
};

function castRole(label: string, role: VoiceRole, cast: Map<string, VoiceRole>): VoiceRole {
  const assigned = cast.get(label);
  if (assigned) return assigned;
  const taken = new Set(cast.values());
  const alternate = ALTERNATE_ROLES[role];
  const free = taken.has(role) && alternate && !taken.has(alternate) ? alternate : role;
  cast.set(label, free);
  return free;
}

const CHOICE_NUMBERS = ["いち", "に", "さん", "よん"];

const ENGLISH_DIALOGUE_GAP_SECONDS = 0.6;

export type ListeningStyle = { language: SpeechLanguage; choiceLabels: readonly string[]; dialogueGap: number };

export function listeningStyle(exam: ExamId, level: string): ListeningStyle {
  if (exam === "jlpt") {
    const jlptLevel: Level = parseLevel(level) ?? "n5";
    return { language: "ja", choiceLabels: CHOICE_NUMBERS, dialogueGap: DIALOGUE_GAP_SECONDS[jlptLevel] };
  }
  if (exam === "toeic") return { language: "en", choiceLabels: ["A", "B", "C", "D"], dialogueGap: ENGLISH_DIALOGUE_GAP_SECONDS };
  if (EXAMS[exam].questionLanguage === "en") {
    return { language: "en", choiceLabels: ["One", "Two", "Three", "Four"], dialogueGap: ENGLISH_DIALOGUE_GAP_SECONDS };
  }
  return { language: "ja", choiceLabels: CHOICE_NUMBERS, dialogueGap: DIALOGUE_GAP_SECONDS.n4 };
}

const englishSpeaker = /^(Narrator|M|W|Man|Woman)\s?([12])?(?:-(US|GB|AU))?$/;

function speakerOf(label: string, language: SpeechLanguage): { role: VoiceRole; accent?: Accent } | null {
  if (language === "ja") {
    const role = SPEAKER_ROLES[label];
    return role ? { role } : null;
  }
  const match = englishSpeaker.exec(label);
  if (!match) return null;
  const [, who, number, accent] = match;
  const male = who === "M" || who === "Man";
  const role: VoiceRole = who === "Narrator" ? "narrator" : male ? (number === "2" ? "male2" : "male") : number === "2" ? "female2" : "female";
  return accent ? { role, accent: accent as Accent } : { role };
}

const englishChoiceLine = /^\(?([A-D1-4])[.)．]\s*(.+)$/;

function choiceIndex(line: string, language: SpeechLanguage): { index: number; text: string } | null {
  const match = (language === "ja" ? choiceLine : englishChoiceLine).exec(line);
  if (!match) return null;
  const label = match[1];
  const index = /[A-D]/.test(label) ? label.charCodeAt(0) - 65 : Number(label) - 1;
  return { index, text: match[2] };
}

const speakerLine = /^([^：:]{1,8})[：:](.*)$/;
const choiceLine = /^([1-4])[.．、]\s*(.+)$/;
const spaceBetweenWideCharacters = /([^ -~]) +(?=[^ -~])/g;

function plainText(nodes: MarkupNode[]): string {
  return nodes
    .map((node) => {
      if (node.kind === "text") return node.text;
      if (node.kind === "ruby") return node.base;
      return plainText(node.children);
    })
    .join("");
}

const fieldSeparator = /(?<=\S)[^\S\u3000]*\u3000\s*(?=\S)/g;

export function spokenText(markup: string): string | null {
  const parsed = parseMarkup(markup);
  if (!parsed.ok) return null;
  return plainText(parsed.nodes)
    .replace(fieldSeparator, "。")
    .replace(/([。．！？!?、，])。/g, "$1")
    .replace(/\s+/g, " ")
    .trim()
    .replace(spaceBetweenWideCharacters, "$1");
}

type Voice = { role: VoiceRole; accent?: Accent };

type Line = Voice & { text: string; choice: number | null };

function gapBetween(previous: Line, next: Line, style: ListeningStyle): number {
  if (next.choice !== null) return PAUSE_SECONDS.beforeChoiceNumber;
  if (previous.role === "narrator" && next.role !== "narrator") return PAUSE_SECONDS.afterSetup;
  if (previous.role !== "narrator" && next.role === "narrator") return PAUSE_SECONDS.beforeQuestion;
  return style.dialogueGap;
}

function parseListeningLines(transcript: string, language: SpeechLanguage): { ok: true; lines: Line[] } | { ok: false; message: string } {
  const lines: Line[] = [];
  const cast = new Map<string, VoiceRole>();
  let current: Voice | null = null;

  for (const [index, raw] of transcript.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (line === "") continue;

    const choice = choiceIndex(line, language);
    if (choice) {
      if (!current) return { ok: false, message: `line ${index + 1}: choice before any speaker` };
      const text = spokenText(choice.text);
      if (!text) return { ok: false, message: `line ${index + 1}: invalid markup` };
      lines.push({ ...current, text, choice: choice.index + 1 });
      continue;
    }
    if (line.startsWith("（") || line.startsWith("(")) continue;

    const speaker = speakerLine.exec(line);
    if (!speaker) {
      const expected = language === "ja" ? `"話者：台詞" or "1. 選択肢"` : `"Speaker: line" or "(A) choice"`;
      return { ok: false, message: `line ${index + 1}: expected ${expected}` };
    }
    const label = speaker[1].trim();
    const voice = speakerOf(label, language);
    if (!voice) return { ok: false, message: `line ${index + 1}: unknown speaker "${label}"` };
    if (language === "ja") voice.role = castRole(label, voice.role, cast);
    current = voice;
    if (speaker[2].trim() === "") continue;

    const text = spokenText(speaker[2]);
    if (!text) return { ok: false, message: `line ${index + 1}: invalid markup` };
    lines.push({ ...voice, text, choice: null });
  }

  if (lines.length === 0) return { ok: false, message: "script has no speech" };
  return { ok: true, lines };
}

export function listeningSegments(transcript: string, style: ListeningStyle): ScriptResult {
  const parsed = parseListeningLines(transcript, style.language);
  if (!parsed.ok) return parsed;

  const segments: ScriptSegment[] = [{ kind: "pause", seconds: PAUSE_SECONDS.lead }];
  parsed.lines.forEach((line, index) => {
    const previous = parsed.lines[index - 1];
    if (previous) segments.push({ kind: "pause", seconds: gapBetween(previous, line, style) });
    if (line.choice !== null) {
      segments.push(
        { kind: "speech", role: "narrator", text: style.choiceLabels[line.choice - 1] },
        { kind: "pause", seconds: PAUSE_SECONDS.afterChoiceNumber },
      );
    }
    segments.push(line.accent ? { kind: "speech", role: line.role, text: line.text, accent: line.accent } : { kind: "speech", role: line.role, text: line.text });
  });
  segments.push({ kind: "pause", seconds: PAUSE_SECONDS.tail });
  return { ok: true, segments };
}

export function readingSegments(body: string): ScriptResult {
  const segments: ScriptSegment[] = [{ kind: "pause", seconds: PAUSE_SECONDS.lead }];
  for (const [index, line] of body.split(/\r?\n/).entries()) {
    const text = spokenText(line);
    if (text === null) return { ok: false, message: `line ${index + 1}: invalid markup` };
    if (text === "") continue;
    if (segments.length > 1) segments.push({ kind: "pause", seconds: PAUSE_SECONDS.paragraph });
    segments.push({ kind: "speech", role: "narrator", text });
  }
  if (segments.length === 1) return { ok: false, message: "passage has no text" };
  segments.push({ kind: "pause", seconds: PAUSE_SECONDS.tail });
  return { ok: true, segments };
}

export function phraseSegments(markup: string): ScriptResult {
  const text = spokenText(markup)?.replace(/^[〜～]+|[〜～]+$/g, "");
  if (text === undefined) return { ok: false, message: "invalid markup" };
  if (text === "") return { ok: false, message: "phrase is empty" };
  return {
    ok: true,
    segments: [
      { kind: "pause", seconds: PAUSE_SECONDS.lead },
      { kind: "speech", role: "narrator", text },
      { kind: "pause", seconds: PAUSE_SECONDS.tail },
    ],
  };
}
