import { createHmac } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { seedUsers } from "../../../../../tests/db/mockFixtures";
import { createTestDatabase } from "../../../../../tests/db/pglite";
import { pgliteServiceClient } from "../../../../../tests/db/serviceClient";
import { POST } from "./route";

const state = vi.hoisted(() => ({
  service: null as unknown,
  afterTasks: [] as (() => unknown)[],
  captureUserEvent: vi.fn(),
}));

vi.mock("@/server/admin", () => ({ createServiceClient: () => state.service }));
vi.mock("@/server/analytics", () => ({ captureUserEvent: state.captureUserEvent }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => unknown) => state.afterTasks.push(task),
}));

const secret = "whsec_test_secret";
const userId = "00000000-0000-4000-8000-00000000000a";
const created = Date.parse("2027-01-25T00:00:00.000Z") / 1000;
const periodEnd = Date.parse("2027-02-25T00:00:00.000Z") / 1000;
const periodEndIso = new Date(periodEnd * 1000).toISOString();

const fetchMock = vi.fn<typeof fetch>();
const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

let db: PGlite;

type TestEvent = { id: string; type: string; created: number; data: { object: Record<string, unknown> } };

const oneTimeCheckout: TestEvent = {
  id: "evt_one_time",
  type: "checkout.session.completed",
  created,
  data: {
    object: {
      id: "cs_one_time",
      mode: "payment",
      payment_status: "paid",
      customer: "cus_1",
      metadata: { user_id: userId, scope: "exam:jlpt", duration_months: "12" },
    },
  },
};

const subscriptionCheckout: TestEvent = {
  id: "evt_sub_checkout",
  type: "checkout.session.completed",
  created,
  data: {
    object: {
      id: "cs_sub",
      mode: "subscription",
      payment_status: "paid",
      customer: "cus_1",
      subscription: "sub_1",
      metadata: { user_id: userId, scope: "exam:jlpt" },
    },
  },
};

const subscriptionUpdated: TestEvent = {
  id: "evt_sub_updated",
  type: "customer.subscription.updated",
  created,
  data: {
    object: {
      id: "sub_1",
      status: "active",
      customer: "cus_1",
      current_period_end: periodEnd,
      metadata: { user_id: userId, scope: "exam:jlpt" },
    },
  },
};

function deliver(event: TestEvent): Promise<Response> {
  const payload = JSON.stringify(event);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  return POST(
    new Request("https://gokaku.example/api/stripe/webhook", {
      method: "POST",
      headers: { "stripe-signature": `t=${timestamp},v1=${signature}` },
      body: payload,
    }),
  );
}

async function entitlements() {
  const { rows } = await db.query<{ expires_at: Date | null } & Record<string, unknown>>(
    "select user_id, scope, expires_at, stripe_subscription_id, stripe_checkout_session_id from public.entitlements",
  );
  return rows.map((row) => ({ ...row, expires_at: row.expires_at?.toISOString() ?? null }));
}

async function recordedEvents(): Promise<string[]> {
  return (await db.query<{ id: string }>("select id from public.stripe_events order by id")).rows.map((row) => row.id);
}

const restorePrivileges = () =>
  db.exec("grant select, insert, update on public.entitlements, public.stripe_events to service_role");

beforeAll(async () => {
  db = await createTestDatabase();
  await seedUsers(db, userId);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await restorePrivileges();
  await db.exec("truncate public.entitlements, public.stripe_events");
  state.service = pgliteServiceClient(db);
  state.afterTasks.length = 0;
  state.captureUserEvent.mockReset();
  errorLog.mockClear();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => Response.json({ items: { data: [{ current_period_end: periodEnd }] } }));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret);
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fake");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/stripe/webhook", () => {
  it("grants a paid checkout once and reports the resend as a duplicate", async () => {
    const first = await deliver(oneTimeCheckout);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ received: true, outcome: "processed" });
    const second = await deliver(oneTimeCheckout);
    expect(await second.json()).toEqual({ received: true, outcome: "duplicate" });
    expect(await entitlements()).toHaveLength(1);
    expect(state.afterTasks).toHaveLength(1);
  });

  it.each([
    { name: "the processed-event lookup", revoke: "select on public.stripe_events", event: oneTimeCheckout, existing: false },
    { name: "the event record", revoke: "insert on public.stripe_events", event: oneTimeCheckout, existing: false },
    { name: "the checkout entitlement write", revoke: "insert on public.entitlements", event: oneTimeCheckout, existing: false },
    { name: "the subscription checkout lookup", revoke: "select on public.entitlements", event: subscriptionCheckout, existing: true },
    { name: "the subscription checkout update", revoke: "update on public.entitlements", event: subscriptionCheckout, existing: true },
    { name: "the subscription lookup", revoke: "select on public.entitlements", event: subscriptionUpdated, existing: true },
    { name: "the subscription update", revoke: "update on public.entitlements", event: subscriptionUpdated, existing: true },
    { name: "the subscription insert", revoke: "insert on public.entitlements", event: subscriptionUpdated, existing: false },
  ])("answers 500 when $name fails, then succeeds on the Stripe retry", async ({ revoke, event, existing }) => {
    if (existing) {
      await db.query(
        "insert into public.entitlements (user_id, scope, expires_at, stripe_subscription_id) values ($1, 'exam:jlpt', '2027-01-01T00:00:00Z', 'sub_1')",
        [userId],
      );
    }
    await db.exec(`revoke ${revoke} from service_role`);

    const failed = await deliver(event);
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: "processing_failed" });
    expect(await recordedEvents()).toEqual([]);
    expect(state.afterTasks).toHaveLength(0);
    expect(errorLog.mock.calls).toEqual([[`stripe webhook failed: ${event.id} ${event.type}`]]);

    await restorePrivileges();
    const retried = await deliver(event);
    expect(retried.status).toBe(200);
    expect(await retried.json()).toEqual({ received: true, outcome: "processed" });
    expect(await recordedEvents()).toEqual([event.id]);
    expect(await entitlements()).toEqual([
      expect.objectContaining({
        user_id: userId,
        scope: "exam:jlpt",
        expires_at: event === oneTimeCheckout ? "2028-01-25T00:00:00.000Z" : periodEndIso,
      }),
    ]);
  });

  it("answers 500 without granting access when the Stripe subscription lookup fails, then grants on retry", async () => {
    fetchMock.mockImplementationOnce(async () => new Response(null, { status: 500 }));
    expect((await deliver(subscriptionCheckout)).status).toBe(500);
    expect(await entitlements()).toEqual([]);
    expect(await recordedEvents()).toEqual([]);

    expect((await deliver(subscriptionCheckout)).status).toBe(200);
    expect(await entitlements()).toEqual([expect.objectContaining({ expires_at: periodEndIso, stripe_subscription_id: "sub_1" })]);
  });

  it("answers 500 when the Stripe subscription lookup cannot connect", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect((await deliver(subscriptionCheckout)).status).toBe(500);
    expect(await entitlements()).toEqual([]);
    expect(await recordedEvents()).toEqual([]);
  });

  it("rejects an invalid signature before touching the store", async () => {
    const response = await POST(
      new Request("https://gokaku.example/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "t=1700000000,v1=deadbeef" },
        body: JSON.stringify(oneTimeCheckout),
      }),
    );
    expect(response.status).toBe(400);
    expect(await recordedEvents()).toEqual([]);
  });
});
