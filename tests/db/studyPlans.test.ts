import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asRole, createTestDatabase } from "./pglite";

const userA = "00000000-0000-4000-8000-00000000000a";
const userB = "00000000-0000-4000-8000-00000000000b";

const insert = "insert into public.study_plans (user_id, exam, level, exam_date) values ($1, $2, $3, '2027-07-05')";

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.transaction(async (tx) => {
    await tx.query("set local role supabase_auth_admin");
    await tx.query("insert into auth.users (id) values ($1), ($2)", [userA, userB]);
  });
  for (const [user, level] of [
    [userA, "n3"],
    [userB, "n2"],
  ]) {
    await db.query(insert, [user, "jlpt", level]);
  }
}, 30_000);

afterAll(async () => {
  await db?.close();
});

describe("study_plans", () => {
  it("has row level security enabled", async () => {
    const { rows } = await db.query<{ relrowsecurity: boolean }>("select relrowsecurity from pg_class where oid = 'public.study_plans'::regclass");
    expect(rows[0].relrowsecurity).toBe(true);
  });

  it("is closed to anon", async () => {
    await expect(asRole(db, "anon", null, (tx) => tx.query("select * from public.study_plans"))).rejects.toMatchObject({ code: "42501" });
  });

  it("shows a signed-in user only their own plan", async () => {
    const rows = await asRole(db, "authenticated", userA, async (tx) => (await tx.query("select user_id, level from public.study_plans")).rows);
    expect(rows).toEqual([{ user_id: userA, level: "n3" }]);
  });

  it("lets a user update and delete only their own plan", async () => {
    const counts = await asRole(db, "authenticated", userA, async (tx) => [
      (await tx.query("update public.study_plans set level = 'n1', reminder_enabled = true, reminder_hour = 20")).affectedRows,
      (await tx.query("delete from public.study_plans where user_id = $1", [userB])).affectedRows,
      (await tx.query("delete from public.study_plans")).affectedRows,
    ]);
    expect(counts).toEqual([1, 0, 1]);
  });

  it("lets a user upsert their own plan", async () => {
    const rows = await asRole(db, "authenticated", userA, async (tx) => {
      await tx.query(
        `insert into public.study_plans (user_id, exam, level, exam_date, timezone)
           values ($1, 'jlpt', 'n2', '2027-12-06', 'Asia/Tokyo')
           on conflict (user_id) do update set user_id = excluded.user_id, exam = excluded.exam, level = excluded.level,
             exam_date = excluded.exam_date, timezone = excluded.timezone`,
        [userA],
      );
      return (await tx.query("select level, timezone from public.study_plans")).rows;
    });
    expect(rows).toEqual([{ level: "n2", timezone: "Asia/Tokyo" }]);
  });

  it("rejects writing another user's plan", async () => {
    await expect(
      asRole(db, "authenticated", userA, async (tx) => {
        await tx.query("delete from public.study_plans where user_id = $1", [userA]);
        await tx.query(insert, [userB, "jlpt", "n4"]);
      }),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("keeps the unsubscribe token out of user hands", async () => {
    await expect(
      asRole(db, "authenticated", userA, (tx) => tx.query("update public.study_plans set unsubscribe_token = gen_random_uuid()")),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it.each([
    ["an unregistered level", ["jlpt", "n9"], null],
    ["an unregistered exam", ["sat", "all"], null],
  ])("rejects %s", async (_, [exam, level]) => {
    await expect(
      asRole(db, "service_role", null, async (tx) => {
        await tx.query("delete from public.study_plans where user_id = $1", [userA]);
        await tx.query(insert, [userA, exam, level]);
      }),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("rejects a reminder hour outside the day", async () => {
    await expect(
      asRole(db, "service_role", null, (tx) => tx.query("update public.study_plans set reminder_hour = 24 where user_id = $1", [userA])),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("defaults reminders off with a token for the service role", async () => {
    const rows = await asRole(
      db,
      "service_role",
      null,
      async (tx) =>
        (await tx.query("select reminder_enabled, reminder_hour, unsubscribe_token is not null as has_token from public.study_plans where user_id = $1", [userA])).rows,
    );
    expect(rows).toEqual([{ reminder_enabled: false, reminder_hour: null, has_token: true }]);
  });

  it("lets a user keep their deletion as a tombstone", async () => {
    const rows = await asRole(db, "authenticated", userA, async (tx) => {
      await tx.query("update public.study_plans set exam = null, level = null, exam_date = null, reminder_enabled = false");
      return (await tx.query("select exam, level, exam_date, reminder_enabled from public.study_plans")).rows;
    });
    expect(rows).toEqual([{ exam: null, level: null, exam_date: null, reminder_enabled: false }]);
  });

  it("does not let a user set updated_at", async () => {
    await expect(
      asRole(db, "authenticated", userA, (tx) => tx.query("update public.study_plans set updated_at = '2000-01-01'")),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it.each([
    ["a partly cleared plan", "update public.study_plans set exam_date = null where user_id = $1"],
    ["a deleted plan with reminders on", "update public.study_plans set exam = null, level = null, exam_date = null, reminder_enabled = true where user_id = $1"],
  ])("rejects %s", async (_, sql) => {
    await expect(asRole(db, "service_role", null, (tx) => tx.query(sql, [userA]))).rejects.toMatchObject({ code: "23514" });
  });
});
