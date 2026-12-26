import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const { ignoreCommand } = JSON.parse(readFileSync("vercel.json", "utf8")) as { ignoreCommand: string };

const SKIP = 0;
const BUILD = 1;

const inheritedEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_") && !name.startsWith("VERCEL")),
) as NodeJS.ProcessEnv;

let repository: string;

function git(...args: string[]): string {
  return execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], {
    cwd: repository,
    env: inheritedEnv,
    encoding: "utf8",
  }).trim();
}

function commit(file: string, content: string): string {
  const target = join(repository, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
  git("add", "-A");
  git("commit", "-q", "-m", file);
  return git("rev-parse", "HEAD");
}

function skipsBuild(current: string, previous?: string): boolean {
  git("checkout", "-q", current);
  const { status } = spawnSync("sh", ["-c", ignoreCommand], {
    cwd: repository,
    env: {
      ...inheritedEnv,
      ...(previous === undefined ? {} : { VERCEL_GIT_PREVIOUS_SHA: previous }),
    },
  });
  expect([SKIP, BUILD]).toContain(status);
  return status === SKIP;
}

describe("Vercel ignored build step", () => {
  let base: string;
  let docsOnly: string;
  let source: string;

  beforeAll(() => {
    repository = mkdtempSync(join(tmpdir(), "vercel-ignore-"));
    git("init", "-q");
    base = commit("src/page.ts", "1");
    docsOnly = commit("docs/guide.md", "1");
    source = commit("src/page.ts", "2");
  });

  afterAll(() => rmSync(repository, { recursive: true, force: true }));

  it("builds when the deployed commit is redeployed", () => {
    expect(skipsBuild(source, source)).toBe(false);
    expect(skipsBuild(docsOnly, docsOnly)).toBe(false);
  });

  it("skips a commit that only changes documents", () => {
    expect(skipsBuild(docsOnly, base)).toBe(true);
    expect(skipsBuild(docsOnly)).toBe(true);
  });

  it("builds a commit that changes the site", () => {
    expect(skipsBuild(source, docsOnly)).toBe(false);
    expect(skipsBuild(source, base)).toBe(false);
    expect(skipsBuild(source)).toBe(false);
  });

  it("builds when the last deployed commit is not in the clone", () => {
    const missing = "0".repeat(39) + "1";
    expect(skipsBuild(source, missing)).toBe(false);
    expect(skipsBuild(docsOnly, missing)).toBe(false);
  });
});
