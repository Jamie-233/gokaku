import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const read = (name) => JSON.parse(readFileSync(join(dir, name), "utf8"));
const q = read("questions.json");
const a = read("answers.json");
const errors = [];
const fail = (msg) => errors.push(msg);

const BLANK = "（　　）";
const LANGS = ["ja", "zh", "en", "vi"];
const STAGES = { pretest: 1, practice: 2, retest: 1 };
const SESSION_SIZES = { pretest: 10, practice: 20, retest: 10 };

for (const doc of [q, a]) {
  if (doc.status !== "unreviewed-draft") fail("status must be unreviewed-draft");
  if (doc.production !== false) fail("production must be false");
}

if (!Array.isArray(q.questions) || q.questions.length !== 40) fail("questions must contain 40 items");
const ids = q.questions.map((x) => x.id);
const expectedIds = Array.from({ length: 40 }, (_, i) => `pilot-${String(i + 1).padStart(2, "0")}`);
if (ids.join() !== expectedIds.join()) fail("ids must be pilot-01..pilot-40 in order");

const stems = new Set();
const choiceSets = new Set();
for (const item of q.questions) {
  const keys = Object.keys(item).sort().join();
  if (keys !== "choices,id,stem") fail(`${item.id}: question keys must be id, stem, choices`);
  if (typeof item.stem !== "string" || item.stem.split(BLANK).length !== 2) fail(`${item.id}: stem needs exactly one blank`);
  if (stems.has(item.stem)) fail(`${item.id}: duplicate stem`);
  stems.add(item.stem);
  if (!Array.isArray(item.choices) || item.choices.length !== 4) fail(`${item.id}: needs 4 choices`);
  else {
    if (item.choices.some((c) => typeof c !== "string" || !c.trim())) fail(`${item.id}: empty choice`);
    if (new Set(item.choices).size !== 4) fail(`${item.id}: duplicate choices`);
    if (item.choices.some((c) => item.stem.includes(c + BLANK) || item.stem.includes(BLANK + c))) fail(`${item.id}: choice repeated next to blank`);
    const set = [...item.choices].sort().join("|");
    if (choiceSets.has(set)) fail(`${item.id}: choice set reused`);
    choiceSets.add(set);
  }
}

const sessionIds = Object.values(q.sessions ?? {}).flat();
if (Object.keys(q.sessions ?? {}).sort().join() !== "practice,pretest,retest") fail("sessions must be pretest, practice, retest");
if (sessionIds.length !== 40 || new Set(sessionIds).size !== 40 || sessionIds.some((id) => !ids.includes(id))) fail("sessions must cover each id once");
for (const [name, size] of Object.entries(SESSION_SIZES)) {
  if ((q.sessions?.[name] ?? []).length !== size) fail(`session ${name} must have ${size} ids`);
}

const pointIds = (a.points ?? []).map((p) => p.id);
if (pointIds.length !== 10 || new Set(pointIds).size !== 10) fail("answers must define 10 distinct points");
if (new Set((a.points ?? []).map((p) => p.forms.join("|"))).size !== 10) fail("point forms must be distinct");
if (Object.keys(a.answers ?? {}).sort().join() !== [...ids].sort().join()) fail("answer ids must match question ids");

const positionCounts = [0, 0, 0, 0];
const byPoint = new Map(pointIds.map((id) => [id, []]));
for (const item of q.questions) {
  const k = a.answers?.[item.id];
  if (!k) continue;
  if (![1, 2, 3, 4].includes(k.answer)) fail(`${item.id}: answer must be 1-4`);
  else positionCounts[k.answer - 1]++;
  if (![1, 2, 3, 4].includes(k.strongest_distractor) || k.strongest_distractor === k.answer) fail(`${item.id}: strongest_distractor must be another choice`);
  if (!byPoint.has(k.point)) fail(`${item.id}: unknown point`);
  else byPoint.get(k.point).push(k);
  if (!(k.stage in STAGES)) fail(`${item.id}: unknown stage`);
  if (!(q.sessions?.[k.stage] ?? []).includes(item.id)) fail(`${item.id}: stage does not match session`);
  const point = (a.points ?? []).find((p) => p.id === k.point);
  if (point && !point.forms.includes(k.form)) fail(`${item.id}: form not in point`);
  for (const lang of LANGS) {
    const text = k.explanation?.[lang];
    if (typeof text !== "string" || text.trim().length < 40) fail(`${item.id}: explanation_${lang} missing or too short`);
  }
  if (Object.keys(k.explanation ?? {}).sort().join() !== [...LANGS].sort().join()) fail(`${item.id}: explanation languages must be ${LANGS.join(", ")}`);
  const pointText = JSON.stringify(item);
  if (pointIds.some((p) => pointText.includes(p))) fail(`${item.id}: question leaks point id`);
}

for (const [id, list] of byPoint) {
  for (const [stage, n] of Object.entries(STAGES)) {
    if (list.filter((k) => k.stage === stage).length !== n) fail(`${id}: needs ${n} ${stage}`);
  }
  if (new Set(list.map((k) => k.form)).size !== 2) fail(`${id}: both forms must appear as answers`);
}

if (positionCounts.some((n) => n !== 10)) fail(`answer positions must be balanced, got ${positionCounts.join(",")}`);
const sequence = q.questions.map((x) => a.answers?.[x.id]?.answer);
for (let i = 2; i < sequence.length; i++) {
  if (sequence[i] === sequence[i - 1] && sequence[i] === sequence[i - 2]) fail(`answer position repeats 3 times at ${ids[i]}`);
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`ok: 40 questions, 10 points, positions ${positionCounts.join("/")}`);
