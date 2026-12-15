import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { auditContent } from "../src/content/audit.ts";
import { auditItemsCsv, auditSummaryMarkdown, mockMembershipCsv } from "../src/content/auditReport.ts";
import { loadContent } from "../src/content/model.ts";
import { readGitSnapshot, readWorkingSnapshot } from "../src/content/snapshotFs.ts";
import { formatError } from "../src/content/validate.ts";

const { values } = parseArgs({
  options: {
    root: { type: "string", default: process.cwd() },
    ref: { type: "string" },
    out: { type: "string", default: path.join(".context", "content-audit") },
  },
});

const root = path.resolve(values.root);
const snapshot = values.ref ? readGitSnapshot(values.ref, root) : await readWorkingSnapshot(root);
const { content, errors } = loadContent(snapshot);
if (errors.length > 0) {
  for (const error of errors) console.error(formatError(error));
  console.error(`${errors.length} content errors; run pnpm validate:content first`);
  process.exit(1);
}

const report = auditContent(content);
const outDir = path.resolve(root, values.out);
await mkdir(outDir, { recursive: true });
const generatedFrom = values.ref ? `git ${values.ref}` : "working tree";
const summary = auditSummaryMarkdown(report, generatedFrom);
const { items, mockMembership, ...totals } = report;
await Promise.all([
  writeFile(path.join(outDir, "summary.md"), summary),
  writeFile(path.join(outDir, "summary.json"), `${JSON.stringify({ generatedFrom, ...totals }, null, 2)}\n`),
  writeFile(path.join(outDir, "items.csv"), auditItemsCsv(report)),
  writeFile(path.join(outDir, "mock-overlap.csv"), mockMembershipCsv(report)),
]);

console.log(summary);
console.log(`${items.length} review items, ${mockMembership.length} mock entries written to ${path.relative(process.cwd(), outDir) || "."}`);
