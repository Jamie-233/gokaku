import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseScope } from "@/domain/access";
import { EXAM_IDS, EXAMS } from "@/domain/exams";
import { createTestDatabase } from "./pglite";

const user = "00000000-0000-4000-8000-0000000000e1";

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.query("insert into auth.users (id) values ($1)", [user]);
}, 30_000);

afterAll(async () => {
  await db.close();
});

async function accepts(sql: string, params: unknown[]): Promise<boolean> {
  try {
    await db.transaction(async (tx) => {
      await tx.query(sql, params);
      await tx.rollback();
    });
    return true;
  } catch (error) {
    if ((error as { code?: string }).code === "23514") return false;
    throw error;
  }
}

const insertQuestion = (id: string, exam: string, level: string, section: string) =>
  accepts(
    "insert into public.questions (id, exam, level, section, question_type, choices, answer) values ($1, $2, $3, $4, 'x', array['a', 'b', 'c'], 1)",
    [id, exam, level, section],
  );
const insertPassage = (id: string, exam: string, level: string, section: string) =>
  accepts("insert into public.passages (id, exam, level, section) values ($1, $2, $3, $4)", [id, exam, level, section]);
const insertMock = (id: string, exam: string, level: string) =>
  accepts("insert into public.mocks (id, exam, level) values ($1, $2, $3)", [id, exam, level]);
const insertVocab = (id: string, exam: string, level: string, audioId: string | null = null) =>
  accepts("insert into public.vocab_entries (id, exam, level, word, audio_id) values ($1, $2, $3, 'w', $4)", [id, exam, level, audioId]);
const insertGrammar = (id: string, exam: string, level: string) =>
  accepts("insert into public.grammar_entries (id, exam, level, pattern) values ($1, $2, $3, 'p')", [id, exam, level]);
const insertScope = (scope: string) =>
  accepts("insert into public.entitlements (user_id, scope) values ($1, $2)", [user, scope]);

const registryCells = EXAM_IDS.flatMap((exam) =>
  EXAMS[exam].levels.flatMap((level) => EXAMS[exam].sections.map((section) => ({ exam, level, section }))),
);

describe("content ids follow the exam registry", () => {
  it.each(registryCells)("$exam $level $section", async ({ exam, level, section }) => {
    const prefix = EXAMS[exam].idPrefix(level);
    expect(await insertQuestion(`${prefix}-${section}-0001`, exam, level, section)).toBe(true);
    expect(await insertPassage(`${prefix}-${section}-G001`, exam, level, section)).toBe(true);
    expect(await insertMock(`${EXAMS[exam].mockPrefix(level)}-01`, exam, level)).toBe(true);
    expect(await insertVocab(`${prefix}-WORD-0001`, exam, level, `${prefix}-WORD-0001`)).toBe(true);
    expect(await insertGrammar(`${prefix}-GRAM-0001`, exam, level)).toBe(true);
  });

  it.each([
    ["a JLPT id under another level", () => insertQuestion("N3-VOC-0001", "jlpt", "n2", "VOC")],
    ["a section the exam does not have", () => insertQuestion("TOEIC-VOC-0001", "toeic", "all", "VOC")],
    ["a JLPT section on a JLPT-shaped id", () => insertQuestion("N3-STR-0001", "jlpt", "n3", "STR")],
    ["a level the exam does not have", () => insertQuestion("TOEIC-LIS-0001", "toeic", "n3", "LIS")],
    ["an Eiken level outside the registry", () => insertQuestion("EIKEN-5-REA-0001", "eiken", "5", "REA")],
    ["an Eiken id under another level", () => insertQuestion("EIKEN-PRE2-REA-0001", "eiken", "2", "REA")],
    ["a three-digit question number", () => insertQuestion("ITPASS-STR-001", "itpassport", "all", "STR")],
    ["an unknown exam", () => insertQuestion("GRE-REA-0001", "gre", "all", "REA")],
    ["a passage without the G number", () => insertPassage("TOEIC-REA-0001", "toeic", "all", "REA")],
    ["a one-digit mock number", () => insertMock("toeic-1", "toeic", "all")],
    ["a mock under another level", () => insertMock("eiken-2-01", "eiken", "pre2")],
    ["a JLPT word id on another exam", () => insertVocab("N5-WORD-0002", "toeic", "all")],
    ["word audio from another exam", () => insertVocab("N5-WORD-0003", "jlpt", "n5", "TOEIC-WORD-0001")],
    ["a three-digit grammar number", () => insertGrammar("EIKEN-2-GRAM-001", "eiken", "2")],
  ])("rejects %s", async (_name, insert) => {
    expect(await insert()).toBe(false);
  });
});

const scopeCorpus = [
  "all",
  ...EXAM_IDS.map((exam) => `exam:${exam}`),
  ...EXAM_IDS.flatMap((exam) =>
    EXAMS[exam].levels.flatMap((level) => [`mock:${EXAMS[exam].mockPrefix(level)}-01`, `level:${exam}:${level}`, `level:${level}`]),
  ),
  "exam:gre",
  "exam:",
  "level:n6",
  "level:N3",
  "mock:n3-1",
  "mock:n3",
  "mock:eiken-4-01",
  "mock:eiken-01",
  "all ",
];

describe("entitlement scopes", () => {
  it.each(scopeCorpus)("database and parseScope agree on %j", async (scope) => {
    expect(await insertScope(scope)).toBe(parseScope(scope) !== null);
  });
});

describe("free exam runs", () => {
  it("keeps accepting JLPT levels", async () => {
    expect(await accepts("insert into public.free_exam_runs (user_id, level) values ($1, 'n3')", [user])).toBe(true);
  });

  it("rejects levels outside JLPT", async () => {
    expect(await accepts("insert into public.free_exam_runs (user_id, level) values ($1, 'pre2')", [user])).toBe(false);
  });
});
