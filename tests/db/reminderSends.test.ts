import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asRole, createTestDatabase } from "./pglite";

const userA = "00000000-0000-4000-8000-00000000000a";
const claim = "insert into public.reminder_sends (user_id, sent_on) values ($1, '2027-01-10') on conflict do nothing";

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.transaction(async (tx) => {
    await tx.query("set local role supabase_auth_admin");
    await tx.query("insert into auth.users (id) values ($1)", [userA]);
  });
}, 30_000);

afterAll(async () => {
  await db?.close();
});

describe("reminder_sends", () => {
  it("has row level security enabled", async () => {
    const { rows } = await db.query<{ relrowsecurity: boolean }>("select relrowsecurity from pg_class where oid = 'public.reminder_sends'::regclass");
    expect(rows[0].relrowsecurity).toBe(true);
  });

  it.each(["anon", "authenticated"] as const)("is closed to %s", async (role) => {
    await expect(asRole(db, role, role === "anon" ? null : userA, (tx) => tx.query("select * from public.reminder_sends"))).rejects.toMatchObject({
      code: "42501",
    });
  });

  it("lets the service role claim a day only once", async () => {
    const counts = await asRole(db, "service_role", null, async (tx) => [
      (await tx.query(claim, [userA])).affectedRows,
      (await tx.query(claim, [userA])).affectedRows,
    ]);
    expect(counts).toEqual([1, 0]);
  });
});
