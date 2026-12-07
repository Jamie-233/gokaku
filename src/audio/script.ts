import { parseMarkup, type MarkupNode } from "../content/markup.ts";
import type { Level } from "../domain/jlpt.ts";

export type VoiceRole = "narrator" | "male" | "male2" | "female" | "female2";

export type ScriptSegment =
  | { kind: "speech"; role: VoiceRole; text: string }
  | { kind: "pause"; seconds: number };

export type ScriptResult = { ok: true; segments: ScriptSegment[] } | { ok: false; message: string };

export const VOICES: Readonly<Record<VoiceRole, string>> = {
  narrator: "ja-JP-Chirp3-HD-Kore",
  male: "ja-JP-Chirp3-HD-Charon",
  male2: "ja-JP-Chirp3-HD-Fenrir",
  female: "ja-JP-Chirp3-HD-Aoede",
  female2: "ja-JP-Chirp3-HD-Leda",
};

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

const CHOICE_NUMBERS = ["いち", "に", "さん", "よん"];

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

type Line = { role: VoiceRole; text: string; choice: number | null };

function gapBetween(previous: Line, next: Line, level: Level): number {
  if (next.choice !== null) return PAUSE_SECONDS.beforeChoiceNumber;
  if (previous.role === "narrator" && next.role !== "narrator") return PAUSE_SECONDS.afterSetup;
  if (previous.role !== "narrator" && next.role === "narrator") return PAUSE_SECONDS.beforeQuestion;
  return DIALOGUE_GAP_SECONDS[level];
}

function parseListeningLines(transcript: string): { ok: true; lines: Line[] } | { ok: false; message: string } {
  const lines: Line[] = [];
  let currentRole: VoiceRole | null = null;

  for (const [index, raw] of transcript.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (line === "" || line.startsWith("（") || line.startsWith("(")) continue;

    const choice = choiceLine.exec(line);
    if (choice) {
      if (!currentRole) return { ok: false, message: `line ${index + 1}: choice before any speaker` };
      const text = spokenText(choice[2]);
      if (!text) return { ok: false, message: `line ${index + 1}: invalid markup` };
      lines.push({ role: currentRole, text, choice: Number(choice[1]) });
      continue;
    }

    const speaker = speakerLine.exec(line);
    if (!speaker) return { ok: false, message: `line ${index + 1}: expected "話者：台詞" or "1. 選択肢"` };
    const role = SPEAKER_ROLES[speaker[1].trim()];
    if (!role) return { ok: false, message: `line ${index + 1}: unknown speaker "${speaker[1].trim()}"` };
    currentRole = role;
    if (speaker[2].trim() === "") continue;

    const text = spokenText(speaker[2]);
    if (!text) return { ok: false, message: `line ${index + 1}: invalid markup` };
    lines.push({ role, text, choice: null });
  }

  if (lines.length === 0) return { ok: false, message: "script has no speech" };
  return { ok: true, lines };
}

export function listeningSegments(transcript: string, level: Level): ScriptResult {
  const parsed = parseListeningLines(transcript);
  if (!parsed.ok) return parsed;

  const segments: ScriptSegment[] = [{ kind: "pause", seconds: PAUSE_SECONDS.lead }];
  parsed.lines.forEach((line, index) => {
    const previous = parsed.lines[index - 1];
    if (previous) segments.push({ kind: "pause", seconds: gapBetween(previous, line, level) });
    if (line.choice !== null) {
      segments.push(
        { kind: "speech", role: "narrator", text: CHOICE_NUMBERS[line.choice - 1] },
        { kind: "pause", seconds: PAUSE_SECONDS.afterChoiceNumber },
      );
    }
    segments.push({ kind: "speech", role: line.role, text: line.text });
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
