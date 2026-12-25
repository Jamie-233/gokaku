import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Page } from "@playwright/test";
import { jlptContent, loadContent } from "../src/content/model.ts";
import { readWorkingSnapshot } from "../src/content/snapshotFs.ts";
import { LEVELS, parseLevel } from "../src/domain/jlpt.ts";
import { LANGUAGE_CODES, isLanguageCode, type LanguageCode } from "../src/i18n/languages.ts";
import { MUNCH_MANIFEST_FILE, munchVideoPath } from "../src/social/files.ts";
import { munchCaption, type MunchCaption } from "../src/social/munch/caption.ts";
import { munchSequence, pickMunch, type MunchQuestion } from "../src/social/munch/pick.ts";
import { MUNCH_FONT_FAMILIES, isSolved, munchFrame, munchPage, munchScene, type MunchScene, type Paint } from "../src/social/munch/scene.ts";
import { munchSound } from "../src/social/munch/sound.ts";
import { MAX_MUNCH_SECONDS, MUNCH_FPS } from "../src/social/munch/timeline.ts";
import { parseIsoDate, todayInTokyo } from "../src/social/pick.ts";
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
    level: { type: "string" },
    question: { type: "string" },
    out: { type: "string", default: ".social" },
    stills: { type: "string" },
  },
});

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const date = values.date === undefined ? todayInTokyo() : (parseIsoDate(values.date) ?? fail("--date must be YYYY-MM-DD"));
const levels =
  values.level === undefined ? LEVELS : [parseLevel(values.level.toLowerCase()) ?? fail("--level must be n1 to n5")];
const languages: LanguageCode[] = (values.language ?? LANGUAGE_CODES).map((code) =>
  isLanguageCode(code) ? code : fail(`--language must be one of ${LANGUAGE_CODES.join(", ")}`),
);
const stills = values.stills?.split(",").map((part) => {
  const time = Number(part);
  return Number.isFinite(time) && time >= 0 ? time : fail("--stills must be seconds separated by commas");
});
const outDir = join(resolve(process.cwd(), values.out), date);

const { content, errors } = loadContent(await readWorkingSnapshot(process.cwd()));
if (errors.length > 0) fail(`content has ${errors.length} errors; run pnpm validate:content`);
const sequence = munchSequence(jlptContent(content), levels);
const question: MunchQuestion =
  (values.question === undefined ? pickMunch(sequence, date) : sequence.find((item) => item.id === values.question)) ??
  fail("no question fits the video; it needs four short choices, a short stem and a short explanation in every language");

async function openScene(page: Page, language: LanguageCode): Promise<MunchScene> {
  await page.setContent(munchPage(question, language), { waitUntil: "load" });
  await page.waitForSelector(READY_SELECTOR, { state: "attached", timeout: 60_000 });
  const { overflow, fonts } = await page.evaluate(() => ({
    overflow: document.documentElement.dataset.overflow ?? "",
    fonts: [...document.fonts].map((face) => ({ family: face.family.replace(/"/g, ""), status: face.status })),
  }));
  if (overflow !== "") throw new Error(`${question.id} ${language}: text does not fit in ${overflow}`);
  const loaded = new Set(fonts.filter((face) => face.status === "loaded").map((face) => face.family));
  if (fonts.some((face) => face.status === "error") || !MUNCH_FONT_FAMILIES.every((family) => loaded.has(family))) {
    throw new Error("fonts did not load (needs network access to fonts.googleapis.com)");
  }
  return munchScene(question, language);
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

type Entry = MunchCaption & { language: LanguageCode; questionId: string; file: string; seconds: number };

const work = await mkdtemp(join(tmpdir(), "gokaku-munch-"));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { ...VIDEO_SIZE }, deviceScaleFactor: 1 });
  const entries: Entry[] = [];
  await mkdir(dirname(join(outDir, MUNCH_MANIFEST_FILE)), { recursive: true });
  if (!stills) await rm(join(outDir, MUNCH_MANIFEST_FILE), { force: true });
  for (const language of languages) {
    const scene = await openScene(page, language);
    const file = munchVideoPath(language, question.id);
    if (stills) {
      for (const time of stills) {
        const path = join(outDir, file.replace(/\.mp4$/, `-${time.toFixed(2)}.jpg`));
        await writeFile(path, await capture(page, scene, time));
        console.log(path);
      }
      continue;
    }
    await writeVideo(page, scene, join(outDir, file), work);
    entries.push({ language, questionId: question.id, file, seconds: scene.timeline.total, ...munchCaption(question, language, "youtube") });
    console.log(join(outDir, file));
  }
  if (!stills) await writeFile(join(outDir, MUNCH_MANIFEST_FILE), `${JSON.stringify(entries, null, 2)}\n`);
} finally {
  await browser.close();
  await rm(work, { recursive: true, force: true });
}
