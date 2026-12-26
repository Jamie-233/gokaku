import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { SupabaseConfigError, supabaseScriptConfig } from "../src/auth/config.ts";
import { loadContent, type Content } from "../src/content/model.ts";
import { readWorkingSnapshot } from "../src/content/snapshotFs.ts";
import { EXAMS, examOfQuestion, type ExamId } from "../src/domain/exams.ts";
import { LANGUAGE_CODES, isLanguageCode } from "../src/i18n/languages.ts";
import { readR2SignConfig, uploadR2Object } from "../src/server/r2Sign.ts";
import { parseIsoDate, todayInTokyo } from "../src/social/dates.ts";
import { MUNCH_MANIFEST_FILE, munchVideoKey, munchVideoPath } from "../src/social/files.ts";
import { munchPosts, type MunchPost } from "../src/social/munch/caption.ts";
import { MUNCH_EDITIONS, type MunchEdition } from "../src/social/munch/editions.ts";
import { munchSequence, nextMunchOfDay, pickMunch, type MunchHistory, type MunchQuestion } from "../src/social/munch/pick.ts";
import { MUNCH_FONT_FAMILIES, isSolved, munchFrame, munchPage, munchScene, type MunchScene, type Paint } from "../src/social/munch/scene.ts";
import { munchSound } from "../src/social/munch/sound.ts";
import { MAX_MUNCH_SECONDS, MUNCH_FPS } from "../src/social/munch/timeline.ts";
import { SOCIAL_EXAMS, parseSocialExam } from "../src/social/profile.ts";
import { examOfDay } from "../src/social/rotation.ts";
import { READY_SELECTOR, VIDEO_SIZE } from "../src/social/templates.ts";

declare global {
  interface Window {
    paint(updates: Paint[], solved: boolean): void;
  }
}

const { values } = parseArgs({
  options: {
    date: { type: "string" },
    language: { type: "string", multiple: true },
    exam: { type: "string" },
    level: { type: "string" },
    question: { type: "string" },
    out: { type: "string", default: ".social" },
    stills: { type: "string" },
    upload: { type: "boolean", default: false },
  },
});

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const date = values.date === undefined ? todayInTokyo() : (parseIsoDate(values.date) ?? fail("--date must be YYYY-MM-DD"));
for (const code of values.language ?? []) if (!isLanguageCode(code)) fail(`--language must be one of ${LANGUAGE_CODES.join(", ")}`);
const editions = MUNCH_EDITIONS.filter((edition) => values.language?.includes(edition.language) ?? true);
if (values.upload && (values.language || values.exam || values.level || values.question || values.stills)) fail("--upload stores the whole day; combine it with --date only");
const stills = values.stills?.split(",").map((part) => {
  const time = Number(part);
  return Number.isFinite(time) && time >= 0 ? time : fail("--stills must be seconds separated by commas");
});
const outDir = join(resolve(process.cwd(), values.out), date);

const { content, errors } = loadContent(await readWorkingSnapshot(process.cwd()));
if (errors.length > 0) fail(`content has ${errors.length} errors; run pnpm validate:content`);

function openStore() {
  try {
    const { url, serviceRoleKey } = supabaseScriptConfig();
    const r2 = readR2SignConfig() ?? fail("--upload needs R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET");
    return { r2, supabase: createClient(url, serviceRoleKey, { auth: { persistSession: false } }) };
  } catch (error) {
    fail(error instanceof SupabaseConfigError ? error.message : "Supabase script configuration validation failed");
  }
}

const store = values.upload ? openStore() : null;

type Store = NonNullable<typeof store>;

async function readHistory({ supabase }: Store): Promise<MunchHistory> {
  const { data, error } = await supabase
    .from("social_videos")
    .select("question_id, post_date")
    .eq("edition", MUNCH_EDITIONS[0].id)
    .order("post_date", { ascending: false })
    .limit(1000);
  if (error) fail(`reading social_videos failed: ${error.message}`);
  return new Map([...data].reverse().map((row) => [String(row.question_id), String(row.post_date)]));
}

function requestedExam(): ExamId {
  if (values.exam !== undefined) {
    return parseSocialExam(values.exam.toLowerCase()) ?? fail(`--exam must be one of ${SOCIAL_EXAMS.join(", ")}`);
  }
  if (values.question !== undefined) return examOfQuestion(values.question);
  return values.level === undefined ? examOfDay(date) : "jlpt";
}

function requestedLevels(exam: ExamId): readonly string[] {
  const { levels } = EXAMS[exam];
  if (values.level === undefined) return levels;
  const level = values.level.toLowerCase();
  return levels.includes(level) ? [level] : fail(`--level must be one of ${levels.join(", ")}`);
}

async function chooseQuestion(bank: Content): Promise<MunchQuestion | null> {
  if (store) return nextMunchOfDay(bank, await readHistory(store), date);
  const exam = requestedExam();
  if (!SOCIAL_EXAMS.includes(exam)) return null;
  const sequence = munchSequence(bank, exam, requestedLevels(exam));
  if (values.question !== undefined) return sequence.find((item) => item.id === values.question) ?? null;
  return pickMunch(sequence, date);
}

const question: MunchQuestion =
  (await chooseQuestion(content)) ??
  fail("no question fits the video; it needs four short choices, a short stem and a short explanation in every language");

async function openScene(page: Page, edition: MunchEdition): Promise<MunchScene> {
  await page.setContent(munchPage(question, edition), { waitUntil: "load" });
  await page.waitForSelector(READY_SELECTOR, { state: "attached", timeout: 60_000 });
  const { overflow, fonts } = await page.evaluate(() => ({
    overflow: document.documentElement.dataset.overflow ?? "",
    fonts: [...document.fonts].map((face) => ({ family: face.family.replace(/"/g, ""), status: face.status })),
  }));
  if (overflow !== "") throw new Error(`${question.id} ${edition.id}: text does not fit in ${overflow}`);
  const loaded = new Set(fonts.filter((face) => face.status === "loaded").map((face) => face.family));
  if (fonts.some((face) => face.status === "error") || !MUNCH_FONT_FAMILIES.every((family) => loaded.has(family))) {
    throw new Error("fonts did not load (needs network access to fonts.googleapis.com)");
  }
  return munchScene(question, edition.language);
}

async function capture(page: Page, scene: MunchScene, time: number): Promise<Buffer> {
  await page.evaluate(({ updates, solved }) => window.paint(updates, solved), {
    updates: munchFrame(scene, time),
    solved: isSolved(scene, time),
  });
  return page.screenshot({ type: "jpeg", quality: 95 });
}

function checkVideo(path: string, expectedSeconds: number) {
  const output = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,width,height:format=duration", "-of", "json", path], {
    encoding: "utf8",
  });
  const { streams, format } = JSON.parse(output) as {
    streams: { codec_name: string; width?: number; height?: number }[];
    format: { duration: string };
  };
  const picture = streams.find((stream) => stream.codec_name === "h264");
  const seconds = Number(format.duration);
  if (picture?.width !== VIDEO_SIZE.width || picture.height !== VIDEO_SIZE.height) throw new Error(`${path} has the wrong picture size`);
  if (!streams.some((stream) => stream.codec_name === "aac")) throw new Error(`${path} has no sound`);
  if (seconds > MAX_MUNCH_SECONDS || Math.abs(seconds - expectedSeconds) > 0.2) throw new Error(`${path} runs ${seconds}s, expected ${expectedSeconds}s`);
}

async function writeVideo(page: Page, scene: MunchScene, target: string, work: string) {
  const soundPath = join(work, "sound.wav");
  await writeFile(soundPath, munchSound(scene.timeline, scene.wrong.length));
  const encoder = spawn(
    "ffmpeg",
    [
      "-y", "-loglevel", "error",
      "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(MUNCH_FPS), "-i", "-",
      "-i", soundPath,
      "-map", "0:v", "-map", "1:a",
      "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
      "-c:v", "libx264", "-profile:v", "high", "-preset", "medium", "-crf", "20", "-r", String(MUNCH_FPS),
      "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
      "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2",
      "-shortest", "-movflags", "+faststart",
      target,
    ],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const finished = new Promise<void>((done, failed) => {
    encoder.once("error", failed);
    encoder.once("close", (code) => (code === 0 ? done() : failed(new Error(`ffmpeg exited with ${code}`))));
  });
  finished.catch(() => undefined);
  encoder.stdin.on("error", () => undefined);
  const frames = Math.round(scene.timeline.total * MUNCH_FPS);
  for (let index = 0; index < frames && encoder.exitCode === null; index += 1) {
    const frame = await capture(page, scene, index / MUNCH_FPS);
    if (!encoder.stdin.write(frame)) await Promise.race([once(encoder.stdin, "drain"), finished]);
  }
  encoder.stdin.end();
  await finished;
  checkVideo(target, scene.timeline.total);
}

type Entry = { edition: string; questionId: string; file: string; seconds: number; posts: MunchPost[] };

async function storeVideos(entries: readonly Entry[]) {
  if (!store) return;
  const rows = [];
  for (const entry of entries) {
    const key = munchVideoKey(date, entry.edition, entry.questionId);
    const uploaded = await uploadR2Object(key, await readFile(join(outDir, entry.file)), "video/mp4", {}, store.r2);
    if (!uploaded.ok) throw new Error(`uploading ${key} failed`);
    rows.push({ post_date: date, edition: entry.edition, question_id: entry.questionId, video_key: key, seconds: Number(entry.seconds.toFixed(1)) });
  }
  const { error } = await store.supabase.from("social_videos").upsert(rows, { onConflict: "post_date,edition" });
  if (error) throw new Error(`writing social_videos failed: ${error.message}`);
  console.log(`stored ${rows.length} videos for ${date}`);
}

const work = await mkdtemp(join(tmpdir(), "gokaku-munch-"));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { ...VIDEO_SIZE }, deviceScaleFactor: 1 });
  const entries: Entry[] = [];
  await mkdir(dirname(join(outDir, MUNCH_MANIFEST_FILE)), { recursive: true });
  if (!stills) await rm(join(outDir, MUNCH_MANIFEST_FILE), { force: true });
  for (const edition of editions) {
    const scene = await openScene(page, edition);
    const file = munchVideoPath(edition.id, question.id);
    if (stills) {
      for (const time of stills) {
        const path = join(outDir, file.replace(/\.mp4$/, `-${time.toFixed(2)}.jpg`));
        await writeFile(path, await capture(page, scene, time));
        console.log(path);
      }
      continue;
    }
    await writeVideo(page, scene, join(outDir, file), work);
    entries.push({ edition: edition.id, questionId: question.id, file, seconds: scene.timeline.total, posts: munchPosts(question, edition) });
    console.log(join(outDir, file));
  }
  if (!stills) await writeFile(join(outDir, MUNCH_MANIFEST_FILE), `${JSON.stringify(entries, null, 2)}\n`);
  await storeVideos(entries);
} finally {
  await browser.close();
  await rm(work, { recursive: true, force: true });
}
