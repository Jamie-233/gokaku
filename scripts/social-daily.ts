import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Page } from "@playwright/test";
import { loadContent } from "../src/content/model.ts";
import { readWorkingSnapshot } from "../src/content/snapshotFs.ts";
import { LEVELS, parseLevel } from "../src/domain/jlpt.ts";
import { signR2GetUrl } from "../src/server/r2Sign.ts";
import { captionsMarkdown } from "../src/social/captions.ts";
import { CAPTIONS_FILE, CAROUSEL_LANGUAGES, CAROUSEL_PLATFORMS, slidePath, videoPath, type Slide } from "../src/social/files.ts";
import { parseIsoDate, planDaily, todayInTokyo, type CardQuestion, type DailyListening } from "../src/social/pick.ts";
import {
  CARD_SIZE,
  VIDEO_SIZE,
  answerCard,
  coverCard,
  questionCard,
  tipCard,
  videoFrame,
  type Brand,
  type CardLanguage,
  type VideoFrame,
} from "../src/social/templates.ts";

const HOOK_SECONDS = 2;
const GAP_SECONDS = 0.5;
const COUNTDOWN = [3, 2, 1];
const ANSWER_SECONDS = 3.5;
const FPS = 30;
const SHORTEN_PAUSES = "silenceremove=stop_periods=-1:stop_threshold=-45dB:stop_duration=0.3:stop_silence=0.3";

const { values } = parseArgs({
  options: {
    date: { type: "string" },
    level: { type: "string" },
    out: { type: "string", default: ".social" },
  },
});

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const date = values.date === undefined ? todayInTokyo() : (parseIsoDate(values.date) ?? fail("--date must be YYYY-MM-DD"));
const levels =
  values.level === undefined ? LEVELS : [parseLevel(values.level.toLowerCase()) ?? fail("--level must be n1 to n5")];
const root = process.cwd();
const outDir = resolve(root, values.out, date);

const { content, errors } = loadContent(await readWorkingSnapshot(root));
if (errors.length > 0) fail(`content has ${errors.length} errors; run pnpm validate:content`);

const plan = planDaily(content, date, levels);
const brand: Brand = { markSvg: await readFile(join(root, "src/assets/brand/daruma.svg"), "utf8") };

async function screenshot(page: Page, html: string, size: { width: number; height: number }, path: string) {
  await page.setViewportSize(size);
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await mkdir(dirname(path), { recursive: true });
  await page.screenshot({ path, type: "png" });
}

function slideHtml(question: CardQuestion, slide: Slide, language: CardLanguage): string {
  if (slide === "cover") return coverCard(question, date, language, brand);
  if (slide === "question") return questionCard(question, date, brand);
  if (slide === "answer") return answerCard(question, date, language, brand);
  return tipCard(question, date, language, brand);
}

async function renderCarousels(page: Page, question: CardQuestion): Promise<string[]> {
  await rm(join(outDir, question.level), { recursive: true, force: true });
  const written: string[] = [];
  for (const platform of CAROUSEL_PLATFORMS) {
    for (const slide of ["cover", "question", "answer", "tip"] as const) {
      const path = join(outDir, slidePath(question.level, platform, slide));
      await screenshot(page, slideHtml(question, slide, CAROUSEL_LANGUAGES[platform]), CARD_SIZE, path);
      written.push(path);
    }
  }
  return written;
}

function ffprobeSeconds(path: string): number {
  const output = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], { encoding: "utf8" });
  return Number(output.trim());
}

async function fetchAudio(audioKey: string, target: string): Promise<boolean> {
  const url = await signR2GetUrl(audioKey, { signedAt: new Date(), expiresSeconds: 300, cacheControl: "no-store" });
  if (!url) {
    console.warn("R2 credentials not set; skipped the listening video");
    return false;
  }
  let response: Response;
  try {
    response = await fetch(url);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`R2 GET ${audioKey} failed (${message}); skipped the listening video`);
    return false;
  }
  if (!response.ok) {
    console.warn(`R2 GET ${audioKey} failed with status ${response.status}; skipped the listening video (run pnpm generate:audio --upload)`);
    return false;
  }
  await writeFile(target, Buffer.from(await response.arrayBuffer()));
  return true;
}

async function renderVideo(page: Page, listening: DailyListening): Promise<string | null> {
  const work = await mkdtemp(join(tmpdir(), "gokaku-social-"));
  try {
    const original = join(work, "original.mp3");
    if (!(await fetchAudio(listening.audioKey, original))) return null;
    const audio = join(work, "audio.wav");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", original, "-af", SHORTEN_PAUSES, audio]);
    const audioSeconds = ffprobeSeconds(audio);
    const segments: { frame: VideoFrame; seconds: number }[] = [
      { frame: { kind: "hook" }, seconds: HOOK_SECONDS },
      { frame: { kind: "listen" }, seconds: Math.max(audioSeconds - HOOK_SECONDS, 0) + GAP_SECONDS },
      ...COUNTDOWN.map((count) => ({ frame: { kind: "countdown", count } as const, seconds: 1 })),
      { frame: { kind: "answer" }, seconds: ANSWER_SECONDS },
    ];
    const list: string[] = [];
    for (const [index, segment] of segments.entries()) {
      const framePath = join(work, `frame-${index}.png`);
      await screenshot(page, videoFrame(listening.question, segment.frame, brand), VIDEO_SIZE, framePath);
      list.push(`file '${framePath}'`, `duration ${segment.seconds.toFixed(3)}`);
    }
    list.push(list[list.length - 2]);
    const listPath = join(work, "frames.txt");
    await writeFile(listPath, `${list.join("\n")}\n`);
    const total = segments.reduce((sum, segment) => sum + segment.seconds, 0);
    const target = join(outDir, videoPath(listening.question.id));
    await rm(dirname(target), { recursive: true, force: true });
    await mkdir(dirname(target), { recursive: true });
    execFileSync(
      "ffmpeg",
      [
        "-y", "-loglevel", "error",
        "-f", "concat", "-safe", "0", "-i", listPath,
        "-i", audio,
        "-filter_complex", `[0:v]fps=${FPS},format=yuv420p[v];[1:a]apad[a]`,
        "-map", "[v]", "-map", "[a]",
        "-t", total.toFixed(3),
        "-c:v", "libx264", "-profile:v", "high", "-preset", "medium", "-crf", "20", "-r", String(FPS),
        "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2",
        "-movflags", "+faststart",
        target,
      ],
      { stdio: "inherit" },
    );
    return target;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const written: string[] = [];
  for (const question of plan.cards) written.push(...(await renderCarousels(page, question)));
  const video = plan.listening ? await renderVideo(page, plan.listening) : null;
  if (!plan.listening) console.warn("no public listening question with text choices for these levels; skipped the listening video");
  if (video) written.push(video);
  const captionsPath = join(outDir, CAPTIONS_FILE);
  await writeFile(captionsPath, captionsMarkdown(video ? plan : { ...plan, listening: null }));
  written.push(captionsPath);
  console.log(`${date}: ${plan.cards.map((question) => question.id).join(", ")}${plan.listening ? `, video ${plan.listening.question.id}` : ""}`);
  for (const path of written) console.log(path);
} finally {
  await browser.close();
}
