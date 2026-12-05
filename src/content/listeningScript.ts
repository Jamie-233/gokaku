import { parseMarkup, type MarkupNode } from "./markup.ts";

export type VoiceRole = "narrator" | "male" | "male2" | "female" | "female2";

export type ScriptSegment =
  | { kind: "speech"; role: VoiceRole; text: string }
  | { kind: "pause"; seconds: number };

export type ListeningScriptResult = { ok: true; segments: ScriptSegment[] } | { ok: false; message: string };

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

export const PAUSE_SECONDS = { lead: 0.5, line: 0.6, choice: 1.0, tail: 1.5 } as const;

const speakerLine = /^([^：:]{1,8})[：:](.*)$/;
const choiceLine = /^([1-4])[.．、]\s*(.+)$/;

function plainText(nodes: MarkupNode[]): string {
  return nodes
    .map((node) => {
      if (node.kind === "text") return node.text;
      if (node.kind === "ruby") return node.base;
      return plainText(node.children);
    })
    .join("");
}

function toSpokenText(raw: string): string | null {
  const parsed = parseMarkup(raw);
  if (!parsed.ok) return null;
  return plainText(parsed.nodes).replace(/\s+/g, " ").trim();
}

export function parseListeningScript(transcript: string): ListeningScriptResult {
  const segments: ScriptSegment[] = [{ kind: "pause", seconds: PAUSE_SECONDS.lead }];
  let currentRole: VoiceRole | null = null;

  const lines = transcript.split(/\r?\n/).map((line) => line.trim());
  for (const [index, line] of lines.entries()) {
    if (line === "" || line.startsWith("（") || line.startsWith("(")) continue;

    const choice = choiceLine.exec(line);
    if (choice) {
      if (!currentRole) return { ok: false, message: `line ${index + 1}: choice before any speaker` };
      const text = toSpokenText(choice[2]);
      if (!text) return { ok: false, message: `line ${index + 1}: invalid markup` };
      segments.push(
        { kind: "speech", role: "narrator", text: CHOICE_NUMBERS[Number(choice[1]) - 1] },
        { kind: "pause", seconds: PAUSE_SECONDS.line / 2 },
        { kind: "speech", role: currentRole, text },
        { kind: "pause", seconds: PAUSE_SECONDS.choice },
      );
      continue;
    }

    const speaker = speakerLine.exec(line);
    if (!speaker) return { ok: false, message: `line ${index + 1}: expected "話者：台詞" or "1. 選択肢"` };
    const role = SPEAKER_ROLES[speaker[1].trim()];
    if (!role) return { ok: false, message: `line ${index + 1}: unknown speaker "${speaker[1].trim()}"` };
    currentRole = role;
    if (speaker[2].trim() === "") continue;

    const text = toSpokenText(speaker[2]);
    if (!text) return { ok: false, message: `line ${index + 1}: invalid markup` };
    segments.push({ kind: "speech", role, text }, { kind: "pause", seconds: PAUSE_SECONDS.line });
  }

  if (!segments.some((segment) => segment.kind === "speech")) return { ok: false, message: "script has no speech" };
  const last = segments[segments.length - 1];
  if (last.kind === "pause") segments.pop();
  segments.push({ kind: "pause", seconds: PAUSE_SECONDS.tail });
  return { ok: true, segments };
}
