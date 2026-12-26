import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ATTRIBUTION_COOKIE, encodeAttribution, firstTouch } from "@/analytics/attribution";
import {
  claimTokenDigest,
  createClaimToken,
  decodeDiagnosticFinish,
  DIAGNOSTIC_FINISH_COOKIE,
  encodeDiagnosticFinish,
} from "@/analytics/diagnosticFinish";
import { signOut, verifyCode } from "@/auth/actions";
import { seedUsers } from "../../tests/db/mockFixtures";
import { createTestDatabase } from "../../tests/db/pglite";
import { pgliteServiceClient } from "../../tests/db/serviceClient";
import { linkFinishedDiagnostic } from "./diagnosticFinish";
import { isNewUser, recordSignIn } from "./attribution";

const state = vi.hoisted(() => ({
  service: null as unknown,
  jar: new Map<string, string>(),
  afterTasks: [] as (() => unknown)[],
  user: null as { id: string } | null,
}));

vi.mock("./admin", () => ({ createServiceClient: () => state.service }));
vi.mock("@/auth/server", () => ({
  createSupabaseServer: async () => ({
    auth: {
      verifyOtp: async () => ({ data: { user: state.user }, error: null }),
      signOut: async () => { state.user = null; },
    },
  }),
}));
vi.mock("./signInRequests", () => ({ reserveSignInRequest: async () => ({ allowed: true }) }));
vi.mock("@/analytics/posthog", () => ({ captureServerEvent: async () => true }));
vi.mock("next/server", () => ({ after: (task: () => unknown) => state.afterTasks.push(task) }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (state.jar.has(name) ? { name, value: state.jar.get(name) } : undefined),
    set: (name: string, value: string) => state.jar.set(name, value),
  }),
}));

const now = new Date("2026-12-26T03:00:00Z");

function freshTrial(overrides: Partial<{ finishedOn: string; campaign: string; locale: "zh" | "vi" }> = {}) {
  return {
    finishedOn: overrides.finishedOn ?? "2026-12-26",
    campaign: overrides.campaign ?? "n2_trial_01",
    locale: overrides.locale ?? "zh",
    claimed: false,
    expiresAt: Date.parse("2027-03-26T03:00:00Z") / 1000,
    claim: createClaimToken(),
  } as const;
}

describe("isNewUser", () => {
  it("counts the first sign-in even when the code is entered long after it was requested", () => {
    const user = { id: "u", created_at: "2026-12-26T01:10:00Z", email_confirmed_at: "2026-12-26T02:59:58Z" };
    expect(isNewUser(user, now)).toBe(true);
  });

  it("does not count later sign-ins", () => {
    const user = { id: "u", created_at: "2026-12-20T01:00:00Z", email_confirmed_at: "2026-12-20T01:02:00Z" };
    expect(isNewUser(user, now)).toBe(false);
  });

  it("falls back to the creation time for accounts without a confirmed email", () => {
    expect(isNewUser({ id: "u", created_at: "2026-12-26T02:59:00Z", email_confirmed_at: null }, now)).toBe(true);
    expect(isNewUser({ id: "u", created_at: "2026-12-26T02:00:00Z" }, now)).toBe(false);
    expect(isNewUser({ id: "u" }, now)).toBe(false);
  });
});

describe("recordSignIn", () => {
  const learner = "00000000-0000-4000-8000-00000000000a";
  const other = "00000000-0000-4000-8000-00000000000b";
  let db: PGlite;

  async function signIn(user: Parameters<typeof recordSignIn>[0]) {
    await recordSignIn(user, "email", "zh");
    for (const task of state.afterTasks.splice(0)) await task();
  }

  const rows = async (table: string) => (await db.query(`select user_id, campaign from public.${table}`)).rows;

  beforeAll(async () => {
    db = await createTestDatabase();
    await seedUsers(db, learner, other);
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  beforeEach(async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] });
    await db.exec("truncate public.user_attributions, public.account_diagnostics, public.diagnostic_finish_claims");
    state.service = pgliteServiceClient(db);
    state.jar.clear();
    state.jar.set(
      ATTRIBUTION_COOKIE,
      encodeAttribution(firstTouch(new URL("https://gokaku.test/zh/jlpt/n2/diagnostic?utm_source=zhihu&utm_campaign=n2_trial_01"), null, null, now)),
    );
  });

  it("copies the campaign and the diagnostic marker to a new account and clears the one-time token", async () => {
    const trial = freshTrial();
    state.jar.set(DIAGNOSTIC_FINISH_COOKIE, encodeDiagnosticFinish(trial));
    await signIn({ id: learner, created_at: "2026-12-26T01:00:00Z", email_confirmed_at: "2026-12-26T03:00:00Z" });
    expect(await rows("user_attributions")).toEqual([{ user_id: learner, campaign: "n2_trial_01" }]);
    expect(await rows("account_diagnostics")).toEqual([{ user_id: learner, campaign: "n2_trial_01" }]);
    expect(state.jar.get(DIAGNOSTIC_FINISH_COOKIE)).not.toContain(trial.claim);
    expect(decodeDiagnosticFinish(state.jar.get(DIAGNOSTIC_FINISH_COOKIE), now)).toEqual({ ...trial, claimed: true, claim: null });
  });

  it("marks an existing account that finished with a one-time token before signing in", async () => {
    const trial = freshTrial({ finishedOn: "2026-12-25", campaign: "none", locale: "vi" });
    state.jar.set(DIAGNOSTIC_FINISH_COOKIE, encodeDiagnosticFinish({ ...trial, expiresAt: Date.parse("2027-03-25T03:00:00Z") / 1000 }));
    await signIn({ id: learner, created_at: "2026-12-01T00:00:00Z", email_confirmed_at: "2026-12-01T00:00:00Z" });
    expect(await rows("user_attributions")).toEqual([]);
    expect(await rows("account_diagnostics")).toEqual([{ user_id: learner, campaign: "none" }]);
  });

  it("conservatively refuses to link a legacy cookie without a claim token", async () => {
    state.jar.set(DIAGNOSTIC_FINISH_COOKIE, JSON.stringify({ finished: "2026-12-25", campaign: "none", locale: "vi" }));
    await signIn({ id: learner, created_at: "2026-12-01T00:00:00Z", email_confirmed_at: "2026-12-01T00:00:00Z" });
    expect(await rows("account_diagnostics")).toEqual([]);
  });

  it("does not give one visitor's diagnostic to a second account after signing out", async () => {
    const trial = freshTrial();
    state.jar.set(DIAGNOSTIC_FINISH_COOKIE, encodeDiagnosticFinish(trial));
    state.user = { id: learner };
    expect(await verifyCode("learner@example.test", "123456", "zh")).toEqual({ ok: true });
    expect(state.jar.get(DIAGNOSTIC_FINISH_COOKIE)).toBe(
      encodeDiagnosticFinish({ ...trial, claimed: true, claim: null }),
    );
    await signOut();
    expect(state.user).toBeNull();
    state.user = { id: other };
    expect(await verifyCode("other@example.test", "123456", "zh")).toEqual({ ok: true });
    await linkFinishedDiagnostic(other);
    expect(await rows("account_diagnostics")).toEqual([{ user_id: learner, campaign: "n2_trial_01" }]);
  });

  it("lets only one account claim a diagnostic across concurrent tabs", async () => {
    const trial = freshTrial();
    state.jar.set(DIAGNOSTIC_FINISH_COOKIE, encodeDiagnosticFinish(trial));
    await Promise.all([
      recordSignIn({ id: learner }, "email", "zh"),
      recordSignIn({ id: other }, "oauth", "zh"),
    ]);
    expect(await rows("account_diagnostics")).toHaveLength(1);
    expect(decodeDiagnosticFinish(state.jar.get(DIAGNOSTIC_FINISH_COOKIE), now)).toEqual({ ...trial, claimed: true, claim: null });
  });

  it("lets only one account claim across concurrent sign-in and checkout", async () => {
    const trial = freshTrial();
    state.jar.set(DIAGNOSTIC_FINISH_COOKIE, encodeDiagnosticFinish(trial));
    await Promise.all([
      recordSignIn({ id: learner }, "email", "zh"),
      linkFinishedDiagnostic(other),
    ]);
    expect(await rows("account_diagnostics")).toHaveLength(1);
    expect(decodeDiagnosticFinish(state.jar.get(DIAGNOSTIC_FINISH_COOKIE), now)?.claimed).toBe(true);
  });

  it("consumes the claim token when an already-linked account signs in so another account cannot claim it", async () => {
    await db.query(
      "insert into public.account_diagnostics (user_id, finished_on, campaign, locale) values ($1, '2026-12-20', 'earlier', 'vi')",
      [learner],
    );
    const trial = freshTrial();
    state.jar.set(DIAGNOSTIC_FINISH_COOKIE, encodeDiagnosticFinish(trial));
    await signIn({ id: learner, created_at: "2026-12-01T00:00:00Z", email_confirmed_at: "2026-12-01T00:00:00Z" });
    state.jar.set(DIAGNOSTIC_FINISH_COOKIE, encodeDiagnosticFinish(trial));
    await linkFinishedDiagnostic(other);
    expect(await rows("account_diagnostics")).toEqual([{ user_id: learner, campaign: "earlier" }]);
    const claims = (await db.query("select claim_hash from public.diagnostic_finish_claims")).rows;
    expect(claims).toEqual([{ claim_hash: claimTokenDigest(trial.claim) }]);
  });

  it("leaves accounts unmarked without the cookie", async () => {
    await signIn({ id: learner, created_at: "2026-12-26T03:00:00Z" });
    expect(await rows("user_attributions")).toHaveLength(1);
    expect(await rows("account_diagnostics")).toEqual([]);
  });
});
