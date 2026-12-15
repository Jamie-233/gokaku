import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { REPORT_FILES } from "../../src/content/auditReport.ts";

const repoRoot = path.join(import.meta.dirname, "../..");
const script = path.join(repoRoot, "scripts/audit-content.ts");
const fixtureRoot = path.join(repoRoot, "tests/fixtures/content/valid");

let workDir: string;

function audit(args: string[]) {
  return spawnSync(process.execPath, [script, "--root", fixtureRoot, ...args], { cwd: workDir, encoding: "utf8", env: { PATH: process.env.PATH ?? "", NODE_ENV: "test" } });
}

beforeEach(() => {
  workDir = mkdtempSync(path.join(tmpdir(), "content-audit-"));
});

afterEach(async () => {
  await rm(workDir, { recursive: true, force: true });
});

describe("scripts/audit-content.ts", () => {
  it("writes reports under --out relative to the working directory, never under --root", () => {
    const fixtureEntries = readdirSync(fixtureRoot).sort();
    const run = audit(["--out", "report"]);
    expect(run.status).toBe(0);
    expect(readdirSync(path.join(workDir, "report")).sort()).toEqual([...REPORT_FILES].sort());
    expect(readdirSync(fixtureRoot).sort()).toEqual(fixtureEntries);
    expect(existsSync(path.join(fixtureRoot, "report"))).toBe(false);
    expect(audit(["--out", "report"]).status).toBe(0);
  });

  it("refuses an output directory that holds other files and leaves them untouched", async () => {
    const outDir = path.join(workDir, "shared");
    await mkdir(outDir);
    writeFileSync(path.join(outDir, "notes.md"), "keep");
    const run = audit(["--out", "shared"]);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("notes.md");
    expect(readdirSync(outDir)).toEqual(["notes.md"]);
    expect(readFileSync(path.join(outDir, "notes.md"), "utf8")).toBe("keep");
  });

  it("refuses an output path that is a file", () => {
    writeFileSync(path.join(workDir, "summary.md"), "keep");
    const run = audit(["--out", "summary.md"]);
    expect(run.status).toBe(1);
    expect(readFileSync(path.join(workDir, "summary.md"), "utf8")).toBe("keep");
  });
});
