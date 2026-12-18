import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { SupabaseConfigError, supabaseScriptConfig } from "../src/auth/config.ts";
import {
  createRequestThrottle,
  ensureTargetAudio,
  findMissingAudioIds,
  parseGenerateAudioCliArgs,
  renderAudioTarget,
  selectTargetsForGeneration,
  type SpeechSegment,
} from "../src/audio/generation.ts";
import { speechVoice, type SpeechLanguage } from "../src/audio/script.ts";
import {
  AUDIO_FORMAT,
  buildAudioTargets,
  generatedAudioMetadata,
  type AudioSource,
  type AudioTarget,
} from "../src/audio/targets.ts";
import { EXAMS, isExamLevel, parseExamId, type ExamId } from "../src/domain/exams.ts";
import { readR2Metadata, readR2SignConfig, uploadR2Object } from "../src/server/r2Sign.ts";

const MIN_REQUEST_INTERVAL_MS = 1100;
const PAGE_SIZE = 1000;
const OUTPUT_DIR = join(process.cwd(), ".audio");

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const parsedCli = parseGenerateAudioCliArgs(process.argv.slice(2));
if (!parsedCli.ok) fail(parsedCli.message);
const options = parsedCli.value;

let scriptConfig;
try {
  scriptConfig = supabaseScriptConfig();
} catch (error) {
  fail(error instanceof SupabaseConfigError ? error.message : "Supabase script configuration validation failed");
}

const apiKey = process.env.GOOGLE_TTS_API_KEY ?? fail("GOOGLE_TTS_API_KEY is required");
const r2 = options.upload
  ? (readR2SignConfig() ?? fail("--upload needs R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET"))
  : null;

const supabase = createClient(scriptConfig.url, scriptConfig.serviceRoleKey, { auth: { persistSession: false } });

async function readActiveRows(table: string, columns: string): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .eq("is_active", true)
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`reading ${table} failed: ${error.message}`);
    const page = data as unknown as Record<string, unknown>[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function rowPlace(row: Record<string, unknown>): { id: string; exam: ExamId; level: string } {
  const id = String(row.id);
  const exam = parseExamId(String(row.exam)) ?? fail(`${id}: unknown exam ${String(row.exam)}`);
  const level = String(row.level);
  if (!isExamLevel(exam, level)) fail(`${id}: unknown ${exam} level ${level}`);
  return { id, exam, level };
}

function exampleTexts(value: unknown, exam: ExamId): string[] {
  if (!Array.isArray(value)) return [];
  const language = EXAMS[exam].questionLanguage;
  return value.map((example: unknown) => (example && typeof example === "object" && language in example ? String((example as Record<string, unknown>)[language]) : ""));
}

async function readSources(): Promise<AudioSource[]> {
  const [passages, vocab, grammar] = await Promise.all([
    readActiveRows("passages", "id, exam, level, section, body, transcript, audio_id"),
    readActiveRows("vocab_entries", "id, exam, level, word, reading, examples"),
    readActiveRows("grammar_entries", "id, exam, level, examples"),
  ]);
  return [
    ...passages.map(
      (row): AudioSource => ({
        kind: "passage",
        ...rowPlace(row),
        section: String(row.section),
        body: text(row.body),
        transcript: text(row.transcript),
        audioId: text(row.audio_id),
      }),
    ),
    ...vocab.map(
      (row): AudioSource => ({
        kind: "vocab",
        ...rowPlace(row),
        word: String(row.word),
        reading: String(row.reading ?? ""),
        examples: exampleTexts(row.examples, rowPlace(row).exam),
      }),
    ),
    ...grammar.map(
      (row): AudioSource => ({ kind: "grammar", ...rowPlace(row), examples: exampleTexts(row.examples, rowPlace(row).exam) }),
    ),
  ];
}

const waitRequestTurn = createRequestThrottle(MIN_REQUEST_INTERVAL_MS);

async function synthesize(segment: SpeechSegment, language: SpeechLanguage, file: string) {
  await waitRequestTurn();
  const response = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      input: { text: segment.text },
      voice: speechVoice(language, segment),
      audioConfig: { audioEncoding: "LINEAR16", sampleRateHertz: AUDIO_FORMAT.synthesisSampleRate },
    }),
  });
  if (!response.ok) throw new Error(`Text-to-Speech failed with status ${response.status}: ${await response.text()}`);
  const { audioContent } = (await response.json()) as { audioContent: string };
  await writeFile(file, Buffer.from(audioContent, "base64"));
}

function ffmpeg(args: string[]) {
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args]);
}

async function render(target: AudioTarget, workDir: string): Promise<string> {
  return renderAudioTarget(target, workDir, {
    writePause: (seconds, part) => {
      ffmpeg([
        "-f",
        "lavfi",
        "-i",
        `anullsrc=r=${AUDIO_FORMAT.synthesisSampleRate}:cl=mono`,
        "-t",
        String(seconds),
        "-c:a",
        "pcm_s16le",
        part,
      ]);
    },
    synthesizeSpeech: synthesize,
    trimSilence: (raw, part) => {
      ffmpeg(["-i", raw, "-af", AUDIO_FORMAT.trimSilence, "-c:a", "pcm_s16le", part]);
    },
    readFile: (file) => readFile(file),
    concatToMp3: async (parts, output) => {
      const list = join(workDir, "list.txt");
      await writeFile(list, parts.map((part) => `file '${part}'`).join("\n"));
      ffmpeg([
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        list,
        "-af",
        `loudnorm=${AUDIO_FORMAT.loudnorm}`,
        "-ar",
        String(AUDIO_FORMAT.outputSampleRate),
        "-ac",
        "1",
        "-b:a",
        AUDIO_FORMAT.bitrate,
        output,
      ]);
    },
    onRetry: ({ audioId, label, attempt, maxAttempts, detail }) => {
      console.warn(`${audioId}: TOEIC choice label "${label}" attempt ${attempt}/${maxAttempts} failed (${detail}); retrying`);
    },
  });
}

async function publish(target: AudioTarget, fingerprint: string, mp3: string) {
  if (r2) {
    const result = await uploadR2Object(target.key, await readFile(mp3), "audio/mpeg", generatedAudioMetadata(fingerprint), r2);
    if (!result.ok) throw new Error(`R2 PUT ${target.key} failed`);
    return;
  }
  const destination = join(OUTPUT_DIR, `${target.audioId}.mp3`);
  await copyFile(mp3, `${destination}.partial`);
  await rename(`${destination}.partial`, destination);
}

async function ensureAudio(target: AudioTarget) {
  let workDir: string | null = null;
  try {
    return await ensureTargetAudio(target, {
      regenerateGenerated: options.regenerateGenerated,
      readStoredMetadata: r2 ? (current) => readR2Metadata(current.key, r2) : undefined,
      render: async (current) => {
        workDir = await mkdtemp(join(tmpdir(), "gokaku-audio-"));
        return render(current, workDir);
      },
      publish,
    });
  } finally {
    if (workDir) await rm(workDir, { recursive: true, force: true });
  }
}

const { targets, errors } = buildAudioTargets(await readSources());
const selected = selectTargetsForGeneration(targets, options);
const selectedErrors = selectTargetsForGeneration(errors, options);
const missingIds = options.regenerateGenerated ? findMissingAudioIds(options.ids, selected, selectedErrors) : [];

for (const error of selectedErrors) console.error(`${error.audioId}: ${error.message}`);
for (const id of missingIds) console.error(`${id}: audio target not found`);
if (!r2) await mkdir(OUTPUT_DIR, { recursive: true });

const counts = { unchanged: 0, generated: 0, failed: selectedErrors.length + missingIds.length };
for (const target of selected) {
  try {
    const result = await ensureAudio(target);
    counts[result.outcome] += 1;
    if (result.outcome === "generated") {
      console.log(`${target.key}: generated${r2 ? " and uploaded" : ` in ${OUTPUT_DIR}`}`);
    } else if (options.regenerateGenerated) {
      const note = result.reason === "manual" ? "manual upload protected" : "not an existing generated audio object";
      console.log(`${target.key}: skipped (${note})`);
    }
  } catch (error) {
    counts.failed += 1;
    console.error(`${target.key}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

console.log(`${selected.length} selected: ${counts.generated} generated, ${counts.unchanged} unchanged, ${counts.failed} failed`);
if (counts.failed > 0) process.exitCode = 1;
