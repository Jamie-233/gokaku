import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asRole, createTestDatabase } from "./pglite";

const userA = "00000000-0000-4000-8000-00000000010a";
const userB = "00000000-0000-4000-8000-00000000010b";

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.transaction(async (tx) => {
    await tx.query("set local role supabase_auth_admin");
    await tx.query("insert into auth.users (id) values ($1), ($2)", [userA, userB]);
  });
}, 30_000);

afterAll(async () => {
  await db.close();
});

describe("user_study_progress SRS columns", () => {
  it("preserves backward-compatible inserts with safe SRS defaults", async () => {
    await db.query(
      "insert into public.user_study_progress (user_id, item_type, item_id, status) values ($1, 'vocab', 'N5-WORD-0001', 'learning')",
      [userA],
    );

    const { rows } = await db.query<{
      srs_due_at: string | null;
      srs_interval_days: number;
      srs_ease: string;
      srs_reps: number;
      srs_lapses: number;
      srs_last_reviewed_at: string | null;
    }>(
      "select srs_due_at, srs_interval_days, srs_ease, srs_reps, srs_lapses, srs_last_reviewed_at from public.user_study_progress where user_id = $1 and item_id = 'N5-WORD-0001'",
      [userA],
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].srs_due_at).toBeNull();
    expect(rows[0].srs_interval_days).toBe(0);
    expect(Number(rows[0].srs_ease)).toBe(2.5);
    expect(rows[0].srs_reps).toBe(0);
    expect(rows[0].srs_lapses).toBe(0);
    expect(rows[0].srs_last_reviewed_at).toBeNull();
  });

  it("enforces check constraints on ease, interval, reps, and lapses", async () => {
    await expect(
      db.query(
        "insert into public.user_study_progress (user_id, item_type, item_id, status, srs_ease) values ($1, 'vocab', 'N5-WORD-0002', 'learning', 1.00)",
        [userA],
      ),
    ).rejects.toMatchObject({ code: "23514" });

    await expect(
      db.query(
        "insert into public.user_study_progress (user_id, item_type, item_id, status, srs_interval_days) values ($1, 'vocab', 'N5-WORD-0003', 'learning', 999)",
        [userA],
      ),
    ).rejects.toMatchObject({ code: "23514" });

    await expect(
      db.query(
        "insert into public.user_study_progress (user_id, item_type, item_id, status, srs_reps) values ($1, 'vocab', 'N5-WORD-0004', 'learning', -1)",
        [userA],
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("isolates SRS columns per user under RLS", async () => {
    await db.query(
      `insert into public.user_study_progress
        (user_id, item_type, item_id, status, srs_due_at, srs_interval_days, srs_ease, srs_reps, srs_lapses, srs_last_reviewed_at)
       values ($1, 'grammar', 'N5-GRAM-0001', 'mastered', '2026-12-20T00:00:00Z', 7, 2.65, 3, 0, '2026-12-13T00:00:00Z')`,
      [userA],
    );

    const seenByB = await asRole(db, "authenticated", userB, async (tx) => {
      const result = await tx.query(
        "select item_id, srs_reps from public.user_study_progress where item_id = 'N5-GRAM-0001'",
      );
      return result.rows;
    });
    expect(seenByB).toHaveLength(0);

    await expect(
      asRole(db, "authenticated", userB, async (tx) => {
        await tx.query(
          `insert into public.user_study_progress (user_id, item_type, item_id, status, srs_reps)
           values ($1, 'grammar', 'N5-GRAM-0002', 'learning', 1)`,
          [userA],
        );
      }),
    ).rejects.toMatchObject({ code: "42501" });

    const seenByA = await asRole(db, "authenticated", userA, async (tx) => {
      await tx.query(
        "update public.user_study_progress set srs_reps = 4, srs_interval_days = 14 where item_id = 'N5-GRAM-0001'",
      );
      const result = await tx.query<{ item_id: string; srs_reps: number; srs_interval_days: number }>(
        "select item_id, srs_reps, srs_interval_days from public.user_study_progress where item_id = 'N5-GRAM-0001'",
      );
      return result.rows;
    });
    expect(seenByA).toEqual([{ item_id: "N5-GRAM-0001", srs_reps: 4, srs_interval_days: 14 }]);
  });
});
