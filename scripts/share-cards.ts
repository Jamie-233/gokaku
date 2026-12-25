import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire, register } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { chromium, type Page } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EXAM_IDS, EXAMS, type ExamId } from "../src/domain/exams.ts";
import { LANGUAGE_CODES, type LanguageCode } from "../src/i18n/languages.ts";

const CARD_SIZE = { width: 1200, height: 630 } as const;
const MAX_BYTES = 160_000;
const JPEG_QUALITIES = [90, 86, 82, 76, 70] as const;

const DEFAULT_SNACK_LABELS: Partial<Record<ExamId, string>> = {
  jlpt: "N2",
  toeic: "700",
};

type FontSpec = {
  family: string;
  bodyWeight: number;
  stylesheet: string;
};

const LANGUAGE_FONTS: Record<LanguageCode, FontSpec> = {
  zh: {
    family: "Chiron GoRound TC",
    bodyWeight: 500,
    stylesheet: "https://fonts.googleapis.com/css2?family=Chiron+GoRound+TC:wght@500;800&display=block",
  },
  ja: {
    family: "M PLUS Rounded 1c",
    bodyWeight: 500,
    stylesheet: "https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@500;800&display=block",
  },
  en: {
    family: "Baloo 2",
    bodyWeight: 600,
    stylesheet: "https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;800&display=block",
  },
  vi: {
    family: "Baloo 2",
    bodyWeight: 600,
    stylesheet: "https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;800&display=block",
  },
};

type Messages = {
  home?: { kicker?: string; title?: string; endBody?: string };
  play?: { exams?: Record<string, string>; examScale?: Record<string, string> };
};

type CardSpec = {
  file: string;
  language: LanguageCode;
  snackExam: ExamId;
  snackLabel: string;
  pill: string;
  titleLines: [string, string];
  subtitle: string;
};

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "..");
const srcRoot = resolve(repoRoot, "src");

function registerTsxLoader() {
  const require = createRequire(import.meta.url);
  const tsUrl = pathToFileURL(require.resolve("typescript")).href;
  const loaderSource = `
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, resolve as resolvePath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from ${JSON.stringify(tsUrl)};

const SRC_ROOT = ${JSON.stringify(srcRoot)};

function resolveCandidate(basePath) {
  const candidates = extname(basePath) ? [basePath] : [basePath + ".tsx", basePath + ".ts", basePath];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return pathToFileURL(candidate).href;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const resolved = resolveCandidate(resolvePath(SRC_ROOT, specifier.slice(2)));
    if (resolved) return { url: resolved, shortCircuit: true };
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    const base = resolvePath(dirname(fileURLToPath(context.parentURL)), specifier);
    const resolved = resolveCandidate(base);
    if (resolved) return { url: resolved, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith("file:") && url.endsWith(".tsx")) {
    const filePath = fileURLToPath(url);
    const source = readFileSync(filePath, "utf8");
    const output = ts.transpileModule(source, {
      fileName: filePath,
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    });
    return { format: "module", source: output.outputText, shortCircuit: true };
  }
  return nextLoad(url, context);
}
`;
  register(`data:text/javascript;base64,${Buffer.from(loaderSource, "utf8").toString("base64")}`);
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function liveExams(): ExamId[] {
  return EXAM_IDS.filter((exam) => EXAMS[exam].status === "live");
}

type ExamUiModule = {
  orderedExams?: (locale: string) => { live: ExamId[] };
  homeExams?: (locale: string) => { focus: ExamId | null };
};

function firstOpenExam(ui: ExamUiModule, language: LanguageCode, live: readonly ExamId[]): ExamId {
  const chosen = ui.orderedExams ? ui.orderedExams(language).live[0] : ui.homeExams?.(language).focus;
  if (chosen && live.includes(chosen)) return chosen;
  return live[0];
}

function snackLabelFor(exam: ExamId): string {
  const definition = EXAMS[exam] as { startingTarget?: string | null; levels: readonly string[] };
  if (definition.startingTarget) return definition.startingTarget.toUpperCase();
  const fallback = DEFAULT_SNACK_LABELS[exam];
  if (fallback) return fallback;
  const firstLevel = definition.levels[0];
  return firstLevel && firstLevel !== "all" ? firstLevel.toUpperCase() : "";
}

function requiredText(value: string | undefined, key: string, language: LanguageCode): string {
  if (!value || !value.trim()) throw new Error(`missing message key "${key}" for language "${language}"`);
  return value.trim();
}

function twoLines(title: string, language: LanguageCode): [string, string] {
  const parts = title.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (parts.length !== 2) throw new Error(`expected home.title to have 2 lines for "${language}", got ${parts.length}`);
  return [parts[0], parts[1]];
}

async function loadMessages(messagesDir: string, language: LanguageCode): Promise<Messages> {
  const filePath = join(messagesDir, `${language}.json`);
  if (!existsSync(filePath)) throw new Error(`messages file not found: ${filePath}`);
  return JSON.parse(await readFile(filePath, "utf8")) as Messages;
}

const STYLE = `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: ${CARD_SIZE.width}px; height: ${CARD_SIZE.height}px; overflow: hidden; }
body {
  background: #FFCBDD;
  color: #222222;
  font-family: var(--font-heading);
  -webkit-font-smoothing: antialiased;
}
.card {
  position: relative;
  width: ${CARD_SIZE.width}px;
  height: ${CARD_SIZE.height}px;
  overflow: hidden;
  background: #FFCBDD;
}
.left {
  position: absolute;
  left: 64px;
  top: 62px;
  bottom: 50px;
  width: 590px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  z-index: 2;
}
.pill {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  background: #FFFFFF;
  border: 2.5px solid #222222;
  border-radius: 999px;
  padding: 10px 28px;
  font-family: var(--font-heading);
  font-weight: 800;
  font-size: 26px;
  line-height: 1.3;
  color: #222222;
  white-space: nowrap;
}
.title {
  margin-top: 30px;
  font-family: var(--font-heading);
  font-weight: 800;
  font-size: 88px;
  line-height: 1.16;
  letter-spacing: 0.01em;
  color: #222222;
}
.title-line {
  display: block;
  white-space: nowrap;
}
.subtitle {
  margin-top: 24px;
  font-family: var(--font-heading);
  font-weight: var(--body-weight);
  font-size: 30px;
  line-height: 1.45;
  color: #222222;
  max-width: 100%;
}
.brand {
  margin-top: auto;
  display: inline-flex;
  align-items: center;
  gap: 14px;
  font-family: var(--font-heading);
  font-weight: 800;
  font-size: 34px;
  line-height: 1;
  color: #222222;
}
.brand-face {
  width: 46px;
  height: 54px;
  flex: none;
  display: block;
}
.monster-wrap {
  position: absolute;
  right: 34px;
  bottom: -22px;
  width: 468px;
  z-index: 1;
}
.relative { position: relative; }
.absolute { position: absolute; }
.inset-0 { inset: 0; }
.inset-x-0 { left: 0; right: 0; }
.mx-auto { margin-inline: auto; }
.size-full { width: 100%; height: 100%; }
.w-full { width: 100%; }
.block { display: block; }
.hidden { display: none; }
.overflow-visible { overflow: visible; }
.pointer-events-none { pointer-events: none; }
.font-extrabold { font-weight: 800; }
.font-\\[family-name\\:var\\(--font-heading\\)\\] { font-family: var(--font-heading); }
.lg\\:hidden { display: none; }
.lg\\:block { display: block; }
.lg\\:aspect-\\[390\\/452\\] { aspect-ratio: 390 / 452; }
.lg\\:max-w-\\[500px\\] { max-width: 500px; }
.lg\\:top-\\[45\\.5\\%\\] { top: 45.5%; }
.lg\\:w-\\[47\\%\\] { width: 47%; }
.monster-wrap > div {
  width: 100%;
  max-width: none;
  aspect-ratio: 390 / 452;
}
`;

const FIT_SCRIPT = `
document.body.getBoundingClientRect();
document.fonts.ready.then(() => {
  const left = document.querySelector(".left");
  const maxWidth = left.clientWidth;
  const pill = document.querySelector(".pill");
  let pillSize = parseFloat(getComputedStyle(pill).fontSize);
  while (pill.scrollWidth > maxWidth && pillSize > 16) {
    pillSize -= 1;
    pill.style.fontSize = pillSize + "px";
  }
  const title = document.querySelector(".title");
  const lines = [...title.querySelectorAll(".title-line")];
  let titleSize = parseFloat(getComputedStyle(title).fontSize);
  const titleTooWide = () => lines.some((line) => line.getBoundingClientRect().width > maxWidth);
  while (titleTooWide() && titleSize > 44) {
    titleSize -= 1;
    title.style.fontSize = titleSize + "px";
  }
  const subtitle = document.querySelector(".subtitle");
  let subSize = parseFloat(getComputedStyle(subtitle).fontSize);
  const brand = document.querySelector(".brand");
  const overlapsBrand = () => subtitle.getBoundingClientRect().bottom + 18 > brand.getBoundingClientRect().top;
  while (overlapsBrand() && subSize > 20) {
    subSize -= 1;
    subtitle.style.fontSize = subSize + "px";
  }
  document.documentElement.dataset.ready = "true";
});
`;

function renderHtml(spec: CardSpec, monsterHtml: string, faceHtml: string, siteName: string): string {
  const font = LANGUAGE_FONTS[spec.language];
  const lines = spec.titleLines.map((line) => `<span class="title-line">${escapeHtml(line)}</span>`).join("");
  return `<!doctype html>
<html lang="${spec.language}">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="${font.stylesheet}">
<style>:root{--font-heading:"${font.family}",sans-serif;--body-weight:${font.bodyWeight};}${STYLE}</style>
</head>
<body>
<main class="card">
  <div class="left">
    <p class="pill">${escapeHtml(spec.pill)}</p>
    <h1 class="title">${lines}</h1>
    <p class="subtitle">${escapeHtml(spec.subtitle)}</p>
    <div class="brand">${faceHtml}<span>${escapeHtml(siteName)}</span></div>
  </div>
  <div class="monster-wrap">${monsterHtml}</div>
</main>
<script>${FIT_SCRIPT}</script>
</body>
</html>`;
}

async function renderCard(page: Page, spec: CardSpec, html: string): Promise<Buffer> {
  const font = LANGUAGE_FONTS[spec.language];
  await page.setContent(html, { waitUntil: "load" });
  await page.waitForSelector("html[data-ready]", { state: "attached", timeout: 60_000 });
  const check = await page.evaluate(async (expectedFamily) => {
    await document.fonts.ready;
    const faces = [...document.fonts].map((face) => ({
      family: face.family.replace(/^["']|["']$/g, ""),
      weight: face.weight,
      status: face.status,
    }));
    const h1 = document.querySelector(".title")!;
    const left = document.querySelector(".left")!;
    const monster = document.querySelector(".monster-wrap")!;
    const leftItems = [...left.children].map((node) => node.getBoundingClientRect().right);
    const maxTextRight = Math.max(...leftItems);
    const monsterBodyLeft = monster.getBoundingClientRect().left - (15 / 390) * monster.getBoundingClientRect().width;
    return {
      faces,
      fontCheck800: document.fonts.check(`800 48px "${expectedFamily}"`),
      computedFamily: getComputedStyle(h1).fontFamily,
      maxTextRight,
      monsterBodyLeft,
      gap: monsterBodyLeft - maxTextRight,
    };
  }, font.family);
  const failed = check.faces.filter((face) => face.status === "error");
  const loadedBold = check.faces.some(
    (face) => face.family === font.family && face.weight === "800" && face.status === "loaded",
  );
  if (failed.length > 0 || !loadedBold || !check.fontCheck800 || !check.computedFamily.includes(font.family)) {
    throw new Error(`font "${font.family}" 800 did not load for ${spec.file} (computed: ${check.computedFamily})`);
  }
  if (check.gap < 16) {
    throw new Error(`text is too close to the monster in ${spec.file} (gap ${check.gap.toFixed(1)}px)`);
  }
  for (const quality of JPEG_QUALITIES) {
    const buffer = await page.screenshot({ type: "jpeg", quality });
    if (buffer.byteLength <= MAX_BYTES) return buffer;
  }
  throw new Error(`${spec.file} exceeded ${MAX_BYTES} bytes even at lowest quality`);
}

async function main() {
  const { values } = parseArgs({
    options: {
      messages: { type: "string", default: "messages" },
      out: { type: "string", default: "src/assets/share" },
    },
  });
  registerTsxLoader();
  const [{ ExamSnack }, { HungryMonster, PeekMonster }, ui, { SITE_NAME }] = await Promise.all([
    import("../src/components/home/snacks.tsx"),
    import("../src/components/home/monsters.tsx"),
    import("../src/domain/examUi.ts"),
    import("../src/seo/site.ts"),
  ]);
  const messagesDir = resolve(process.cwd(), values.messages);
  const outDir = resolve(process.cwd(), values.out);
  const live = liveExams();
  if (live.length === 0) throw new Error("no live exams found in src/domain/exams.ts");

  const specs: CardSpec[] = [];
  for (const language of LANGUAGE_CODES) {
    const messages = await loadMessages(messagesDir, language);
    const titleLines = twoLines(requiredText(messages.home?.title, "home.title", language), language);
    const subtitle = requiredText(messages.home?.endBody, "home.endBody", language);
    const homeExam = firstOpenExam(ui as ExamUiModule, language, live);
    specs.push({
      file: `home-${language}.jpg`,
      language,
      snackExam: homeExam,
      snackLabel: snackLabelFor(homeExam),
      pill: requiredText(messages.home?.kicker, "home.kicker", language),
      titleLines,
      subtitle,
    });
    for (const exam of live) {
      const name = requiredText(messages.play?.exams?.[exam], `play.exams.${exam}`, language);
      const scale = requiredText(messages.play?.examScale?.[exam], `play.examScale.${exam}`, language);
      specs.push({
        file: `${exam}-${language}.jpg`,
        language,
        snackExam: exam,
        snackLabel: snackLabelFor(exam),
        pill: `${name} · ${scale}`,
        titleLines,
        subtitle,
      });
    }
  }

  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { ...CARD_SIZE }, deviceScaleFactor: 1 });
    for (const spec of specs) {
      const monsterHtml = renderToStaticMarkup(
        createElement(HungryMonster, null, createElement(ExamSnack, { exam: spec.snackExam, label: spec.snackLabel })),
      );
      const faceHtml = renderToStaticMarkup(createElement(PeekMonster, { className: "brand-face" }));
      const html = renderHtml(spec, monsterHtml, faceHtml, SITE_NAME);
      const buffer = await renderCard(page, spec, html);
      const target = join(outDir, spec.file);
      await writeFile(target, buffer);
      console.log(`${spec.file} (${(buffer.byteLength / 1024).toFixed(1)} KB)`);
    }
  } finally {
    await browser.close();
  }
}

await main();
