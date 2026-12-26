import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Page } from "@playwright/test";
import { loadContent } from "../src/content/model.ts";
import { readWorkingSnapshot } from "../src/content/snapshotFs.ts";
import { EXAMS } from "../src/domain/exams.ts";
import { readR2SignConfig, signR2GetUrl } from "../src/server/r2Sign.ts";
import { captionsMarkdown } from "../src/social/captions.ts";
import {
  AUDIO_SECONDS_CACHE_FILE,
  BRAND_MARK_FILE,
  CAPTIONS_FILE,
  IMAGE_SETS,
  IMAGE_SET_NAMES,
  slidePath,
  videoPath,
  type ImageSetSpec,
  type Slide,
} from "../src/social/files.ts";
import { parseIsoDate, todayInTokyo } from "../src/social/dates.ts";
import {
  listeningCandidates,
  pickListening,
  planDaily,
  type CardQuestion,
  type DailyListening,
} from "../src/social/pick.ts";
import { SOCIAL_EXAMS, parseSocialExam, questionSlug, socialProfile } from "../src/social/profile.ts";
import { examOfDay } from "../src/social/rotation.ts";
import {
  CARD_SIZE,
  FONT_FAMILIES,
  READY_SELECTOR,
  VIDEO_SIZE,
  answerCard,
  coverCard,
  questionCard,
  tipCard,
  videoFrame,
  type Brand,
} from "../src/social/templates.ts";
import { MAX_VIDEO_SECONDS, timelineSeconds, videoTimeline, type Segment } from "../src/social/timeline.ts";

const FPS = 30;
const SHORTEN_PAUSES = "silenceremove=stop_periods=-1:stop_threshold=-45dB:stop_duration=0.3:stop_silence=0.3";

const { values } = parseArgs({
  options: {
    date: { type: "string" },
    exam: { type: "string" },
    level: { type: "string" },
    out: { type: "string", default: ".social" },
  },
});

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const date = values.date === undefined ? todayInTokyo() : (parseIsoDate(values.date) ?? fail("--date must be YYYY-MM-DD"));
const exam = values.exam === undefined ? values.level === undefined ? examOfDay(date) : "jlpt" : (parseSocialExam(values.exam.toLowerCase()) ?? fail(`--exam must be one of ${SOCIAL_EXAMS.join(", ")}`));
if (values.level !== undefined && !EXAMS[exam].levels.includes(values.level.toLowerCase())) fail(`--level must be one of ${EXAMS[exam].levels.join(", ")}`);
const levels = values.level === undefined ? EXAMS[exam].levels : [values.level.toLowerCase()];
const root = process.cwd();
const outRoot = resolve(root, values.out);
const outDir = join(outRoot, date);
const secondsCachePath = join(outRoot, AUDIO_SECONDS_CACHE_FILE);

const { content, errors } = loadContent(await readWorkingSnapshot(root));
if (errors.length > 0) fail(`content has ${errors.length} errors; run pnpm validate:content`);

const plan = planDaily(content, exam, date, levels);
const brand: Brand = { markSvg: await readFile(join(root, BRAND_MARK_FILE), "utf8") };

async function screenshot(page: Page, html: string, size: { width: number; height: number }, path: string) {
  await page.setViewportSize(size);
  await page.setContent(html, { waitUntil: "load" });
  await page.waitForSelector(READY_SELECTOR, { state: "attached", timeout: 30_000 });
  const fonts = await page.evaluate(() => [...document.fonts].map((face) => ({ family: face.family.replace(/"/g, ""), status: face.status })));
  const loaded = new Set(fonts.filter((face) => face.status === "loaded").map((face) => face.family));
  const failed = fonts.filter((face) => face.status === "error");
  if (loaded.size === 0 || failed.length > 0 || !FONT_FAMILIES.some((family) => loaded.has(family))) {
    throw new Error(`fonts did not load for ${path} (needs network access to fonts.googleapis.com)`);
  }
  await mkdir(dirname(path), { recursive: true });
  await page.screenshot({ path, type: "png" });
}

function slideHtml(question: CardQuestion, slide: Slide, set: ImageSetSpec): string {
  if (slide === "cover") return coverCard(question, date, set, brand);
  if (slide === "question") return questionCard(question, date, set, brand);
  if (slide === "answer") return answerCard(question, date, set, brand);
  return tipCard(question, date, set, brand);
}

async function renderImages(page: Page, question: CardQuestion): Promise<string[]> {
  await rm(join(outDir, questionSlug(question)), { recursive: true, force: true });
  const written: string[] = [];
  for (const name of IMAGE_SET_NAMES) {
    const set = IMAGE_SETS[name];
    for (const slide of set.slides) {
      const path = join(outDir, slidePath(questionSlug(question), name, slide));
      await screenshot(page, slideHtml(question, slide, set), CARD_SIZE, path);
      written.push(path);
    }
  }
  return written;
}

function ffprobeSeconds(path: string): number {
  const output = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], { encoding: "utf8" });
  return Number(output.trim());
}

type Measured = { path: string; seconds: number };

async function readSecondsCache(): Promise<Map<string, number>> {
  const raw = await readFile(secondsCachePath, "utf8").catch(() => "{}");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = {};
  }
  const entries = typeof parsed === "object" && parsed !== null ? Object.entries(parsed) : [];
  return new Map(entries.filter((entry): entry is [string, number] => typeof entry[1] === "number" && entry[1] > 0));
}

async function writeSecondsCache(cache: ReadonlyMap<string, number>) {
  await mkdir(dirname(secondsCachePath), { recursive: true });
  await writeFile(secondsCachePath, `${JSON.stringify(Object.fromEntries([...cache].sort(([a], [b]) => a.localeCompare(b))), null, 2)}\n`);
}

async function downloadShortened(audioKey: string, work: string): Promise<Measured | string> {
  const url = await signR2GetUrl(audioKey, { signedAt: new Date(), expiresSeconds: 300, cacheControl: "no-store" });
  if (!url) return "R2 credentials not set";
  let response: Response;
  try {
    response = await fetch(url);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  if (!response.ok) return `status ${response.status}`;
  const name = audioKey.replace(/[^A-Za-z0-9-]+/g, "_");
  const original = join(work, `${name}.mp3`);
  const shortened = join(work, `${name}.wav`);
  await writeFile(original, Buffer.from(await response.arrayBuffer()));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", original, "-af", SHORTEN_PAUSES, shortened]);
  return { path: shortened, seconds: ffprobeSeconds(shortened) };
}

type VideoChoice = { kind: "ready"; listening: DailyListening; audio: Measured } | { kind: "skipped"; reason: string };

function secondsLabel(seconds: number): string {
  return `${seconds.toFixed(1)} 秒`;
}

async function chooseVideo(work: string): Promise<VideoChoice> {
  if (!socialProfile(exam).listening) return { kind: "skipped", reason: `${socialProfile(exam).name} 只发图片和动画短片。` };
  const candidates = listeningCandidates(content, exam, levels);
  if (candidates.length === 0) return { kind: "skipped", reason: "所选级别没有可公开、选项为文字的听力题。" };
  if (!readR2SignConfig()) return { kind: "skipped", reason: "没有设置 R2 凭据，下载不到听力音频。" };
  const cache = await readSecondsCache();
  const measured = new Map<string, Measured>();
  const unreachable = new Set<string>();
  async function measure(item: DailyListening): Promise<Measured | null> {
    const known = measured.get(item.audioKey);
    if (known) return known;
    const result = await downloadShortened(item.audioKey, work);
    if (typeof result === "string") {
      console.warn(`R2 GET ${item.audioKey} failed (${result}); run pnpm generate:audio --upload`);
      unreachable.add(item.audioKey);
      return null;
    }
    measured.set(item.audioKey, result);
    cache.set(item.audioKey, result.seconds);
    return result;
  }
  try {
    for (const item of candidates) if (!cache.has(item.audioKey)) await measure(item);
    for (;;) {
      const fitting = candidates.filter((item) => {
        const seconds = cache.get(item.audioKey);
        return !unreachable.has(item.audioKey) && seconds !== undefined && videoTimeline(seconds) !== null;
      });
      const picked = pickListening(fitting, date);
      if (!picked) break;
      const audio = await measure(picked);
      if (audio && videoTimeline(audio.seconds)) return { kind: "ready", listening: picked, audio };
    }
  } finally {
    await writeSecondsCache(cache);
  }
  const checked = candidates
    .flatMap((item) => {
      const seconds = cache.get(item.audioKey);
      return seconds === undefined ? [] : [`${item.question.id} ${secondsLabel(seconds)}`];
    })
    .join("、");
  return {
    kind: "skipped",
    reason: `没有一道听力题在压缩停顿后能放进 ${MAX_VIDEO_SECONDS} 秒的视频（音频加倒计时和答案页）。已检查：${checked || "无"}。`,
  };
}

async function renderVideo(page: Page, listening: DailyListening, audio: Measured, work: string): Promise<string> {
  const segments: Segment[] | null = videoTimeline(audio.seconds);
  if (!segments) throw new Error(`${listening.question.id}: ${audio.seconds}s of audio does not fit in ${MAX_VIDEO_SECONDS}s`);
  const total = timelineSeconds(segments);
  const list: string[] = [];
  for (const [index, segment] of segments.entries()) {
    const framePath = join(work, `frame-${index}.png`);
    await screenshot(page, videoFrame(listening, segment.frame, brand), VIDEO_SIZE, framePath);
    list.push(`file '${framePath}'`, `duration ${segment.seconds.toFixed(3)}`);
  }
  list.push(list[list.length - 2]);
  const listPath = join(work, "frames.txt");
  await writeFile(listPath, `${list.join("\n")}\n`);
  const target = join(outDir, videoPath(listening.question.id));
  await mkdir(dirname(target), { recursive: true });
  execFileSync(
    "ffmpeg",
    [
      "-y", "-loglevel", "error",
      "-f", "concat", "-safe", "0", "-i", listPath,
      "-i", audio.path,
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
  const encoded = ffprobeSeconds(target);
  if (encoded > MAX_VIDEO_SECONDS) throw new Error(`${target} runs ${encoded}s, over ${MAX_VIDEO_SECONDS}s`);
  return target;
}

const work = await mkdtemp(join(tmpdir(), "gokaku-social-"));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const written: string[] = [];
  for (const question of plan.cards) written.push(...(await renderImages(page, question)));
  await rm(join(outDir, "listening"), { recursive: true, force: true });
  const video = await chooseVideo(work);
  if (video.kind === "ready") written.push(await renderVideo(page, video.listening, video.audio, work));
  else console.warn(`skipped the listening video: ${video.reason}`);
  const captionsPath = join(outDir, CAPTIONS_FILE);
  await writeFile(captionsPath, captionsMarkdown(plan, video));
  written.push(captionsPath);
  const videoId = video.kind === "ready" ? `, video ${video.listening.question.id}` : "";
  console.log(`${date}: ${plan.cards.map((question) => question.id).join(", ")}${videoId}`);
  for (const path of written) console.log(path);
} finally {
  await browser.close();
  await rm(work, { recursive: true, force: true });
}
