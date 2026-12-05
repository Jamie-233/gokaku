import { createHash } from "node:crypto";
import type { Level, Section } from "../domain/jlpt.ts";
import { audioObjectKey, exampleAudioId, parseAudioId } from "./keys.ts";
import { listeningSegments, phraseSegments, readingSegments, VOICES, type ScriptResult, type ScriptSegment } from "./script.ts";

export type AudioKind = "listening" | "reading" | "word" | "example";

export const AUDIO_KINDS: readonly AudioKind[] = ["listening", "reading", "word", "example"];

export type AudioTarget = { audioId: string; key: string; kind: AudioKind; level: Level; segments: ScriptSegment[] };

export type AudioSource =
  | { kind: "passage"; id: string; level: Level; section: Section; body: string | null; transcript: string | null; audioId: string | null }
  | { kind: "vocab"; id: string; level: Level; word: string; reading: string; examples: readonly string[] }
  | { kind: "grammar"; id: string; level: Level; examples: readonly string[] };

export type AudioBuildError = { audioId: string; kind: AudioKind; level: Level; message: string };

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
      return [{ audioId: source.audioId ?? source.id, kind: "listening", script: listeningSegments(source.transcript, source.level) }];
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
      else targets.push({ audioId, key: audioObjectKey(ref), kind, level: source.level, segments: draft.script.segments });
    }
  }
  return { targets, errors };
}

export type AudioFilter = { kind: AudioKind | null; level: Level | null; ids: readonly string[] };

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
    .update(JSON.stringify({ voices: VOICES, format: AUDIO_FORMAT, segments: target.segments }))
    .digest("hex");
}

export function generatedAudioMetadata(fingerprint: string): AudioMetadata {
  return { origin: "generated", fingerprint };
}

export function isAudioCurrent(fingerprint: string, stored: AudioMetadata | null): boolean {
  if (stored === null) return false;
  return stored.origin === MANUAL_AUDIO_METADATA.origin || stored.fingerprint === fingerprint;
}
