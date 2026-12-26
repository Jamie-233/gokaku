import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LANGUAGE_CODES } from "@/i18n/languages";

const script = path.join(import.meta.dirname, "../../scripts/check-font-preloads.ts");
const FONT = '<link rel="preload" href="/font.woff2" as="font" crossorigin="" type="font/woff2"/>';
const IMAGE = '<link rel="preload" href="/image.svg" as="image"/>';
const stylesheet = (name: string) => `<link rel="stylesheet" href="/_next/static/chunks/${name}.css" data-precedence="next"/>`;

let root: string;
let dir: string;

function writeStylesheet(name: string, incompressibleKb: number) {
  writeFileSync(path.join(root, "static/chunks", `${name}.css`), randomBytes(incompressibleKb * 1024));
}

function writePages({ fonts = () => 1, stylesheets = ["base"] }: { fonts?: (locale: string) => number; stylesheets?: string[] } = {}) {
  for (const locale of LANGUAGE_CODES) {
    const head = `${IMAGE.repeat(20)}${FONT.repeat(fonts(locale))}${stylesheets.map(stylesheet).join("")}`;
    writeFileSync(path.join(dir, `${locale}.html`), `<head>${head}</head>`);
  }
}

function check() {
  return spawnSync(process.execPath, [script, "--dir", dir], { encoding: "utf8", env: { PATH: process.env.PATH ?? "", NODE_ENV: "test" } });
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "font-preloads-"));
  dir = path.join(root, "server/app");
  mkdirSync(dir, { recursive: true });
  mkdirSync(path.join(root, "static/chunks"), { recursive: true });
  writeStylesheet("base", 40);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("scripts/check-font-preloads.ts", () => {
  it("passes when every language preloads a handful of fonts and little CSS", () => {
    writePages({ fonts: () => 8 });
    const run = check();
    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
    expect(run.stdout).toMatch(/zh\.html=8\/4[01]KB/);
  });

  it("fails when one language preloads too many fonts", () => {
    writePages({ fonts: (locale) => (locale === "zh" ? 365 : 5) });
    const run = check();
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("zh.html=365");
  });

  it("fails when the stylesheets of a page are too large together", () => {
    for (const weight of ["regular", "bold"]) writeStylesheet(weight, 30);
    writePages({ stylesheets: ["base", "regular", "bold"] });
    const run = check();
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/zh\.html=1\/10[01]KB/);
  });

  it("fails when a page links no stylesheet", () => {
    writePages({ stylesheets: [] });
    const run = check();
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("no stylesheet found in en.html");
  });

  it("fails when the build output is missing", () => {
    const run = check();
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("run pnpm build first");
  });
});
