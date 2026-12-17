import { existsSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { checkAssets, formatError, missingLocalImages, validateContent } from "../src/content/validate.ts";
import { readGitSnapshot, readWorkingSnapshot } from "../src/content/snapshotFs.ts";
import { createR2AssetStore, readR2Config } from "./lib/r2.ts";

const { values } = parseArgs({
  options: {
    root: { type: "string", default: process.cwd() },
    base: { type: "string" },
  },
});

const root = values.root;
const snapshot = await readWorkingSnapshot(root);
const baseSnapshot = values.base ? readGitSnapshot(values.base, root) : null;
const { content, errors } = validateContent(snapshot, baseSnapshot);

if (errors.length === 0) {
  const repoRoot = path.join(import.meta.dirname, "..");
  errors.push(...missingLocalImages(content, (repoPath) => existsSync(path.join(repoRoot, repoPath))));
}

if (errors.length === 0) {
  const r2 = readR2Config(process.env);
  if (r2) {
    errors.push(...(await checkAssets(content, createR2AssetStore(r2))));
  } else if (process.env.CI === "true") {
    errors.push({
      file: "content",
      row: null,
      column: null,
      code: "asset_check_unavailable",
      message: "R2 credentials are required in CI to check audio and image files",
    });
  } else {
    console.warn("R2 credentials not set; skipped the audio and image existence check");
  }
}

for (const error of errors) console.error(formatError(error));
console.log(
  `${content.questions.length} questions, ${content.passages.length} passages, ${content.mockEntries.length} mock entries, ${errors.length} errors`,
);
process.exitCode = errors.length === 0 ? 0 : 1;
