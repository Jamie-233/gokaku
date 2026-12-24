import path from "node:path";
import { parseArgs } from "node:util";
import { buildContentCoverage, formatCoverageMarkdown } from "../src/content/coverage.ts";
import { loadContent } from "../src/content/model.ts";
import { readGitSnapshot, readWorkingSnapshot } from "../src/content/snapshotFs.ts";
import { formatError } from "../src/content/validate.ts";
import { isExamLevel, parseExamId } from "../src/domain/exams.ts";

const { values } = parseArgs({
  options: {
    root: { type: "string", default: process.cwd() },
    ref: { type: "string" },
    exam: { type: "string", default: "jlpt" },
    level: { type: "string", default: "n2" },
    json: { type: "boolean", default: false },
  },
});

const exam = parseExamId(values.exam);
if (!exam || !isExamLevel(exam, values.level)) {
  console.error(`invalid exam/level: ${values.exam}/${values.level}`);
  process.exit(1);
}

const root = path.resolve(values.root);
const snapshot = values.ref ? readGitSnapshot(values.ref, root) : await readWorkingSnapshot(root);
const loaded = loadContent(snapshot);
if (loaded.errors.length > 0) {
  for (const error of loaded.errors) console.error(formatError(error));
  process.exit(1);
}

const report = buildContentCoverage(loaded.content.questions, { exam, level: values.level });
if (values.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(formatCoverageMarkdown(report));
}
