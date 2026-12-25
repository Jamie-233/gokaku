import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ATTRIBUTION_COOKIE, encodeAttribution, firstTouch } from "@/analytics/attribution";
import { DIAGNOSTIC_FINISH_COOKIE, encodeDiagnosticFinish } from "@/analytics/diagnosticFinish";
import { seedUsers } from "../../tests/db/mockFixtures";
import { createTestDatabase } from "../../tests/db/pglite";
import { pgliteServiceClient } from "../../tests/db/serviceClient";
import { isNewUser, recordSignIn } from "./attribution";

const state = vi.hoisted(() => ({ service: null as unknown, jar: new Map<string, string>(), afterTasks: [] as (() => unknown)[] }));

vi.mock("./admin", () => ({ createServiceClient: () => state.service }));
vi.mock("@/analytics/posthog", () => ({ captureServerEvent: async () => true }));
vi.mock("next/server", () => ({ after: (task: () => unknown) => state.afterTasks.push(task) }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (state.jar.has(name) ? { name, value: state.jar.get(name) } : undefined) }),
}));

const now = new Date("2026-12-26T03:00:00Z");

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
  let db: PGlite;

  async function signIn(user: Parameters<typeof recordSignIn>[0]) {
    await recordSignIn(user, "email", "zh");
    for (const task of state.afterTasks.splice(0)) await task();
  }

  const rows = async (table: string) => (await db.query(`select user_id, campaign from public.${table}`)).rows;

  beforeAll(async () => {
    db = await createTestDatabase();
    await seedUsers(db, learner);
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  beforeEach(async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] });
    await db.exec("truncate public.user_attributions, public.account_diagnostics");
    state.service = pgliteServiceClient(db);
    state.jar.clear();
    state.jar.set(
      ATTRIBUTION_COOKIE,
      encodeAttribution(firstTouch(new URL("https://gokaku.test/zh/jlpt/n2/diagnostic?utm_source=zhihu&utm_campaign=n2_trial_01"), null, null, now)),
    );
  });

  it("copies the campaign and the diagnostic marker to a new account", async () => {
    state.jar.set(DIAGNOSTIC_FINISH_COOKIE, encodeDiagnosticFinish({ finishedOn: "2026-12-26", campaign: "n2_trial_01", locale: "zh" }));
    await signIn({ id: learner, created_at: "2026-12-26T01:00:00Z", email_confirmed_at: "2026-12-26T03:00:00Z" });
    expect(await rows("user_attributions")).toEqual([{ user_id: learner, campaign: "n2_trial_01" }]);
    expect(await rows("account_diagnostics")).toEqual([{ user_id: learner, campaign: "n2_trial_01" }]);
  });

  it("marks an existing account that finished before signing in", async () => {
    state.jar.set(DIAGNOSTIC_FINISH_COOKIE, encodeDiagnosticFinish({ finishedOn: "2026-12-25", campaign: "none", locale: "vi" }));
    await signIn({ id: learner, created_at: "2026-12-01T00:00:00Z", email_confirmed_at: "2026-12-01T00:00:00Z" });
    expect(await rows("user_attributions")).toEqual([]);
    expect(await rows("account_diagnostics")).toEqual([{ user_id: learner, campaign: "none" }]);
  });

  it("leaves accounts unmarked without the cookie", async () => {
    await signIn({ id: learner, created_at: "2026-12-26T03:00:00Z" });
    expect(await rows("user_attributions")).toHaveLength(1);
    expect(await rows("account_diagnostics")).toEqual([]);
  });
});
