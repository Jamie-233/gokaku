import { createHash } from "node:crypto";
import { EXAMS, type ExamId } from "../domain/exams.ts";
import { audioObjectKey, exampleAudioId, parseAudioId } from "./keys.ts";
import {
  listeningSegments,
  listeningStyle,
  phraseSegments,
  readingSegments,
  VOICE_TABLES,
  type ScriptResult,
  type ScriptSegment,
  type SpeechLanguage,
} from "./script.ts";

export type AudioKind = "listening" | "reading" | "word" | "example";

export const AUDIO_KINDS: readonly AudioKind[] = ["listening", "reading", "word", "example"];

export type AudioTarget = {
  audioId: string;
  key: string;
  kind: AudioKind;
  exam: ExamId;
  level: string;
  language: SpeechLanguage;
  segments: ScriptSegment[];
};

type SourcePlace = { id: string; exam: ExamId; level: string };

export type AudioSource = SourcePlace &
  (
    | { kind: "passage"; section: string; body: string | null; transcript: string | null; audioId: string | null }
    | { kind: "vocab"; word: string; reading: string; examples: readonly string[] }
    | { kind: "grammar"; examples: readonly string[] }
  );

export type AudioBuildError = { audioId: string; kind: AudioKind; level: string; message: string };

export const AUDIO_FORMAT = {
  synthesisSampleRate: 24000,
  trimSilence: "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse",
  loudnorm: "I=-16:TP=-1.5:LRA=11",
  outputSampleRate: 44100,
  bitrate: "96k",
} as const;

export type AudioMetadata = Readonly<Record<string, string>>;

export const MANUAL_AUDIO_METADATA: AudioMetadata = { origin: "manual" };

type Draft = { audioId: string; kind: AudioKind; script: ScriptResult };

function drafts(source: AudioSource): Draft[] {
  if (source.kind === "passage") {
    if (source.section === "LIS" && source.transcript) {
      return [
        { audioId: source.audioId ?? source.id, kind: "listening", script: listeningSegments(source.transcript, listeningStyle(source.exam, source.level)) },
      ];
    }
    if (source.section === "REA" && source.body) {
      return [{ audioId: source.id, kind: "reading", script: readingSegments(source.body) }];
    }
    return [];
  }
  const word: Draft[] =
    source.kind === "vocab"
      ? [{ audioId: source.id, kind: "word", script: phraseSegments(source.reading || source.word) }]
      : [];
  const examples = source.examples.map(
    (example, index): Draft => ({ audioId: exampleAudioId(source.id, index), kind: "example", script: phraseSegments(example) }),
  );
  return [...word, ...examples];
}

export function buildAudioTargets(sources: readonly AudioSource[]): { targets: AudioTarget[]; errors: AudioBuildError[] } {
  const targets: AudioTarget[] = [];
  const errors: AudioBuildError[] = [];
  for (const source of sources) {
    for (const draft of drafts(source)) {
      const { audioId, kind } = draft;
      const ref = parseAudioId(audioId);
      if (!ref) errors.push({ audioId, kind, level: source.level, message: "audio id does not follow the naming rules" });
      else if (!draft.script.ok) errors.push({ audioId, kind, level: source.level, message: draft.script.message });
      else {
        targets.push({
          audioId,
          key: audioObjectKey(ref),
          kind,
          exam: source.exam,
          level: source.level,
          language: EXAMS[source.exam].questionLanguage,
          segments: draft.script.segments,
        });
      }
    }
  }
  return { targets, errors };
}

export type AudioFilter = { kind: AudioKind | null; level: string | null; ids: readonly string[] };

export function selectAudioTargets<T extends Pick<AudioTarget, "audioId" | "kind" | "level">>(targets: readonly T[], filter: AudioFilter): T[] {
  return targets.filter(
    (target) =>
      (filter.kind === null || target.kind === filter.kind) &&
      (filter.level === null || target.level === filter.level) &&
      (filter.ids.length === 0 ||
        filter.ids.some((id) => target.audioId === id || target.audioId.startsWith(`${id}-EX`))),
  );
}

export function audioFingerprint(target: AudioTarget): string {
  return createHash("sha256")
    .update(JSON.stringify({ voices: VOICE_TABLES[target.language], format: AUDIO_FORMAT, segments: target.segments }))
    .digest("hex");
}

export function generatedAudioMetadata(fingerprint: string): AudioMetadata {
  return { origin: "generated", fingerprint };
}

export function isAudioCurrent(fingerprint: string, stored: AudioMetadata | null): boolean {
  if (stored === null) return false;
  return stored.origin === MANUAL_AUDIO_METADATA.origin || stored.fingerprint === fingerprint;
}
