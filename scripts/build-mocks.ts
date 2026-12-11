import { writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { LEVELS } from "../src/domain/jlpt.ts";
import { blueprintTotal } from "../src/content/examBlueprint.ts";
import { formatError } from "../src/content/validate.ts";
import { jlptContent, loadContent } from "../src/content/model.ts";
import { assembleMocks } from "../src/content/mockComposition.ts";
import { readWorkingSnapshot } from "../src/content/snapshotFs.ts";

const { values } = parseArgs({
  options: {
    root: { type: "string", default: process.cwd() },
    sets: { type: "string", default: "3" },
    check: { type: "boolean", default: false },
  },
});

const sets = Number(values.sets);
if (!Number.isInteger(sets) || sets < 1 || sets > 99) {
  console.error("--sets must be an integer from 1 to 99");
  process.exit(1);
}

const { content: loadedContent, errors } = loadContent(await readWorkingSnapshot(values.root));
const content = jlptContent(loadedContent);
if (errors.length > 0) {
  for (const error of errors) console.error(formatError(error));
  process.exit(1);
}

let incomplete = 0;
for (const level of [...LEVELS].reverse()) {
  const { mocks, shortfall, unfit } = assembleMocks(content, level, sets);
  const missing = Object.entries(shortfall).map(([type, count]) => `${type} ${count}`);
  console.log(
    `${level}: ${mocks.length}/${sets} complete sets of ${blueprintTotal(level)}` +
      (missing.length > 0 ? ` | missing ${missing.join(", ")}` : "") +
      (unfit.length > 0 ? ` | groups do not add up for ${unfit.join(", ")}` : ""),
  );
  if (mocks.length < sets) incomplete += 1;
  if (values.check) continue;
  const rows = mocks.flatMap((questionIds, index) =>
    questionIds.map((questionId, at) => `${level}-${String(index + 1).padStart(2, "0")},${at + 1},${questionId}`),
  );
  await writeFile(path.join(values.root, "content", "jlpt", level, "mocks.csv"), ["mock_id,position,question_id", ...rows, ""].join("\n"));
}

if (incomplete > 0) process.exitCode = 1;
