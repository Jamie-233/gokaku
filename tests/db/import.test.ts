import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { readWorkingSnapshot } from "../../src/content/snapshotFs.ts";
import { planImport, runImport, type ImportWriter } from "../../src/content/importPlan.ts";
import type { ContentSnapshot } from "../../src/content/model.ts";
import { validateContent as validateWithBlueprint } from "../../src/content/validate.ts";
import { FIXTURE_BLUEPRINT } from "../fixtures/content/blueprint.ts";
import { createTestDatabase } from "./pglite.ts";

const fixtureRoot = path.join(import.meta.dirname, "../fixtures/content/valid");

function validateContent(snapshot: ContentSnapshot) {
  return validateWithBlueprint(snapshot, null, FIXTURE_BLUEPRINT);
}

function pgliteWriter(db: PGlite): ImportWriter {
  return {
    async upsert({ table, onConflict, rows }) {
      if (rows.length === 0) return;
      const columns = Object.keys(rows[0]);
      const conflictColumns = onConflict.split(",");
      const updates = columns.filter((column) => !conflictColumns.includes(column));
      const values = rows.flatMap((row) => columns.map((column) => row[column]));
      const tuples = rows.map((_, rowIndex) => `(${columns.map((_, columnIndex) => `$${rowIndex * columns.length + columnIndex + 1}`).join(", ")})`);
      await db.transaction(async (tx) => {
        await tx.query("select set_config('role', 'service_role', true)");
        await tx.query(
          `insert into public.${table} (${columns.join(", ")}) values ${tuples.join(", ")}
           on conflict (${onConflict}) do update set ${updates.map((column) => `${column} = excluded.${column}`).join(", ")}`,
          values,
        );
      });
    },
    async replaceMock({ mockId, questionIds }) {
      await db.transaction(async (tx) => {
        await tx.query("select set_config('role', 'service_role', true)");
        await tx.query("select public.replace_mock_questions($1, $2)", [mockId, questionIds]);
      });
    },
  };
}

async function importSnapshot(db: PGlite, snapshot: ContentSnapshot) {
  const { content, errors } = validateContent(snapshot);
  expect(errors).toEqual([]);
  await runImport(planImport(content), pgliteWriter(db), 2);
}

async function count(db: PGlite, table: string): Promise<number> {
  const result = await db.query<{ count: number }>(`select count(*)::int as count from public.${table}`);
  return result.rows[0].count;
}

describe("import:questions against the real schema", () => {
  let db: PGlite;
  let snapshot: ContentSnapshot;

  beforeEach(async () => {
    db = await createTestDatabase();
    snapshot = await readWorkingSnapshot(fixtureRoot);
  }, 30_000);

  it("imports every record in foreign key order", async () => {
    await importSnapshot(db, snapshot);
    expect(await count(db, "passages")).toBe(2);
    expect(await count(db, "questions")).toBe(6);
    expect(await count(db, "question_explanations")).toBe(18);
    expect(await count(db, "mocks")).toBe(1);
    expect(await count(db, "mock_questions")).toBe(6);
    const quick = await db.query<{ choices: string[]; answer: number }>(
      "select choices, answer from public.questions where id = 'N5-LIS-0002'",
    );
    expect(quick.rows[0]).toEqual({ choices: ["はい、どうぞ", "いいえ、ちがいます", "ありがとうございます"], answer: 1 });
  });

  it("is idempotent and updates rows in place by id", async () => {
    await importSnapshot(db, snapshot);
    await importSnapshot(db, snapshot);
    expect(await count(db, "questions")).toBe(6);

    const gra = "content/jlpt/n5/gra.csv";
    const edited = new Map(snapshot).set(gra, snapshot.get(gra)!.replace(",,,false,true", ",,,true,true"));
    await importSnapshot(db, edited);
    const row = await db.query<{ is_free: boolean }>("select is_free from public.questions where id = 'N5-GRA-0001'");
    expect(row.rows[0].is_free).toBe(true);
    expect(await count(db, "questions")).toBe(6);
  });

  it("replaces a mock in one call, reordering it and dropping positions it no longer has", async () => {
    await importSnapshot(db, snapshot);
    const mocks = "content/jlpt/n5/mocks.csv";
    const rebuilt = snapshot
      .get(mocks)!
      .replace("n5-01,1,N5-VOC-0001", "n5-01,1,TMP")
      .replace("n5-01,2,N5-VOC-0002", "n5-01,2,N5-VOC-0001")
      .replace("n5-01,1,TMP", "n5-01,1,N5-VOC-0002")
      .replace("n5-01,6,N5-LIS-0002\n", "");
    const [kanji, contextual, ...rest] = FIXTURE_BLUEPRINT.n5;
    const { content, errors } = validateWithBlueprint(new Map(snapshot).set(mocks, rebuilt), null, {
      ...FIXTURE_BLUEPRINT,
      n5: [contextual, kanji, ...rest.slice(0, 3)],
    });
    expect(errors).toEqual([]);
    await runImport(planImport(content), pgliteWriter(db), 2);

    const rows = await db.query<{ position: number; question_id: string }>(
      "select position, question_id from public.mock_questions where mock_id = 'n5-01' order by position",
    );
    expect(rows.rows.map((row) => row.question_id)).toEqual(["N5-VOC-0002", "N5-VOC-0001", "N5-GRA-0001", "N5-REA-0001", "N5-LIS-0001"]);
  });

  it("does not let anon or authenticated users replace a mock", async () => {
    await importSnapshot(db, snapshot);
    for (const role of ["anon", "authenticated"]) {
      await expect(
        db.transaction(async (tx) => {
          await tx.query(`select set_config('role', '${role}', true)`);
          await tx.query("select public.replace_mock_questions('n5-01', array['N5-VOC-0001'])");
        }),
      ).rejects.toThrow(/permission denied/);
    }
    expect(await count(db, "mock_questions")).toBe(6);
  });

  it("imports mixed tagged and untagged questions in the same batch without null tag violations", async () => {
    const vocPath = "content/jlpt/n5/voc.csv";
    const lines = snapshot.get(vocPath)!.trimEnd().split("\n");
    lines[0] = `${lines[0]},tags`;
    lines[1] = `${lines[1]},"2023-07,核心"`;
    lines[2] = `${lines[2]},`;
    const mixed = new Map(snapshot).set(vocPath, `${lines.join("\n")}\n`);

    const { content, errors } = validateContent(mixed);
    expect(errors).toEqual([]);
    const steps = planImport(content);
    const questionStep = steps.find((step) => step.kind === "upsert" && step.table === "questions");
    const questionRows = questionStep?.kind === "upsert" ? questionStep.rows : [];
    expect(questionRows.every((row) => Array.isArray(row.tags))).toBe(true);

    await runImport(steps, pgliteWriter(db), 10);
    const saved = await db.query<{ id: string; tags: string[] }>(
      "select id, tags from public.questions where id in ('N5-VOC-0001', 'N5-VOC-0002') order by id",
    );
    expect(saved.rows).toEqual([
      { id: "N5-VOC-0001", tags: ["2023-07", "核心"] },
      { id: "N5-VOC-0002", tags: [] },
    ]);
  });

  it("imports TOEIC and IT Passport content under their own exam", async () => {
    const header =
      "id,question_type,group_id,group_order,stem,choice_1,choice_2,choice_3,choice_4,answer,explanation_vi,explanation_zh,explanation_en,audio_id,image_id,is_free,is_active";
    const row = (id: string, type: string) => `${id},${type},,,Choose the best answer.,alpha,beta,gamma,delta,2,giải thích,解析,explanation,,,true,true`;
    await importSnapshot(
      db,
      new Map([
        ["content/toeic/all/rea.csv", [header, row("TOEIC-REA-0001", "toeic_incomplete_sentences"), ""].join("\n")],
        ["content/toeic/all/mocks.csv", "mock_id,position,question_id\ntoeic-01,1,TOEIC-REA-0001\n"],
        ["content/itpassport/all/tec.csv", [header, row("ITPASS-TEC-0001", "itpassport_technology"), ""].join("\n")],
      ]),
    );
    const questions = await db.query<{ id: string; exam: string; level: string; section: string }>(
      "select id, exam, level, section from public.questions order by id",
    );
    expect(questions.rows).toEqual([
      { id: "ITPASS-TEC-0001", exam: "itpassport", level: "all", section: "TEC" },
      { id: "TOEIC-REA-0001", exam: "toeic", level: "all", section: "REA" },
    ]);
    const mocks = await db.query<{ id: string; exam: string; level: string }>("select id, exam, level from public.mocks");
    expect(mocks.rows).toEqual([{ id: "toeic-01", exam: "toeic", level: "all" }]);
  });
});
