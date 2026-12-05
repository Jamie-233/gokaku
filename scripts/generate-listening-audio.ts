import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { AwsClient } from "aws4fetch";
import { parseListeningScript, type ScriptSegment, type VoiceRole } from "../src/content/listeningScript.ts";
import { readWorkingSnapshot } from "../src/content/snapshotFs.ts";
import { formatError, validateContent } from "../src/content/validate.ts";
import { readR2Config } from "./lib/r2.ts";

const VOICES: Readonly<Record<VoiceRole, string>> = {
  narrator: "ja-JP-Chirp3-HD-Kore",
  male: "ja-JP-Chirp3-HD-Charon",
  male2: "ja-JP-Chirp3-HD-Fenrir",
  female: "ja-JP-Chirp3-HD-Aoede",
  female2: "ja-JP-Chirp3-HD-Leda",
};

const SAMPLE_RATE = 24000;
const MIN_REQUEST_INTERVAL_MS = 1100;
const OUTPUT_DIR = join(process.cwd(), ".audio");

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    level: { type: "string" },
    force: { type: "boolean", default: false },
    upload: { type: "boolean", default: false },
  },
});

const apiKey = process.env.GOOGLE_TTS_API_KEY;
if (!apiKey) {
  console.error("GOOGLE_TTS_API_KEY is required");
  process.exit(1);
}

const r2 = values.upload ? readR2Config(process.env) : null;
if (values.upload && !r2) {
  console.error("--upload needs R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET");
  process.exit(1);
}

const { content, errors } = validateContent(await readWorkingSnapshot(process.cwd()));
if (errors.length > 0) {
  for (const error of errors) console.error(formatError(error));
  console.error("aborted: content is invalid");
  process.exit(1);
}

const level = values.level?.toUpperCase();
const targets = content.passages.filter(
  (passage) =>
    passage.section === "LIS" &&
    passage.isActive &&
    passage.audioId !== null &&
    passage.transcript !== null &&
    (!level || passage.level === level) &&
    (positionals.length === 0 || positionals.includes(passage.id) || positionals.includes(passage.audioId)),
);

let lastRequestAt = 0;

async function synthesize(text: string, role: VoiceRole, file: string) {
  const wait = lastRequestAt + MIN_REQUEST_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequestAt = Date.now();
  const response = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey as string },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: "ja-JP", name: VOICES[role] },
      audioConfig: { audioEncoding: "LINEAR16", sampleRateHertz: SAMPLE_RATE },
    }),
  });
  if (!response.ok) throw new Error(`Text-to-Speech failed with status ${response.status}: ${await response.text()}`);
  const { audioContent } = (await response.json()) as { audioContent: string };
  await writeFile(file, Buffer.from(audioContent, "base64"));
}

function ffmpeg(args: string[]) {
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args]);
}

async function render(segments: ScriptSegment[], target: string) {
  const workDir = await mkdtemp(join(tmpdir(), "gokaku-tts-"));
  try {
    const parts: string[] = [];
    for (const [index, segment] of segments.entries()) {
      const part = join(workDir, `${index}.wav`);
      if (segment.kind === "pause") {
        ffmpeg(["-f", "lavfi", "-i", `anullsrc=r=${SAMPLE_RATE}:cl=mono`, "-t", String(segment.seconds), "-c:a", "pcm_s16le", part]);
      } else {
        await synthesize(segment.text, segment.role, part);
      }
      parts.push(part);
    }
    const list = join(workDir, "list.txt");
    await writeFile(list, parts.map((part) => `file '${part}'`).join("\n"));
    ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "44100", "-ac", "1", "-b:a", "96k", target]);
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

async function upload(key: string, file: string) {
  if (!r2) return;
  const client = new AwsClient({ accessKeyId: r2.accessKeyId, secretAccessKey: r2.secretAccessKey, service: "s3", region: "auto" });
  const response = await client.fetch(`https://${r2.accountId}.r2.cloudflarestorage.com/${r2.bucket}/${encodeURIComponent(key)}`, {
    method: "PUT",
    headers: { "content-type": "audio/mpeg" },
    body: await readFile(file),
  });
  if (!response.ok) throw new Error(`R2 PUT ${key} failed with status ${response.status}`);
}

await mkdir(OUTPUT_DIR, { recursive: true });
let failed = 0;

for (const passage of targets) {
  const audioId = passage.audioId as string;
  const parsed = parseListeningScript(passage.transcript as string);
  if (!parsed.ok) {
    console.error(`${passage.id}: ${parsed.message}`);
    failed += 1;
    continue;
  }

  const fingerprint = createHash("sha256").update(JSON.stringify({ voices: VOICES, segments: parsed.segments })).digest("hex");
  const target = join(OUTPUT_DIR, `${audioId}.mp3`);
  const fingerprintFile = join(OUTPUT_DIR, `${audioId}.sha256`);
  const unchanged = existsSync(target) && existsSync(fingerprintFile) && (await readFile(fingerprintFile, "utf8")) === fingerprint;

  try {
    if (unchanged && !values.force) {
      console.log(`${audioId}: unchanged`);
    } else {
      await render(parsed.segments, target);
      await writeFile(fingerprintFile, fingerprint);
      console.log(`${audioId}: generated`);
    }
    if (values.upload) {
      await upload(`${audioId}.mp3`, target);
      console.log(`${audioId}: uploaded`);
    }
  } catch (error) {
    console.error(`${audioId}: ${error instanceof Error ? error.message : String(error)}`);
    failed += 1;
  }
}

console.log(`${targets.length - failed}/${targets.length} done`);
if (failed > 0) process.exit(1);
