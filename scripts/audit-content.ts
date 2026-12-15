import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { auditContent } from "../src/content/audit.ts";
import { auditItemsCsv, auditSummaryMarkdown, mockMembershipCsv, reviewQueueCsv, unexpectedOutputEntries } from "../src/content/auditReport.ts";
import { loadContent } from "../src/content/model.ts";
import { readGitSnapshot, readWorkingSnapshot } from "../src/content/snapshotFs.ts";
import { formatError, validateContent } from "../src/content/validate.ts";

const { values } = parseArgs({
  options: {
    root: { type: "string", default: process.cwd() },
    ref: { type: "string" },
    out: { type: "string", default: path.join(".context", "content-audit") },
  },
});

const root = path.resolve(values.root);
const outDir = path.resolve(process.cwd(), values.out);

const existing = await stat(outDir).catch((error: NodeJS.ErrnoException) => {
  if (error.code === "ENOENT") return null;
  throw error;
});
if (existing && !existing.isDirectory()) {
  console.error(`${outDir} is not a directory`);
  process.exit(1);
}
const unexpected = existing ? unexpectedOutputEntries(await readdir(outDir)) : [];
if (unexpected.length > 0) {
  console.error(`${outDir} holds files that are not audit reports (${unexpected.join(", ")}); choose an empty or report-only --out`);
  process.exit(1);
}

const snapshot = values.ref ? readGitSnapshot(values.ref, root) : await readWorkingSnapshot(root);
const loaded = loadContent(snapshot);
if (loaded.errors.length > 0) {
  for (const error of loaded.errors) console.error(formatError(error));
  console.error(`${loaded.errors.length} content errors; run pnpm validate:content first`);
  process.exit(1);
}
const validationErrors = validateContent(snapshot).errors.map(formatError);

const report = auditContent(loaded.content);
const generatedFrom = values.ref ? `git ${values.ref}` : "working tree";
const summary = auditSummaryMarkdown(report, generatedFrom, validationErrors);
const { items, mockMembership, ...totals } = report;
await mkdir(outDir, { recursive: true });
await Promise.all([
  writeFile(path.join(outDir, "summary.md"), summary),
  writeFile(path.join(outDir, "summary.json"), `${JSON.stringify({ generatedFrom, validationErrors, ...totals }, null, 2)}\n`),
  writeFile(path.join(outDir, "items.csv"), auditItemsCsv(report)),
  writeFile(path.join(outDir, "mock-overlap.csv"), mockMembershipCsv(report)),
  writeFile(path.join(outDir, "review-queue.csv"), reviewQueueCsv(report)),
]);

console.log(summary);
console.log(
  `${items.length} review items, ${mockMembership.length} mock entries ${existing ? "rewritten in" : "written to"} ${path.relative(process.cwd(), outDir) || "."}`,
);
