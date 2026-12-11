import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { jlptContent, loadContent, type JlptQuestion } from "../src/content/model.ts";
import { formatError } from "../src/content/validate.ts";
import { readWorkingSnapshot } from "../src/content/snapshotFs.ts";
import { QUESTION_TYPES } from "../src/content/questionTypes.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    root: { type: "string", default: process.cwd() },
    mock: { type: "string" },
    out: { type: "string" },
    answers: { type: "string" },
  },
});

const command = positionals[0];
if ((command !== "sheet" && command !== "grade") || !values.mock) {
  console.error("usage: pnpm blind:review sheet --mock n3-01 --out sheet.md | grade --mock n3-01 --answers answers.json");
  process.exit(1);
}

const { content: loadedContent, errors } = loadContent(await readWorkingSnapshot(values.root));
const content = jlptContent(loadedContent);
if (errors.length > 0) {
  for (const error of errors) console.error(formatError(error));
  process.exit(1);
}

const questions = new Map(content.questions.map((question) => [question.id, question]));
const passages = new Map(content.passages.map((passage) => [passage.id, passage]));
const selected: JlptQuestion[] = content.mockEntries
  .filter((entry) => entry.mockId === values.mock)
  .sort((a, b) => a.position - b.position)
  .map((entry) => questions.get(entry.questionId))
  .filter((question): question is JlptQuestion => question !== undefined);

if (selected.length === 0) {
  console.error(`${values.mock} has no questions in mocks.csv`);
  process.exit(1);
}

if (command === "sheet") {
  const lines: string[] = [`# ${values.mock}`, "", "Answer every question. Reply with JSON: {\"QUESTION_ID\": choice_number, ...}", ""];
  const shownGroups = new Set<string>();
  for (const question of selected) {
    const group = question.group ? passages.get(question.group.id) : undefined;
    if (group && !shownGroups.has(group.id)) {
      shownGroups.add(group.id);
      lines.push(`## ${group.id}`, "", group.transcript ?? group.body ?? "", "");
    }
    lines.push(`### ${question.id} (${QUESTION_TYPES[question.questionType].name})`, "", question.stem, "");
    question.choices.forEach((choice, index) => lines.push(`${index + 1}. ${choice}`));
    lines.push("");
  }
  if (!values.out) {
    console.error("--out is required for sheet");
    process.exit(1);
  }
  await writeFile(values.out, lines.join("\n"));
  console.log(`${selected.length} questions written to ${values.out}`);
} else {
  if (!values.answers) {
    console.error("--answers is required for grade");
    process.exit(1);
  }
  const answers = JSON.parse(await readFile(values.answers, "utf8")) as Record<string, number>;
  const mismatches = selected.filter((question) => answers[question.id] !== question.answer);
  for (const question of mismatches) {
    console.log(`${question.id}: key ${question.answer}, blind answer ${answers[question.id] ?? "none"}`);
  }
  console.log(`${values.mock}: ${selected.length - mismatches.length}/${selected.length} agree`);
  process.exitCode = mismatches.length === 0 ? 0 : 1;
}
