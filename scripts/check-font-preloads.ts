import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { brotliCompressSync, constants } from "node:zlib";
import { LANGUAGE_CODES } from "../src/i18n/languages.ts";

const MAX_FONT_PRELOADS = 8;
const MAX_STYLESHEET_KB = 90;
const CDN_BROTLI_QUALITY = 4;

const { values } = parseArgs({ options: { dir: { type: "string", default: ".next/server/app" } } });

const buildRoot = path.resolve(values.dir, "../..");
const pages = LANGUAGE_CODES.map((locale) => path.join(values.dir, `${locale}.html`));
const missing = pages.filter((page) => !existsSync(page));

if (missing.length > 0) {
  console.error(`[font-preloads:failed] missing ${missing.join(", ")}; run pnpm build first`);
  process.exit(1);
}

function compressedSize(file: string): number {
  return brotliCompressSync(readFileSync(file), { params: { [constants.BROTLI_PARAM_QUALITY]: CDN_BROTLI_QUALITY } }).length;
}

const results = pages.map((page) => {
  const links = readFileSync(page, "utf8").match(/<link\b[^>]*>/g) ?? [];
  const fonts = links.filter((link) => link.includes('rel="preload"') && link.includes('as="font"')).length;
  const stylesheets = links
    .filter((link) => link.includes('rel="stylesheet"'))
    .flatMap((link) => link.match(/href="\/_next\/([^"?]+)/)?.[1] ?? []);
  const bytes = stylesheets.reduce((total, file) => total + compressedSize(path.join(buildRoot, file)), 0);
  return { name: path.basename(page), fonts, stylesheets: stylesheets.length, stylesheetKb: Math.ceil(bytes / 1024) };
});

const limits = `fonts<=${MAX_FONT_PRELOADS} css<=${MAX_STYLESHEET_KB}KB`;
const summary = results.map(({ name, fonts, stylesheetKb }) => `${name}=${fonts}/${stylesheetKb}KB`).join(" ");
const unstyled = results.filter(({ stylesheets }) => stylesheets === 0).map(({ name }) => name);

if (unstyled.length > 0) {
  console.error(`[font-preloads:failed] no stylesheet found in ${unstyled.join(", ")}`);
  process.exit(1);
}

if (results.some(({ fonts, stylesheetKb }) => fonts > MAX_FONT_PRELOADS || stylesheetKb > MAX_STYLESHEET_KB)) {
  console.error(`[font-preloads:failed] ${limits} ${summary}`);
  process.exit(1);
}

console.log(`[font-preloads:ok] ${limits} ${summary}`);
