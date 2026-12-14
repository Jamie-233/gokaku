import { writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { EXAMS } from "../src/domain/exams.ts";
import { BLUEPRINT_TARGETS, blueprintTotal } from "../src/content/examBlueprint.ts";
import { formatError } from "../src/content/validate.ts";
import { loadContent } from "../src/content/model.ts";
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

const { content, errors } = loadContent(await readWorkingSnapshot(values.root));
if (errors.length > 0) {
  for (const error of errors) console.error(formatError(error));
  process.exit(1);
}

let incomplete = 0;
for (const target of BLUEPRINT_TARGETS) {
  const { mocks, shortfall, unfit } = assembleMocks(content, target, sets);
  const missing = Object.entries(shortfall).map(([type, count]) => `${type} ${count}`);
  console.log(
    `${target.key}: ${mocks.length}/${sets} complete sets of ${blueprintTotal(target.key)}` +
      (missing.length > 0 ? ` | missing ${missing.join(", ")}` : "") +
      (unfit.length > 0 ? ` | groups do not add up for ${unfit.join(", ")}` : ""),
  );
  if (mocks.length < sets && EXAMS[target.exam].status === "live") incomplete += 1;
  if (values.check) continue;
  const prefix = EXAMS[target.exam].mockPrefix(target.level);
  const rows = mocks.flatMap((questionIds, index) =>
    questionIds.map((questionId, at) => `${prefix}-${String(index + 1).padStart(2, "0")},${at + 1},${questionId}`),
  );
  await writeFile(
    path.join(values.root, "content", target.exam, target.level, "mocks.csv"),
    ["mock_id,position,question_id", ...rows, ""].join("\n"),
  );
}

if (incomplete > 0) process.exitCode = 1;
