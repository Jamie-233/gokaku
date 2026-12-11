import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { speechVoice, type ScriptSegment, type SpeechLanguage } from "../src/audio/script.ts";
import {
  AUDIO_FORMAT,
  AUDIO_KINDS,
  audioFingerprint,
  buildAudioTargets,
  generatedAudioMetadata,
  isAudioCurrent,
  selectAudioTargets,
  type AudioSource,
  type AudioTarget,
} from "../src/audio/targets.ts";
import { EXAMS, EXAM_IDS, isExamLevel, parseExamId, type ExamId } from "../src/domain/exams.ts";
import { readR2Metadata, readR2SignConfig, uploadR2Object } from "../src/server/r2Sign.ts";

const MIN_REQUEST_INTERVAL_MS = 1100;
const PAGE_SIZE = 1000;
const OUTPUT_DIR = join(process.cwd(), ".audio");

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    kind: { type: "string" },
    level: { type: "string" },
    upload: { type: "boolean", default: false },
  },
});

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const kind = values.kind === undefined ? null : (AUDIO_KINDS.find((item) => item === values.kind) ?? fail(`--kind must be one of ${AUDIO_KINDS.join(", ")}`));
const knownLevels = new Set(EXAM_IDS.flatMap((exam) => EXAMS[exam].levels));
const level =
  values.level === undefined
    ? null
    : knownLevels.has(values.level.toLowerCase())
      ? values.level.toLowerCase()
      : fail(`--level must be one of ${[...knownLevels].join(", ")}`);

const apiKey = process.env.GOOGLE_TTS_API_KEY ?? fail("GOOGLE_TTS_API_KEY is required");
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? fail("NEXT_PUBLIC_SUPABASE_URL is required");
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? fail("SUPABASE_SERVICE_ROLE_KEY is required");
const r2 = values.upload
  ? (readR2SignConfig() ?? fail("--upload needs R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET"))
  : null;

const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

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

let lastRequestAt = 0;

async function synthesize(segment: Extract<ScriptSegment, { kind: "speech" }>, language: SpeechLanguage, file: string) {
  const wait = lastRequestAt + MIN_REQUEST_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequestAt = Date.now();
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

async function render(segments: ScriptSegment[], language: SpeechLanguage, workDir: string): Promise<string> {
  const parts: string[] = [];
  for (const [index, segment] of segments.entries()) {
    const part = join(workDir, `${index}.wav`);
    if (segment.kind === "pause") {
      ffmpeg([
        "-f",
        "lavfi",
        "-i",
        `anullsrc=r=${AUDIO_FORMAT.synthesisSampleRate}:cl=mono`,
        "-t",
        String(segment.seconds),
        "-c:a",
        "pcm_s16le",
        part,
      ]);
    } else {
      const raw = join(workDir, `${index}.raw.wav`);
      await synthesize(segment, language, raw);
      ffmpeg(["-i", raw, "-af", AUDIO_FORMAT.trimSilence, "-c:a", "pcm_s16le", part]);
    }
    parts.push(part);
  }
  const list = join(workDir, "list.txt");
  await writeFile(list, parts.map((part) => `file '${part}'`).join("\n"));
  const output = join(workDir, "output.mp3");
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
  return output;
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

async function ensureAudio(target: AudioTarget): Promise<"unchanged" | "generated"> {
  const fingerprint = audioFingerprint(target);
  if (r2 && isAudioCurrent(fingerprint, await readR2Metadata(target.key, r2))) return "unchanged";
  const workDir = await mkdtemp(join(tmpdir(), "gokaku-audio-"));
  try {
    await publish(target, fingerprint, await render(target.segments, target.language, workDir));
    return "generated";
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

const { targets, errors } = buildAudioTargets(await readSources());
const filter = { kind, level, ids: positionals };
const selected = selectAudioTargets(targets, filter);
const selectedErrors = selectAudioTargets(errors, filter);

for (const error of selectedErrors) console.error(`${error.audioId}: ${error.message}`);
if (!r2) await mkdir(OUTPUT_DIR, { recursive: true });

const counts = { unchanged: 0, generated: 0, failed: selectedErrors.length };
for (const target of selected) {
  try {
    const outcome = await ensureAudio(target);
    counts[outcome] += 1;
    if (outcome === "generated") console.log(`${target.key}: generated${r2 ? " and uploaded" : ` in ${OUTPUT_DIR}`}`);
  } catch (error) {
    counts.failed += 1;
    console.error(`${target.key}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

console.log(`${selected.length} selected: ${counts.generated} generated, ${counts.unchanged} unchanged, ${counts.failed} failed`);
if (counts.failed > 0) process.exitCode = 1;
