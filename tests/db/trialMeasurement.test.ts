import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { asRole, createTestDatabase } from "./pglite";

const user = "00000000-0000-4000-8000-00000000000a";
const other = "00000000-0000-4000-8000-00000000000b";

const insufficientPrivilege = { code: "42501" };
const checkViolation = { code: "23514" };

const serverTables = ["diagnostic_finish_counts", "diagnostic_finish_days", "purchases"];

type Finish = { day?: string; campaign?: string; locale?: string; group?: number; groupLimit?: number; dayLimit?: number };

let db: PGlite;

async function countFinish(finish: Finish = {}): Promise<boolean> {
  const { day = "2026-12-26", campaign = "n2_trial_01", locale = "zh", group = 1, groupLimit = 20, dayLimit = 300 } = finish;
  return db.transaction(async (tx) => {
    await tx.query("set local role service_role");
    const { rows } = await tx.query<{ counted: boolean }>("select public.count_diagnostic_finish($1, $2, $3, $4, $5, $6) as counted", [
      day,
      campaign,
      locale,
      group,
      groupLimit,
      dayLimit,
    ]);
    return rows[0].counted;
  });
}

async function counts() {
  return (await db.query("select finished_on::text as day, campaign, locale, finishers from public.diagnostic_finish_counts order by 1, 2, 3")).rows;
}

async function refused(): Promise<number> {
  return (await db.query<{ refused: number }>("select coalesce(sum(refused), 0)::int as refused from public.diagnostic_finish_days")).rows[0].refused;
}

beforeAll(async () => {
  db = await createTestDatabase();
  await db.query("insert into auth.users (id) values ($1), ($2)", [user, other]);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.exec("truncate public.diagnostic_finish_counts, public.diagnostic_finish_days, public.account_diagnostics, public.purchases");
});

describe("trial measurement access", () => {
  it.each([...serverTables, "account_diagnostics"])("has row level security on %s", async (table) => {
    const { rows } = await db.query("select relrowsecurity from pg_class where oid = $1::regclass", [`public.${table}`]);
    expect(rows).toEqual([{ relrowsecurity: true }]);
  });

  it.each(serverTables)("keeps %s on the server", async (table) => {
    for (const [role, id] of [["anon", null], ["authenticated", user]] as const) {
      await expect(asRole(db, role, id, (tx) => tx.query(`select * from public.${table}`))).rejects.toMatchObject(insufficientPrivilege);
    }
  });

  it.each([["anon", null], ["authenticated", user]] as const)("does not let %s count, link or pay", async (role, id) => {
    for (const statement of [
      "select public.count_diagnostic_finish('2026-12-26', 'n2_trial_01', 'zh', 1, 20, 300)",
      `insert into public.account_diagnostics (user_id, finished_on, campaign, locale) values ('${user}', '2026-12-26', 'n2_trial_01', 'zh')`,
      `insert into public.purchases (stripe_checkout_session_id, user_id, amount_minor, paid_at) values ('cs_1', '${user}', 1900, now())`,
      "update public.profiles set is_test = true",
    ]) {
      await expect(asRole(db, role, id, (tx) => tx.query(statement)), statement).rejects.toMatchObject(insufficientPrivilege);
    }
  });

  it("shows people only their own diagnostic marker", async () => {
    await db.query(
      "insert into public.account_diagnostics (user_id, finished_on, campaign, locale) values ($1, '2026-12-26', 'n2_trial_01', 'zh'), ($2, '2026-12-26', 'none', 'vi')",
      [user, other],
    );
    const rows = await asRole(db, "authenticated", user, async (tx) => (await tx.query("select user_id from public.account_diagnostics")).rows);
    expect(rows).toEqual([{ user_id: user }]);
    await expect(asRole(db, "anon", null, (tx) => tx.query("select * from public.account_diagnostics"))).rejects.toMatchObject(insufficientPrivilege);
  });

  it("deletes the marker and purchases with the account", async () => {
    const leaving = "00000000-0000-4000-8000-00000000000c";
    await db.query("insert into auth.users (id) values ($1)", [leaving]);
    await db.query("insert into public.account_diagnostics (user_id, finished_on, campaign, locale) values ($1, '2026-12-26', 'none', 'zh')", [leaving]);
    await db.query("insert into public.purchases (stripe_checkout_session_id, user_id, amount_minor, paid_at) values ('cs_leaving', $1, 1900, now())", [leaving]);
    await db.query("delete from auth.users where id = $1", [leaving]);
    expect((await db.query("select user_id from public.account_diagnostics union all select user_id from public.purchases")).rows).toEqual([]);
  });
});

describe("count_diagnostic_finish", () => {
  it("adds up finishers per day, campaign and language", async () => {
    expect(await countFinish()).toBe(true);
    expect(await countFinish()).toBe(true);
    expect(await countFinish({ locale: "vi" })).toBe(true);
    expect(await countFinish({ day: "2026-12-27", campaign: "none" })).toBe(true);
    expect(await counts()).toEqual([
      { day: "2026-12-26", campaign: "n2_trial_01", locale: "vi", finishers: 1 },
      { day: "2026-12-26", campaign: "n2_trial_01", locale: "zh", finishers: 2 },
      { day: "2026-12-27", campaign: "none", locale: "zh", finishers: 1 },
    ]);
    expect(await refused()).toBe(0);
  });

  it("stops one network group for the day without stopping the others", async () => {
    for (let index = 0; index < 5; index += 1) await countFinish({ group: 7, groupLimit: 3 });
    expect(await countFinish({ group: 8, groupLimit: 3 })).toBe(true);
    expect(await countFinish({ day: "2026-12-27", group: 7, groupLimit: 3 })).toBe(true);
    expect((await counts()).map((row) => (row as { finishers: number }).finishers)).toEqual([4, 1]);
    expect(await refused()).toBe(2);
  });

  it("stops at the daily ceiling and stores nothing for made-up campaigns after it", async () => {
    for (let index = 0; index < 10; index += 1) await countFinish({ group: index + 1, campaign: `made_up_${index}`, dayLimit: 4 });
    expect(await counts()).toHaveLength(4);
    expect(await refused()).toBe(6);
    expect((await db.query("select finished_on from public.diagnostic_finish_days")).rows).toHaveLength(1);
  });

  it("rejects campaign and language values that are not plain labels", async () => {
    await expect(countFinish({ campaign: "someone@example.com" })).rejects.toMatchObject(checkViolation);
    await expect(countFinish({ campaign: "a".repeat(61) })).rejects.toMatchObject(checkViolation);
    await expect(countFinish({ locale: "zh<script>" })).rejects.toMatchObject(checkViolation);
    expect(await counts()).toEqual([]);
  });

  it("rejects a network group outside the 64 groups", async () => {
    await expect(countFinish({ group: 65 })).rejects.toMatchObject({ code: "22023" });
    await expect(countFinish({ group: 0 })).rejects.toMatchObject({ code: "22023" });
  });
});
