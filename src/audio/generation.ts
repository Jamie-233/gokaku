import { join } from "node:path";
import { parseArgs } from "node:util";
import { EXAMS, EXAM_IDS } from "../domain/exams.ts";
import { parseAudioId } from "./keys.ts";
import { type ScriptSegment, type SpeechLanguage } from "./script.ts";
import {
  AUDIO_KINDS,
  audioFingerprint,
  generatedAudioMetadata,
  isAudioCurrent,
  MANUAL_AUDIO_METADATA,
  selectAudioTargets,
  type AudioKind,
  type AudioMetadata,
  type AudioTarget,
} from "./targets.ts";

export const TOEIC_CHOICE_LABEL_MIN_SIGNAL_MS = 120;
export const TOEIC_CHOICE_LABEL_SIGNAL_RMS_DB = -40;
export const TOEIC_CHOICE_LABEL_SIGNAL_WINDOW_MS = 10;
export const TOEIC_CHOICE_LABEL_MAX_ATTEMPTS = 3;

const TOEIC_CHOICE_LABELS: ReadonlySet<string> = new Set(["A", "B", "C", "D"]);
const GENERATED_AUDIO_ORIGIN = generatedAudioMetadata("").origin;

export type SpeechSegment = Extract<ScriptSegment, { kind: "speech" }>;

export function isToeicChoiceLabelSegment(
  target: Pick<AudioTarget, "exam" | "language" | "kind">,
  segment: ScriptSegment,
): segment is SpeechSegment {
  return (
    target.exam === "toeic" &&
    target.language === "en" &&
    target.kind === "listening" &&
    segment.kind === "speech" &&
    segment.role === "narrator" &&
    segment.accent === undefined &&
    TOEIC_CHOICE_LABELS.has(segment.text)
  );
}

export type PcmSignalMeasureOptions = {
  rmsThresholdDb?: number;
  windowMs?: number;
};

export type PcmSignalMeasurement =
  | { ok: true; durationMs: number; signalMs: number; peakDb: number }
  | { ok: false; reason: string };

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let result = "";
  for (let index = 0; index < length; index += 1) {
    result += String.fromCharCode(bytes[start + index]);
  }
  return result;
}

export function measurePcm16WavSignal(bytes: Uint8Array, options: PcmSignalMeasureOptions = {}): PcmSignalMeasurement {
  if (bytes.byteLength < 12) return { ok: false, reason: "WAV buffer too short" };
  if (readAscii(bytes, 0, 4) !== "RIFF" || readAscii(bytes, 8, 4) !== "WAVE") {
    return { ok: false, reason: "not a RIFF/WAVE file" };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let audioFormat = 0;
  let hasFmt = false;
  let dataOffset = -1;
  let dataBytes = 0;

  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const chunkId = readAscii(bytes, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const payloadStart = offset + 8;
    if (payloadStart > bytes.byteLength) break;

    if (chunkId === "fmt ") {
      if (chunkSize < 16 || payloadStart + 16 > bytes.byteLength) {
        return { ok: false, reason: "truncated WAV fmt chunk" };
      }
      audioFormat = view.getUint16(payloadStart, true);
      channels = view.getUint16(payloadStart + 2, true);
      sampleRate = view.getUint32(payloadStart + 4, true);
      bitsPerSample = view.getUint16(payloadStart + 14, true);
      hasFmt = true;
    } else if (chunkId === "data") {
      dataOffset = payloadStart;
      dataBytes = Math.min(chunkSize, bytes.byteLength - payloadStart);
      break;
    }

    offset = payloadStart + chunkSize + (chunkSize % 2);
  }

  if (!hasFmt || dataOffset < 0) return { ok: false, reason: "missing WAV fmt or data chunk" };
  if (audioFormat !== 1 || bitsPerSample !== 16 || channels < 1 || sampleRate <= 0) {
    return { ok: false, reason: "unsupported WAV format" };
  }

  const bytesPerFrame = channels * 2;
  const totalFrames = Math.floor(dataBytes / bytesPerFrame);
  const durationMs = (totalFrames / sampleRate) * 1000;
  const rmsThresholdDb = options.rmsThresholdDb ?? TOEIC_CHOICE_LABEL_SIGNAL_RMS_DB;
  const windowMs = options.windowMs ?? TOEIC_CHOICE_LABEL_SIGNAL_WINDOW_MS;
  const windowFrames = Math.max(1, Math.round((sampleRate * windowMs) / 1000));
  const rmsThreshold = 10 ** (rmsThresholdDb / 20) * 32768;

  let signalFrames = 0;
  let peakAbs = 0;

  for (let frameStart = 0; frameStart < totalFrames; frameStart += windowFrames) {
    const frameEnd = Math.min(totalFrames, frameStart + windowFrames);
    const frameCount = frameEnd - frameStart;
    let sumSquares = 0;

    for (let frame = frameStart; frame < frameEnd; frame += 1) {
      const frameOffset = dataOffset + frame * bytesPerFrame;
      for (let channel = 0; channel < channels; channel += 1) {
        const sample = view.getInt16(frameOffset + channel * 2, true);
        const magnitude = Math.abs(sample);
        if (magnitude > peakAbs) peakAbs = magnitude;
        sumSquares += sample * sample;
      }
    }

    const rms = Math.sqrt(sumSquares / (frameCount * channels));
    if (rms >= rmsThreshold) signalFrames += frameCount;
  }

  const signalMs = (signalFrames / sampleRate) * 1000;
  const peakDb = peakAbs > 0 ? 20 * Math.log10(peakAbs / 32768) : Number.NEGATIVE_INFINITY;
  return { ok: true, durationMs, signalMs, peakDb };
}

export type ChoiceLabelValidationResult =
  | { ok: true; durationMs: number; signalMs: number; peakDb: number }
  | { ok: false; detail: string };

export function validateToeicChoiceLabelPcm(
  bytes: Uint8Array,
  options: PcmSignalMeasureOptions & { minSignalMs?: number } = {},
): ChoiceLabelValidationResult {
  const minSignalMs = options.minSignalMs ?? TOEIC_CHOICE_LABEL_MIN_SIGNAL_MS;
  const measured = measurePcm16WavSignal(bytes, options);
  if (!measured.ok) return { ok: false, detail: measured.reason };
  if (measured.signalMs < minSignalMs) {
    return {
      ok: false,
      detail: `signal ${Math.round(measured.signalMs)}ms < ${minSignalMs}ms (duration ${Math.round(measured.durationMs)}ms)`,
    };
  }
  return measured;
}

export function createRequestThrottle(
  minIntervalMs: number,
  clock: { now: () => number; sleep: (ms: number) => Promise<void> } = {
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  },
): () => Promise<void> {
  let lastRequestAt: number | null = null;
  return async () => {
    if (lastRequestAt !== null) {
      const wait = lastRequestAt + minIntervalMs - clock.now();
      if (wait > 0) await clock.sleep(wait);
    }
    lastRequestAt = clock.now();
  };
}

export type GenerateAudioCliOptions = {
  kind: AudioKind | null;
  level: string | null;
  upload: boolean;
  regenerateGenerated: boolean;
  ids: string[];
};

export type ParseCliResult = { ok: true; value: GenerateAudioCliOptions } | { ok: false; message: string };

export function parseGenerateAudioCliArgs(argv: readonly string[]): ParseCliResult {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        kind: { type: "string" },
        level: { type: "string" },
        upload: { type: "boolean", default: false },
        "regenerate-generated": { type: "boolean", default: false },
      },
    });
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }

  const rawKind = typeof parsed.values.kind === "string" ? parsed.values.kind : undefined;
  const kind = rawKind === undefined ? null : (AUDIO_KINDS.find((item) => item === rawKind) ?? null);
  if (rawKind !== undefined && kind === null) {
    return { ok: false, message: `--kind must be one of ${AUDIO_KINDS.join(", ")}` };
  }

  const knownLevels = new Set(EXAM_IDS.flatMap((exam) => EXAMS[exam].levels));
  const rawLevel = typeof parsed.values.level === "string" ? parsed.values.level : undefined;
  const level = rawLevel === undefined ? null : rawLevel.toLowerCase();
  if (level !== null && !knownLevels.has(level)) {
    return { ok: false, message: `--level must be one of ${[...knownLevels].join(", ")}` };
  }

  const upload = parsed.values.upload === true;
  const regenerateGenerated = parsed.values["regenerate-generated"] === true;
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const positional of parsed.positionals) {
    const trimmed = positional.trim();
    if (trimmed === "" || seen.has(trimmed)) continue;
    seen.add(trimmed);
    ids.push(trimmed);
  }

  if (regenerateGenerated) {
    if (!upload) return { ok: false, message: "--regenerate-generated requires --upload" };
    if (ids.length === 0) return { ok: false, message: "--regenerate-generated requires explicit audio IDs" };
    if (kind !== null || level !== null) {
      return { ok: false, message: "--regenerate-generated cannot be combined with --kind or --level" };
    }
    for (const id of ids) {
      if (!parseAudioId(id)) {
        return { ok: false, message: `--regenerate-generated received invalid audio ID "${id}"` };
      }
    }
  }

  return { ok: true, value: { kind, level, upload, regenerateGenerated, ids } };
}

export function selectTargetsForGeneration<T extends Pick<AudioTarget, "audioId" | "kind" | "level">>(
  targets: readonly T[],
  options: Pick<GenerateAudioCliOptions, "kind" | "level" | "ids" | "regenerateGenerated">,
): T[] {
  if (options.regenerateGenerated) {
    const exactIds = new Set(options.ids);
    return targets.filter((target) => exactIds.has(target.audioId));
  }
  return selectAudioTargets(targets, { kind: options.kind, level: options.level, ids: options.ids });
}

export function findMissingAudioIds(
  ids: readonly string[],
  targets: readonly Pick<AudioTarget, "audioId">[],
  errors: readonly Pick<AudioTarget, "audioId">[],
): string[] {
  const known = new Set([...targets.map((item) => item.audioId), ...errors.map((item) => item.audioId)]);
  return ids.filter((id) => !known.has(id));
}

export type R2AudioSkipReason = "manual" | "current" | "not_generated";

export type AudioGenerationDecision = { action: "generate" } | { action: "skip"; reason: R2AudioSkipReason };

export function decideR2AudioAction(
  fingerprint: string,
  stored: AudioMetadata | null,
  options: { regenerateGenerated?: boolean } = {},
): AudioGenerationDecision {
  if (stored?.origin === MANUAL_AUDIO_METADATA.origin) {
    return { action: "skip", reason: "manual" };
  }
  if (options.regenerateGenerated) {
    if (stored?.origin === GENERATED_AUDIO_ORIGIN) {
      return { action: "generate" };
    }
    return { action: "skip", reason: "not_generated" };
  }
  if (isAudioCurrent(fingerprint, stored)) {
    return { action: "skip", reason: "current" };
  }
  return { action: "generate" };
}

export type ChoiceLabelRetryInfo = {
  audioId: string;
  label: string;
  attempt: number;
  maxAttempts: number;
  detail: string;
};

export type RenderAudioDeps = {
  writePause: (seconds: number, outputFile: string) => Promise<void> | void;
  synthesizeSpeech: (segment: SpeechSegment, language: SpeechLanguage, rawFile: string) => Promise<void>;
  trimSilence: (rawFile: string, trimmedFile: string) => Promise<void> | void;
  readFile: (file: string) => Promise<Uint8Array>;
  concatToMp3: (parts: readonly string[], outputFile: string) => Promise<void> | void;
  maxChoiceLabelAttempts?: number;
  onRetry?: (info: ChoiceLabelRetryInfo) => void;
};

export async function renderAudioTarget(target: AudioTarget, workDir: string, deps: RenderAudioDeps): Promise<string> {
  const maxAttempts = deps.maxChoiceLabelAttempts ?? TOEIC_CHOICE_LABEL_MAX_ATTEMPTS;
  const parts: string[] = [];

  for (const [index, segment] of target.segments.entries()) {
    const part = join(workDir, `${index}.wav`);
    if (segment.kind === "pause") {
      await deps.writePause(segment.seconds, part);
    } else if (!isToeicChoiceLabelSegment(target, segment)) {
      const raw = join(workDir, `${index}.raw.wav`);
      await deps.synthesizeSpeech(segment, target.language, raw);
      await deps.trimSilence(raw, part);
    } else {
      let lastDetail = "invalid PCM";
      let passed = false;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        const raw = join(workDir, `${index}.attempt-${attempt}.raw.wav`);
        await deps.synthesizeSpeech(segment, target.language, raw);
        await deps.trimSilence(raw, part);
        const validation = validateToeicChoiceLabelPcm(await deps.readFile(part));
        if (validation.ok) {
          passed = true;
          break;
        }
        lastDetail = validation.detail;
        if (attempt < maxAttempts) {
          deps.onRetry?.({
            audioId: target.audioId,
            label: segment.text,
            attempt,
            maxAttempts,
            detail: lastDetail,
          });
        }
      }
      if (!passed) {
        throw new Error(
          `${target.audioId}: TOEIC choice label "${segment.text}" failed PCM signal check after ${maxAttempts} attempts (${lastDetail})`,
        );
      }
    }
    parts.push(part);
  }

  const output = join(workDir, "output.mp3");
  await deps.concatToMp3(parts, output);
  return output;
}

export type EnsureTargetAudioOutcome =
  | { outcome: "generated" }
  | { outcome: "unchanged"; reason: R2AudioSkipReason };

export type EnsureTargetAudioDeps = {
  regenerateGenerated?: boolean;
  readStoredMetadata?: (target: AudioTarget) => Promise<AudioMetadata | null>;
  render: (target: AudioTarget) => Promise<string>;
  publish: (target: AudioTarget, fingerprint: string, mp3File: string) => Promise<void>;
};

export async function ensureTargetAudio(
  target: AudioTarget,
  deps: EnsureTargetAudioDeps,
): Promise<EnsureTargetAudioOutcome> {
  const fingerprint = audioFingerprint(target);
  if (deps.readStoredMetadata) {
    const stored = await deps.readStoredMetadata(target);
    const decision = decideR2AudioAction(fingerprint, stored, {
      regenerateGenerated: deps.regenerateGenerated,
    });
    if (decision.action === "skip") {
      return { outcome: "unchanged", reason: decision.reason };
    }
  }
  const mp3File = await deps.render(target);
  await deps.publish(target, fingerprint, mp3File);
  return { outcome: "generated" };
}
