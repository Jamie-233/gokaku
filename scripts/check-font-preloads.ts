import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { LANGUAGE_CODES } from "../src/i18n/languages.ts";

const MAX_FONT_PRELOADS = 8;

const { values } = parseArgs({ options: { dir: { type: "string", default: ".next/server/app" } } });

const pages = LANGUAGE_CODES.map((locale) => path.join(values.dir, `${locale}.html`));
const missing = pages.filter((page) => !existsSync(page));

if (missing.length > 0) {
  console.error(`[font-preloads:failed] missing ${missing.join(", ")}; run pnpm build first`);
  process.exit(1);
}

const counts = pages.map((page) => {
  const preloads = readFileSync(page, "utf8").match(/<link\b[^>]*\brel="preload"[^>]*>/g) ?? [];
  return { page, count: preloads.filter((link) => link.includes('as="font"')).length };
});
const summary = counts.map(({ page, count }) => `${path.basename(page)}=${count}`).join(" ");

if (counts.some(({ count }) => count > MAX_FONT_PRELOADS)) {
  console.error(`[font-preloads:failed] limit=${MAX_FONT_PRELOADS} ${summary}`);
  process.exit(1);
}

console.log(`[font-preloads:ok] limit=${MAX_FONT_PRELOADS} ${summary}`);
