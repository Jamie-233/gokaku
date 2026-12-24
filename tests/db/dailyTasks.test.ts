import type { PGlite, Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dailyTaskToRow, type DailyTaskRecord } from "@/study/dailyTask";
import { asRole, createTestDatabase } from "./pglite";

const userA = "00000000-0000-4000-8000-00000000000a";
const userB = "00000000-0000-4000-8000-00000000000b";

const insertSql = `
  insert into public.daily_tasks (user_id, exam, level, task_date, daily_minutes, question_ids, buckets, outcomes)
  values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)
`;

const freshTask: DailyTaskRecord = {
  exam: "jlpt",
  level: "n2",
  dateIso: "2026-12-25",
  dailyMinutes: 20,
  questionIds: ["N2-VOC-0001", "N2-GRA-0001"],
  buckets: { "N2-VOC-0001": "weak", "N2-GRA-0001": "due" },
  outcomes: {},
  currentIndex: 0,
  elapsedSeconds: 0,
  startedAt: Date.parse("2026-12-25T01:00:00.000Z"),
  completedAt: null,
};

async function upsertLikeApp(tx: Transaction, userId: string, task: DailyTaskRecord) {
  const row = dailyTaskToRow(task, userId);
  const columns = Object.keys(row);
  const values = Object.values(row).map((value) =>
    typeof value === "object" && value !== null && !Array.isArray(value) ? JSON.stringify(value) : value,
  );
  const { rows } = await tx.query<Record<string, unknown>>(
    `insert into public.daily_tasks (${columns.join(", ")})
     values (${columns.map((_, index) => `$${index + 1}`).join(", ")})
     on conflict (user_id, exam, level, task_date) do update
     set ${columns.map((column) => `${column} = excluded.${column}`).join(", ")}
     returning *`,
    values,
  );
  return rows[0];
}

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.transaction(async (tx) => {
    await tx.query("set local role supabase_auth_admin");
    await tx.query("insert into auth.users (id) values ($1), ($2)", [userA, userB]);
  });
  await db.query(insertSql, [
    userA,
    "jlpt",
    "n2",
    "2026-12-24",
    20,
    ["N2-VOC-0001", "N2-GRA-0001"],
    JSON.stringify({ "N2-VOC-0001": "weak", "N2-GRA-0001": "due" }),
    JSON.stringify({ "N2-VOC-0001": true }),
  ]);
  await db.query(insertSql, [
    userB,
    "jlpt",
    "n2",
    "2026-12-24",
    10,
    ["N2-VOC-0002"],
    JSON.stringify({ "N2-VOC-0002": "weak" }),
    JSON.stringify({}),
  ]);
}, 30_000);

afterAll(async () => {
  await db?.close();
});

describe("daily_tasks", () => {
  it("has row level security enabled", async () => {
    const { rows } = await db.query<{ relrowsecurity: boolean }>(
      "select relrowsecurity from pg_class where oid = 'public.daily_tasks'::regclass",
    );
    expect(rows[0].relrowsecurity).toBe(true);
  });

  it("is closed to anon", async () => {
    await expect(
      asRole(db, "anon", null, (tx) => tx.query("select * from public.daily_tasks")),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("shows a signed-in user only their own daily tasks", async () => {
    const rows = await asRole(
      db,
      "authenticated",
      userA,
      async (tx) => (await tx.query("select user_id, level, daily_minutes from public.daily_tasks")).rows,
    );
    expect(rows).toEqual([{ user_id: userA, level: "n2", daily_minutes: 20 }]);
  });

  it("lets a user upsert, update, and delete only their own rows", async () => {
    const result = await asRole(db, "authenticated", userA, async (tx) => {
      await tx.query(
        `insert into public.daily_tasks (user_id, exam, level, task_date, daily_minutes, question_ids, buckets, outcomes, current_index, elapsed_seconds)
         values ($1, 'jlpt', 'n2', '2026-12-24', 20, array['N2-VOC-0001','N2-GRA-0001'], '{"N2-VOC-0001":"weak"}'::jsonb, '{"N2-VOC-0001":true,"N2-GRA-0001":false}'::jsonb, 1, 120)
         on conflict (user_id, exam, level, task_date) do update
         set outcomes = excluded.outcomes, current_index = excluded.current_index, elapsed_seconds = excluded.elapsed_seconds`,
        [userA],
      );
      const updated = (await tx.query("select current_index, elapsed_seconds from public.daily_tasks")).rows;
      const otherDeleted = (await tx.query("delete from public.daily_tasks where user_id = $1", [userB])).affectedRows;
      const ownDeleted = (await tx.query("delete from public.daily_tasks")).affectedRows;
      return { updated, otherDeleted, ownDeleted };
    });
    expect(result).toEqual({
      updated: [{ current_index: 1, elapsed_seconds: 120 }],
      otherDeleted: 0,
      ownDeleted: 1,
    });
  });

  it("rejects writing another user's daily task or mutating updated_at", async () => {
    await expect(
      asRole(db, "authenticated", userA, (tx) =>
        tx.query(insertSql, [userB, "jlpt", "n3", "2026-12-25", 10, ["N3-VOC-0001"], "{}", "{}"]),
      ),
    ).rejects.toMatchObject({ code: "42501" });

    await expect(
      asRole(db, "authenticated", userA, (tx) =>
        tx.query("update public.daily_tasks set updated_at = '2000-01-01'"),
      ),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it.each([
    ["invalid level", ["jlpt", "n9", 20, ["N2-VOC-0001"]]],
    ["out-of-range minutes", ["jlpt", "n2", 2, ["N2-VOC-0001"]]],
    ["empty question_ids", ["jlpt", "n2", 20, []]],
  ])("rejects %s", async (_, [exam, level, minutes, ids]) => {
    await expect(
      asRole(db, "service_role", null, (tx) =>
        tx.query(insertSql, [userA, exam, level, "2026-12-26", minutes, ids, "{}", "{}"]),
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("accepts the app's full-column upsert for insert and update", async () => {
    const saved = await asRole(db, "authenticated", userA, async (tx) => {
      await upsertLikeApp(tx, userA, freshTask);
      return upsertLikeApp(tx, userA, { ...freshTask, outcomes: { "N2-VOC-0001": true }, currentIndex: 1, elapsedSeconds: 30 });
    });
    expect(saved).toMatchObject({
      user_id: userA,
      question_ids: freshTask.questionIds,
      outcomes: { "N2-VOC-0001": true },
      current_index: 1,
      elapsed_seconds: 30,
      completed_at: null,
    });
  });

  it("rejects the full-column upsert and ownership changes against another user's row", async () => {
    for (const dateIso of ["2026-12-24", "2026-12-25"]) {
      await expect(
        asRole(db, "authenticated", userA, (tx) => upsertLikeApp(tx, userB, { ...freshTask, dateIso })),
      ).rejects.toMatchObject({ code: "42501" });
    }
    await expect(
      asRole(db, "authenticated", userA, (tx) =>
        tx.query("update public.daily_tasks set user_id = $1, task_date = '2026-12-30'", [userB]),
      ),
    ).rejects.toMatchObject({ code: "42501" });
    const { rows } = await db.query("select question_ids, daily_minutes from public.daily_tasks where user_id = $1", [userB]);
    expect(rows).toEqual([{ question_ids: ["N2-VOC-0002"], daily_minutes: 10 }]);
  });

  it("keeps every recorded outcome and completion when a stale device saves", async () => {
    const saved = await asRole(db, "authenticated", userA, async (tx) => {
      await upsertLikeApp(tx, userA, {
        ...freshTask,
        outcomes: { "N2-VOC-0001": true, "N2-GRA-0001": false },
        currentIndex: 1,
        elapsedSeconds: 90,
        completedAt: Date.parse("2026-12-25T02:00:00.000Z"),
      });
      return upsertLikeApp(tx, userA, {
        ...freshTask,
        outcomes: { "N2-VOC-0001": false },
        startedAt: Date.parse("2026-12-25T01:30:00.000Z"),
      });
    });
    expect(saved).toMatchObject({
      outcomes: { "N2-VOC-0001": true, "N2-GRA-0001": false },
      current_index: 1,
      elapsed_seconds: 90,
      started_at: new Date("2026-12-25T01:00:00.000Z"),
      completed_at: new Date("2026-12-25T02:00:00.000Z"),
    });
  });

  it("combines answers recorded on two devices", async () => {
    const saved = await asRole(db, "authenticated", userA, async (tx) => {
      await upsertLikeApp(tx, userA, { ...freshTask, outcomes: { "N2-VOC-0001": true } });
      return upsertLikeApp(tx, userA, { ...freshTask, outcomes: { "N2-GRA-0001": false } });
    });
    expect(saved.outcomes).toEqual({ "N2-VOC-0001": true, "N2-GRA-0001": false });
  });

  it("fixes the question set once an answer is recorded", async () => {
    const otherSet: DailyTaskRecord = {
      ...freshTask,
      dailyMinutes: 30,
      questionIds: ["N2-GRA-0001", "N2-REA-0001"],
      buckets: { "N2-GRA-0001": "weak", "N2-REA-0001": "due" },
      outcomes: { "N2-GRA-0001": true, "N2-REA-0001": true },
      completedAt: Date.parse("2026-12-25T03:00:00.000Z"),
    };
    const { replaced, kept } = await asRole(db, "authenticated", userA, async (tx) => {
      await upsertLikeApp(tx, userA, freshTask);
      const replaced = await upsertLikeApp(tx, userA, { ...otherSet, outcomes: { "N2-REA-0001": true }, completedAt: null });
      const kept = await upsertLikeApp(tx, userA, { ...freshTask, outcomes: { "N2-VOC-0001": true, "N2-GRA-0001": false } });
      return { replaced, kept };
    });
    expect(replaced).toMatchObject({ question_ids: otherSet.questionIds, daily_minutes: 30 });
    expect(kept).toMatchObject({
      question_ids: otherSet.questionIds,
      buckets: otherSet.buckets,
      daily_minutes: 30,
      outcomes: { "N2-REA-0001": true, "N2-GRA-0001": false },
      completed_at: null,
    });
  });
});
