import { parseContentId, type ExamLevel } from "../domain/exams.ts";

export type StudyTable = "vocab_entries" | "grammar_entries";

export type AudioRef = ExamLevel &
  (
    | { kind: "exam"; section: string; id: string }
    | { kind: "word"; entryId: string }
    | { kind: "example"; table: StudyTable; entryId: string; exampleIndex: number }
  );

const EXAMPLE_AUDIO_PATTERN = /^(.+-(?:WORD|GRAM)-[0-9]{4})-EX([1-9][0-9]?)$/;

export function parseAudioId(audioId: string): AudioRef | null {
  const example = EXAMPLE_AUDIO_PATTERN.exec(audioId);
  if (example) {
    const entry = parseContentId(example[1]);
    if (!entry || (entry.kind !== "word" && entry.kind !== "grammar")) return null;
    return {
      exam: entry.exam,
      level: entry.level,
      kind: "example",
      table: entry.kind === "word" ? "vocab_entries" : "grammar_entries",
      entryId: example[1],
      exampleIndex: Number(example[2]) - 1,
    };
  }
  const parsed = parseContentId(audioId);
  if (!parsed) return null;
  if (parsed.kind === "word") return { exam: parsed.exam, level: parsed.level, kind: "word", entryId: audioId };
  if (parsed.kind === "grammar" || parsed.section === null) return null;
  return { exam: parsed.exam, level: parsed.level, kind: "exam", section: parsed.section, id: audioId };
}

export function exampleAudioId(entryId: string, exampleIndex: number): string {
  return `${entryId}-EX${exampleIndex + 1}`;
}

const SECTION_FOLDERS: Readonly<Record<string, string>> = {
  LIS: "listening",
  REA: "reading",
  VOC: "vocabulary",
  GRA: "grammar",
  WRI: "writing",
};

function audioFolder(ref: AudioRef): string {
  if (ref.kind === "word") return "words";
  if (ref.kind === "example") return "examples";
  return SECTION_FOLDERS[ref.section] ?? ref.section.toLowerCase();
}

function refAudioId(ref: AudioRef): string {
  if (ref.kind === "exam") return ref.id;
  if (ref.kind === "word") return ref.entryId;
  return exampleAudioId(ref.entryId, ref.exampleIndex);
}

export function audioObjectKey(ref: AudioRef): string {
  return `audio/${ref.exam}/${ref.level}/${audioFolder(ref)}/${refAudioId(ref)}.mp3`;
}
