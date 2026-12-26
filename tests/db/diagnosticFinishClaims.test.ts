import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { claimTokenDigest, createClaimToken } from "@/analytics/diagnosticFinish";
import { seedUsers } from "./mockFixtures";
import { asRole, createTestDatabase } from "./pglite";

const userA = "00000000-0000-4000-8000-00000000000a";
const userB = "00000000-0000-4000-8000-00000000000b";
const adminUser = "00000000-0000-4000-8000-00000000000c";
const testUser = "00000000-0000-4000-8000-00000000000d";

const insufficientPrivilege = { code: "42501" };

let db: PGlite;

async function claim(
  userId: string,
  claimHash: string,
  { day = "2026-12-26", campaign = "n2_trial_01", locale = "zh" } = {},
): Promise<boolean> {
  return db.transaction(async (tx) => {
    await tx.query("set local role service_role");
    const { rows } = await tx.query<{ claimed: boolean }>(
      "select public.claim_diagnostic_finish($1, $2, $3, $4, $5) as claimed",
      [userId, claimHash, day, campaign, locale],
    );
    return rows[0].claimed;
  });
}

async function linked() {
  return (await db.query("select user_id, finished_on::text as day, campaign, locale from public.account_diagnostics order by user_id")).rows;
}

async function storedClaims() {
  return (await db.query("select claim_hash, finished_on::text as day from public.diagnostic_finish_claims order by claim_hash")).rows;
}

beforeAll(async () => {
  db = await createTestDatabase();
  await seedUsers(db, userA, userB, adminUser, testUser);
  await db.query("update public.profiles set role = 'admin' where user_id = $1", [adminUser]);
  await db.query("update public.profiles set is_test = true where user_id = $1", [testUser]);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.exec("truncate public.diagnostic_finish_claims, public.account_diagnostics");
  await db.exec("grant insert on public.account_diagnostics to service_role");
});

describe("diagnostic_finish_claims security", () => {
  it("enables row level security and keeps claims server-only", async () => {
    const { rows } = await db.query("select relrowsecurity from pg_class where oid = 'public.diagnostic_finish_claims'::regclass");
    expect(rows).toEqual([{ relrowsecurity: true }]);
    const { rows: policies } = await db.query(
      "select policyname, cmd, roles from pg_policies where schemaname = 'public' and tablename = 'diagnostic_finish_claims' order by policyname",
    );
    expect(policies).toEqual([
      { policyname: "diagnostic_finish_claims_insert_service", cmd: "INSERT", roles: ["service_role"] },
      { policyname: "diagnostic_finish_claims_select_service", cmd: "SELECT", roles: ["service_role"] },
    ]);
    const hash = claimTokenDigest(createClaimToken());
    for (const [role, id] of [["anon", null], ["authenticated", userA]] as const) {
      await expect(asRole(db, role, id, (tx) => tx.query("select * from public.diagnostic_finish_claims"))).rejects.toMatchObject(
        insufficientPrivilege,
      );
      await expect(
        asRole(db, role, id, (tx) =>
          tx.query("insert into public.diagnostic_finish_claims (claim_hash, finished_on) values ($1, '2026-12-26')", [hash]),
        ),
      ).rejects.toMatchObject(insufficientPrivilege);
      await expect(
        asRole(db, role, id, (tx) =>
          tx.query("select public.claim_diagnostic_finish($1, $2, '2026-12-26', 'n2_trial_01', 'zh')", [userA, hash]),
        ),
      ).rejects.toMatchObject(insufficientPrivilege);
    }
  });
});

describe("claim_diagnostic_finish", () => {
  it("consumes a digest once so only one concurrent account succeeds and stores only the digest", async () => {
    const rawToken = createClaimToken();
    const hash = claimTokenDigest(rawToken);
    const results = await Promise.all([claim(userA, hash), claim(userB, hash)]);
    expect(results.sort()).toEqual([false, true]);
    expect(await linked()).toHaveLength(1);
    expect(await storedClaims()).toEqual([{ claim_hash: hash, day: "2026-12-26" }]);
    expect(JSON.stringify(await storedClaims())).not.toContain(rawToken);
  });

  it("consumes the digest for an already-linked account so another account cannot claim it", async () => {
    const firstHash = claimTokenDigest(createClaimToken());
    const secondHash = claimTokenDigest(createClaimToken());
    expect(await claim(userA, firstHash, { campaign: "earlier", locale: "vi" })).toBe(true);
    expect(await claim(userA, secondHash, { campaign: "n2_trial_01", locale: "zh" })).toBe(true);
    expect(await claim(userB, secondHash, { campaign: "n2_trial_01", locale: "zh" })).toBe(false);
    expect(await linked()).toEqual([{ user_id: userA, day: "2026-12-26", campaign: "earlier", locale: "vi" }]);
    expect(await storedClaims()).toHaveLength(2);
  });

  it.each([adminUser, testUser])("consumes the digest for an excluded account without linking (%s)", async (excludedId) => {
    const hash = claimTokenDigest(createClaimToken());
    expect(await claim(excludedId, hash)).toBe(true);
    expect(await claim(userB, hash)).toBe(false);
    expect(await linked()).toEqual([]);
    expect(await storedClaims()).toEqual([{ claim_hash: hash, day: "2026-12-26" }]);
  });

  it("rolls back the digest when account_diagnostics insert fails so retry succeeds", async () => {
    const hash = claimTokenDigest(createClaimToken());
    await db.exec("revoke insert on public.account_diagnostics from service_role");
    await expect(claim(userA, hash)).rejects.toMatchObject(insufficientPrivilege);
    expect(await storedClaims()).toEqual([]);
    expect(await linked()).toEqual([]);
    await db.exec("grant insert on public.account_diagnostics to service_role");
    expect(await claim(userA, hash)).toBe(true);
    expect(await linked()).toEqual([{ user_id: userA, day: "2026-12-26", campaign: "n2_trial_01", locale: "zh" }]);
  });

  it("rejects non-digest values", async () => {
    await expect(claim(userA, "not-a-sha256-digest")).rejects.toMatchObject({ code: "22023" });
    expect(await storedClaims()).toEqual([]);
    expect(await linked()).toEqual([]);
  });
});
