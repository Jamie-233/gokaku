import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedUsers } from "./mockFixtures";
import { asRole, createTestDatabase } from "./pglite";

const buyer = "00000000-0000-4000-8000-00000000000a";
const insert = "insert into public.checkout_reservations (user_id, scope, checkout_session_id) values ($1, 'exam:jlpt', $2)";

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
  await seedUsers(db, buyer);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

describe("checkout_reservations", () => {
  it("has row level security enabled", async () => {
    const { rows } = await db.query<{ relrowsecurity: boolean }>(
      "select relrowsecurity from pg_class where oid = 'public.checkout_reservations'::regclass",
    );
    expect(rows[0].relrowsecurity).toBe(true);
  });

  it.each([
    ["anon", null],
    ["authenticated", buyer],
  ] as const)("is closed to %s", async (role, userId) => {
    await expect(asRole(db, role, userId, (tx) => tx.query("select * from public.checkout_reservations"))).rejects.toMatchObject({ code: "42501" });
    await expect(asRole(db, role, userId, (tx) => tx.query(insert, [buyer, "cs_1"]))).rejects.toMatchObject({ code: "42501" });
  });

  it("holds one checkout per buyer and scope for the service role", async () => {
    await expect(
      asRole(db, "service_role", null, async (tx) => {
        await tx.query(insert, [buyer, "cs_1"]);
        await tx.query(insert, [buyer, "cs_2"]);
      }),
    ).rejects.toMatchObject({ code: "23505" });
  });

  it("cannot be deleted by the service role", async () => {
    await expect(asRole(db, "service_role", null, (tx) => tx.query("delete from public.checkout_reservations"))).rejects.toMatchObject({
      code: "42501",
    });
  });
});
