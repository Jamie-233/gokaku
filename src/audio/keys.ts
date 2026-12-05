import type { Level } from "../domain/jlpt.ts";

export type StudyTable = "vocab_entries" | "grammar_entries";

export type AudioRef =
  | { kind: "exam"; level: Level; id: string }
  | { kind: "word"; level: Level; entryId: string }
  | { kind: "example"; level: Level; table: StudyTable; entryId: string; exampleIndex: number };

const EXAM_AUDIO_PATTERN = /^N([1-5])-(VOC|GRA|REA|LIS)-([0-9]{4}|G[0-9]{3})$/;
const WORD_AUDIO_PATTERN = /^N([1-5])-WORD-[0-9]{4}$/;
const EXAMPLE_AUDIO_PATTERN = /^(N([1-5])-(WORD|GRAM)-[0-9]{4})-EX([1-9][0-9]?)$/;

const LEVEL_BY_DIGIT: Readonly<Record<string, Level>> = { "1": "n1", "2": "n2", "3": "n3", "4": "n4", "5": "n5" };

function levelOf(digit: string): Level {
  return LEVEL_BY_DIGIT[digit];
}

export function parseAudioId(audioId: string): AudioRef | null {
  const exam = EXAM_AUDIO_PATTERN.exec(audioId);
  if (exam) return { kind: "exam", level: levelOf(exam[1]), id: audioId };
  const word = WORD_AUDIO_PATTERN.exec(audioId);
  if (word) return { kind: "word", level: levelOf(word[1]), entryId: audioId };
  const example = EXAMPLE_AUDIO_PATTERN.exec(audioId);
  if (example) {
    return {
      kind: "example",
      level: levelOf(example[2]),
      table: example[3] === "WORD" ? "vocab_entries" : "grammar_entries",
      entryId: example[1],
      exampleIndex: Number(example[4]) - 1,
    };
  }
  return null;
}

export function exampleAudioId(entryId: string, exampleIndex: number): string {
  return `${entryId}-EX${exampleIndex + 1}`;
}

const EXAM_SECTION_FOLDERS: Readonly<Record<string, string>> = {
  LIS: "listening",
  REA: "reading",
  VOC: "vocabulary",
  GRA: "grammar",
};

function audioFolder(ref: AudioRef): string {
  if (ref.kind === "word") return "words";
  if (ref.kind === "example") return "examples";
  return EXAM_SECTION_FOLDERS[ref.id.split("-")[1]];
}

function refAudioId(ref: AudioRef): string {
  if (ref.kind === "exam") return ref.id;
  if (ref.kind === "word") return ref.entryId;
  return exampleAudioId(ref.entryId, ref.exampleIndex);
}

export function audioObjectKey(ref: AudioRef): string {
  return `audio/jlpt/${ref.level}/${audioFolder(ref)}/${refAudioId(ref)}.mp3`;
}
