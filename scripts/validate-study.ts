import fs from "node:fs";
import path from "node:path";
import { validateStudyCsvFiles } from "../src/study/validate.ts";

const studyDir = path.join(process.cwd(), "content/jlpt/study");
const files = fs.existsSync(studyDir)
  ? fs
      .readdirSync(studyDir)
      .filter((name) => name.endsWith(".csv"))
      .sort()
      .map((name) => ({ name, text: fs.readFileSync(path.join(studyDir, name), "utf8") }))
  : [];

const { bundle, errors } = validateStudyCsvFiles(files, null);
for (const error of errors) console.error(error);
console.log(
  `${bundle.textbooks.length} textbooks, ${bundle.vocab.length} vocab, ${bundle.grammar.length} grammar, ${errors.length} errors`,
);
if (errors.length > 0) process.exit(1);
