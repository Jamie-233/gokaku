import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LANGUAGE_CODES } from "@/i18n/languages";

const script = path.join(import.meta.dirname, "../../scripts/check-font-preloads.ts");
const FONT = '<link rel="preload" href="/font.woff2" as="font" crossorigin="" type="font/woff2"/>';
const IMAGE = '<link rel="preload" href="/image.svg" as="image"/>';

let dir: string;

function writePages(fontCount: (locale: string) => number) {
  for (const locale of LANGUAGE_CODES) writeFileSync(path.join(dir, `${locale}.html`), `<head>${IMAGE.repeat(20)}${FONT.repeat(fontCount(locale))}</head>`);
}

function check() {
  return spawnSync(process.execPath, [script, "--dir", dir], { encoding: "utf8", env: { PATH: process.env.PATH ?? "", NODE_ENV: "test" } });
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "font-preloads-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("scripts/check-font-preloads.ts", () => {
  it("passes when every language preloads a handful of fonts", () => {
    writePages(() => 8);
    const run = check();
    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
    expect(run.stdout).toContain("zh.html=8");
  });

  it("fails when one language preloads too many fonts", () => {
    writePages((locale) => (locale === "zh" ? 365 : 5));
    const run = check();
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("zh.html=365");
  });

  it("fails when the build output is missing", () => {
    const run = check();
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("run pnpm build first");
  });
});
