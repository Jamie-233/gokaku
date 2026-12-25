import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ATTRIBUTION_COOKIE, encodeAttribution, firstTouch } from "@/analytics/attribution";
import { DIAGNOSTIC_FINISH_COOKIE, FINISHES_PER_NETWORK_GROUP } from "@/analytics/diagnosticFinish";
import { seedUsers } from "../../../../../tests/db/mockFixtures";
import { createTestDatabase } from "../../../../../tests/db/pglite";
import { pgliteServiceClient } from "../../../../../tests/db/serviceClient";
import { POST } from "./route";

const state = vi.hoisted(() => ({
  service: null as unknown,
  user: null as { id: string; email: null } | null,
  jar: new Map<string, string>(),
  cookieOptions: null as Record<string, unknown> | null,
}));

vi.mock("@/server/admin", () => ({ createServiceClient: () => state.service }));
vi.mock("@/server/access", () => ({ getSignedInUser: async () => state.user }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (state.jar.has(name) ? { name, value: state.jar.get(name) } : undefined),
    set: (name: string, value: string, options: Record<string, unknown>) => {
      state.jar.set(name, value);
      state.cookieOptions = options;
    },
  }),
}));

const learner = "00000000-0000-4000-8000-00000000000a";
const admin = "00000000-0000-4000-8000-00000000000b";
const tester = "00000000-0000-4000-8000-00000000000c";
const now = new Date("2026-12-26T16:00:00Z");
const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

let db: PGlite;

function finish(body: unknown = { locale: "zh", campaign: "n2_trial_01" }, headers: Record<string, string> = {}): Promise<Response> {
  return POST(
    new Request("https://gokaku.test/api/diagnostic/finish", {
      method: "POST",
      headers: { host: "gokaku.test", origin: "https://gokaku.test", "x-vercel-forwarded-for": "203.0.113.7", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

async function counted() {
  return (await db.query("select finished_on::text as day, campaign, locale, finishers from public.diagnostic_finish_counts order by 2, 3")).rows;
}

async function linked() {
  return (await db.query("select user_id, finished_on::text as day, campaign, locale from public.account_diagnostics")).rows;
}

beforeAll(async () => {
  db = await createTestDatabase();
  await seedUsers(db, learner, admin, tester);
  await db.query("update public.profiles set role = 'admin' where user_id = $1", [admin]);
  await db.query("update public.profiles set is_test = true where user_id = $1", [tester]);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  vi.useFakeTimers({ now, toFake: ["Date"] });
  await db.exec("truncate public.diagnostic_finish_counts, public.diagnostic_finish_days, public.account_diagnostics");
  await db.exec("grant insert on public.account_diagnostics to service_role");
  state.service = pgliteServiceClient(db);
  state.user = null;
  state.jar.clear();
  state.cookieOptions = null;
  errorLog.mockClear();
});

describe("POST /api/diagnostic/finish", () => {
  it("counts a browser once, by Japan date, and remembers it for 90 days", async () => {
    expect((await finish()).status).toBe(204);
    expect((await finish()).status).toBe(204);
    expect(await counted()).toEqual([{ day: "2026-12-27", campaign: "n2_trial_01", locale: "zh", finishers: 1 }]);
    expect(JSON.parse(state.jar.get(DIAGNOSTIC_FINISH_COOKIE) ?? "")).toEqual({ finished: "2026-12-27", campaign: "n2_trial_01", locale: "zh" });
    expect(state.cookieOptions).toMatchObject({ httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 90 * 24 * 60 * 60 });
    expect(await linked()).toEqual([]);
  });

  it("uses the campaign of the first visit when the person comes back without the tagged link", async () => {
    const first = firstTouch(new URL("https://gokaku.test/vi/jlpt/n2/diagnostic?utm_source=facebook&utm_campaign=n2_trial_01"), null, null, now);
    state.jar.set(ATTRIBUTION_COOKIE, encodeAttribution(first));
    await finish({ locale: "vi", campaign: null });
    expect(await counted()).toEqual([{ day: "2026-12-27", campaign: "n2_trial_01", locale: "vi", finishers: 1 }]);
  });

  it("prefers the tagged link on the page over an older visit", async () => {
    const first = firstTouch(new URL("https://gokaku.test/zh?utm_source=x&utm_campaign=older"), null, null, now);
    state.jar.set(ATTRIBUTION_COOKIE, encodeAttribution(first));
    await finish();
    expect(await counted()).toMatchObject([{ campaign: "n2_trial_01" }]);
  });

  it("refuses other sites and malformed requests without storing anything", async () => {
    expect((await finish(undefined, { origin: "https://evil.test" })).status).toBe(403);
    expect((await finish(undefined, { origin: "null" })).status).toBe(403);
    expect((await finish("{broken")).status).toBe(400);
    expect((await finish({ locale: "xx", campaign: null })).status).toBe(400);
    expect((await finish({ locale: "zh", campaign: "a".repeat(5000) })).status).toBe(400);
    expect(await counted()).toEqual([]);
    expect(state.jar.size).toBe(0);
  });

  it("limits one network that drops its cookie and leaves those requests unmarked", async () => {
    for (let index = 0; index < FINISHES_PER_NETWORK_GROUP + 5; index += 1) {
      state.jar.clear();
      await finish({ locale: "zh", campaign: `made_up_${index}` });
    }
    expect(await counted()).toHaveLength(FINISHES_PER_NETWORK_GROUP);
    expect(state.jar.has(DIAGNOSTIC_FINISH_COOKIE)).toBe(false);
  });

  it("marks a signed-in account at once and does not count it again in another browser", async () => {
    state.user = { id: learner, email: null };
    await finish();
    expect(await linked()).toEqual([{ user_id: learner, day: "2026-12-27", campaign: "n2_trial_01", locale: "zh" }]);
    state.jar.clear();
    await finish({ locale: "vi", campaign: null });
    expect(await counted()).toMatchObject([{ locale: "zh", finishers: 1 }]);
  });

  it("marks the account on a retake when the first try to save it failed", async () => {
    state.user = { id: learner, email: null };
    await db.exec("revoke insert on public.account_diagnostics from service_role");
    expect((await finish()).status).toBe(204);
    expect(await linked()).toEqual([]);
    await db.exec("grant insert on public.account_diagnostics to service_role");
    await finish();
    expect(await linked()).toHaveLength(1);
    expect(await counted()).toMatchObject([{ finishers: 1 }]);
  });

  it.each([admin, tester])("leaves out admin and test accounts (%s)", async (id) => {
    state.user = { id, email: null };
    await finish();
    expect(await counted()).toEqual([]);
    expect(await linked()).toEqual([]);
    expect(state.jar.size).toBe(0);
  });

  it("answers normally and marks nothing when the database is missing or fails", async () => {
    state.service = null;
    expect((await finish()).status).toBe(204);
    state.service = { rpc: async () => ({ data: null, error: { code: "57014" } }) };
    expect((await finish()).status).toBe(204);
    expect(state.jar.size).toBe(0);
    expect(errorLog).toHaveBeenCalledWith("diagnostic finish count failed: 57014");
  });
});
