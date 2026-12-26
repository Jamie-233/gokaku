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
      amount_total: 1900,
      payment_intent: "pi_one_time",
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

const paidAt = Date.parse("2027-01-28T03:00:00.000Z") / 1000;
const endedAt = Date.parse("2027-01-26T00:00:00.000Z") / 1000;
const endedAtIso = new Date(endedAt * 1000).toISOString();

const delayedCheckout: TestEvent = {
  ...oneTimeCheckout,
  id: "evt_delayed_completed",
  data: { object: { ...oneTimeCheckout.data.object, payment_status: "unpaid" } },
};

const delayedCheckoutPaid: TestEvent = {
  ...oneTimeCheckout,
  id: "evt_delayed_paid",
  type: "checkout.session.async_payment_succeeded",
  created: paidAt,
};

const delayedCheckoutFailed: TestEvent = {
  ...delayedCheckout,
  id: "evt_delayed_failed",
  type: "checkout.session.async_payment_failed",
  created: paidAt,
};

const subscriptionDeleted: TestEvent = {
  id: "evt_sub_deleted",
  type: "customer.subscription.deleted",
  created: endedAt,
  data: { object: { id: "sub_1", status: "canceled", customer: "cus_1", ended_at: endedAt, metadata: { user_id: userId, scope: "exam:jlpt" } } },
};

const prorationEnd = Date.parse("2027-02-01T00:00:00.000Z") / 1000;
const prorationFirstLines = { data: [{ period: { end: prorationEnd } }, { period: { end: periodEnd } }] };

const legacyInvoicePaid: TestEvent = {
  id: "evt_invoice_legacy",
  type: "invoice.paid",
  created,
  data: { object: { id: "in_1", customer: "cus_1", subscription: "sub_1", lines: prorationFirstLines } },
};

const parentInvoicePaid: TestEvent = {
  id: "evt_invoice_parent",
  type: "invoice.paid",
  created,
  data: {
    object: {
      id: "in_1",
      customer: "cus_1",
      parent: { type: "subscription_details", subscription_details: { subscription: "sub_1" } },
      lines: prorationFirstLines,
    },
  },
};

const canceledSubscription = async () =>
  Response.json({ status: "canceled", ended_at: endedAt, items: { data: [{ current_period_end: periodEnd }] } });

const grantSubscriptionUntil = (expiresAt: string) =>
  db.query(
    "insert into public.entitlements (user_id, scope, expires_at, stripe_subscription_id) values ($1, 'exam:jlpt', $2, 'sub_1')",
    [userId, expiresAt],
  );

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
  const { rows } = await db.query<{
    user_id: string;
    scope: string;
    expires_at: Date | null;
    stripe_subscription_id: string | null;
    stripe_checkout_session_id: string | null;
  }>(
    "select user_id, scope, expires_at, stripe_subscription_id, stripe_checkout_session_id from public.entitlements",
  );
  return rows.map((row) => ({ ...row, expires_at: row.expires_at?.toISOString() ?? null }));
}

async function recordedEvents(): Promise<string[]> {
  return (await db.query<{ id: string }>("select id from public.stripe_events order by id")).rows.map((row) => row.id);
}

const restorePrivileges = () =>
  db.exec("grant select, insert, update on public.entitlements, public.stripe_events, public.purchases to service_role");

beforeAll(async () => {
  db = await createTestDatabase();
  await seedUsers(db, userId);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await restorePrivileges();
  await db.exec("truncate public.entitlements, public.stripe_events, public.purchases");
  state.service = pgliteServiceClient(db);
  state.afterTasks.length = 0;
  state.captureUserEvent.mockReset();
  errorLog.mockClear();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => Response.json({ status: "active", items: { data: [{ current_period_end: periodEnd }] } }));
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
    await Promise.all(state.afterTasks.map((task) => task()));
    expect(state.captureUserEvent).toHaveBeenCalledTimes(1);
  });

  it("counts a concurrent resend of the same event only once", async () => {
    const responses = await Promise.all([deliver(oneTimeCheckout), deliver(oneTimeCheckout)]);
    expect(await Promise.all(responses.map((response) => response.json()))).toEqual(expect.arrayContaining([
      { received: true, outcome: "processed" },
      { received: true, outcome: "duplicate" },
    ]));
    expect(await recordedEvents()).toEqual([oneTimeCheckout.id]);
    await Promise.all(state.afterTasks.map((task) => task()));
    expect(state.captureUserEvent).toHaveBeenCalledTimes(1);
    expect(await entitlements()).toHaveLength(1);
    expect((await db.query("select stripe_checkout_session_id from public.purchases")).rows).toEqual([
      { stripe_checkout_session_id: "cs_one_time" },
    ]);
  });

  it.each([
    { name: "the processed-event lookup", revoke: "select on public.stripe_events", event: subscriptionCheckout, existing: false },
    { name: "the refund lookup for a paid checkout", revoke: "select on public.stripe_events", event: oneTimeCheckout, existing: false },
    { name: "the event record", revoke: "insert on public.stripe_events", event: oneTimeCheckout, existing: false },
    { name: "the checkout entitlement write", revoke: "insert on public.entitlements", event: oneTimeCheckout, existing: false },
    { name: "the purchase ledger write", revoke: "insert on public.purchases", event: oneTimeCheckout, existing: false },
    { name: "the subscription checkout lookup", revoke: "select on public.entitlements", event: subscriptionCheckout, existing: true },
    { name: "the subscription checkout update", revoke: "update on public.entitlements", event: subscriptionCheckout, existing: true },
    { name: "the subscription lookup", revoke: "select on public.entitlements", event: subscriptionUpdated, existing: true },
    { name: "the subscription update", revoke: "update on public.entitlements", event: subscriptionUpdated, existing: true },
    { name: "the subscription insert", revoke: "insert on public.entitlements", event: subscriptionUpdated, existing: false },
  ])("answers 500 when $name fails, then succeeds on the Stripe retry", async ({ revoke, event, existing }) => {
    if (existing) {
      await grantSubscriptionUntil("2027-01-01T00:00:00Z");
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

  it("retries a failed refund write without changing access", async () => {
    const refund: TestEvent = {
      id: "evt_refund",
      type: "charge.refunded",
      created: endedAt,
      data: { object: { refunded: true, payment_intent: "pi_one_time", customer: "cus_1", created } },
    };
    expect((await deliver(oneTimeCheckout)).status).toBe(200);
    const granted = await entitlements();
    await db.exec("revoke update on public.purchases from service_role");
    expect((await deliver(refund)).status).toBe(500);
    expect(await recordedEvents()).not.toContain(refund.id);
    expect(await entitlements()).toEqual(granted);

    await restorePrivileges();
    expect((await deliver(refund)).status).toBe(200);
    expect(await (await deliver(refund)).json()).toEqual({ received: true, outcome: "duplicate" });
    expect((await db.query("select refunded_at from public.purchases")).rows).toEqual([{ refunded_at: new Date(endedAtIso) }]);
    expect(await entitlements()).toEqual(granted);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("links an acknowledged refund to the later fixed-expiry checkout for the same payment intent", async () => {
    const refund: TestEvent = {
      id: "evt_refund_before_checkout",
      type: "charge.refunded",
      created: endedAt,
      data: { object: { refunded: true, payment_intent: "pi_one_time", customer: "cus_1", created } },
    };
    const cycleCheckout: TestEvent = {
      ...oneTimeCheckout,
      data: { object: {
        ...oneTimeCheckout.data.object,
        metadata: { user_id: userId, scope: "exam:jlpt", expires_at: "2027-07-31T14:59:59.000Z" },
      } },
    };
    expect((await deliver(refund)).status).toBe(200);
    expect((await deliver(cycleCheckout)).status).toBe(200);
    expect(await (await deliver(refund)).json()).toEqual({ received: true, outcome: "duplicate" });
    expect((await db.query("select refunded_at from public.purchases")).rows).toEqual([{ refunded_at: new Date(endedAtIso) }]);
    expect(await entitlements()).toMatchObject([{
      user_id: userId,
      scope: "exam:jlpt",
      expires_at: "2027-07-31T14:59:59.000Z",
    }]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not guess a legacy subscription refund that arrived before checkout or pollute stripe_events", async () => {
    const legacySubscriptionCheckout = {
      ...subscriptionCheckout,
      data: { object: { ...subscriptionCheckout.data.object, amount_total: 1900 } },
    };
    const refund: TestEvent = {
      id: "evt_legacy_refund_before_checkout",
      type: "charge.refunded",
      created: endedAt,
      data: { object: { id: "ch_sub_initial", refunded: true, payment_intent: "pi_sub_initial", invoice: "in_initial", customer: "cus_1", created } },
    };
    expect((await deliver(refund)).status).toBe(200);
    expect((await deliver(legacySubscriptionCheckout)).status).toBe(200);
    expect((await db.query("select stripe_checkout_session_id, refunded_at from public.purchases")).rows).toEqual([
      { stripe_checkout_session_id: "cs_sub", refunded_at: null },
    ]);
    expect((await db.query("select id, type from public.stripe_events order by id")).rows).toEqual([
      { id: "evt_legacy_refund_before_checkout", type: "charge.refunded" },
      { id: "evt_sub_checkout", type: "checkout.session.completed" },
      { id: "refund:pi_sub_initial", type: "charge.refunded" },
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

  it("grants a delayed payment from the moment it succeeds and counts the purchase once", async () => {
    expect(await (await deliver(delayedCheckout)).json()).toEqual({ received: true, outcome: "ignored" });
    expect(await entitlements()).toEqual([]);
    expect(state.afterTasks).toHaveLength(0);

    expect(await (await deliver(delayedCheckoutPaid)).json()).toEqual({ received: true, outcome: "processed" });
    expect(await (await deliver(delayedCheckoutPaid)).json()).toEqual({ received: true, outcome: "duplicate" });
    expect(await entitlements()).toEqual([
      expect.objectContaining({
        user_id: userId,
        scope: "exam:jlpt",
        expires_at: "2028-01-28T03:00:00.000Z",
        stripe_checkout_session_id: "cs_one_time",
      }),
    ]);

    await Promise.all(state.afterTasks.map((task) => task()));
    expect(state.captureUserEvent).toHaveBeenCalledTimes(1);
    expect(state.captureUserEvent).toHaveBeenCalledWith("purchase_completed", userId, expect.objectContaining({ scope: "exam:jlpt" }));
  });

  it("grants and counts nothing when a delayed payment fails", async () => {
    await deliver(delayedCheckout);
    expect(await (await deliver(delayedCheckoutFailed)).json()).toEqual({ received: true, outcome: "ignored" });
    expect(await entitlements()).toEqual([]);
    expect(state.afterTasks).toHaveLength(0);
  });

  it("keeps access when the event record fails after the entitlement was written", async () => {
    await db.exec("revoke insert on public.stripe_events from service_role");
    expect((await deliver(oneTimeCheckout)).status).toBe(500);
    const granted = await entitlements();
    expect(granted).toEqual([expect.objectContaining({ expires_at: "2028-01-25T00:00:00.000Z", stripe_checkout_session_id: "cs_one_time" })]);

    await restorePrivileges();
    expect((await deliver(oneTimeCheckout)).status).toBe(200);
    expect(await entitlements()).toEqual(granted);
  });

  it("does not restore access that was ended when an event for the same checkout arrives later", async () => {
    await deliver(oneTimeCheckout);
    await db.query("update public.entitlements set expires_at = $1", [endedAtIso]);
    await db.exec("truncate public.stripe_events");
    for (const event of [oneTimeCheckout, delayedCheckoutPaid]) {
      expect(await (await deliver(event)).json()).toEqual({ received: true, outcome: "processed" });
    }
    expect(await entitlements()).toEqual([expect.objectContaining({ expires_at: endedAtIso })]);
  });

  it("keeps the end of a delayed payment when its event is processed again later", async () => {
    await deliver(delayedCheckoutPaid);
    const granted = await entitlements();
    await deliver({ ...delayedCheckoutPaid, id: "evt_delayed_paid_again", created: paidAt + 86_400 });
    expect(await entitlements()).toEqual(granted);
  });

  it("grants both of two checkouts paid at the same moment", async () => {
    const second = { ...oneTimeCheckout, id: "evt_second", data: { object: { ...oneTimeCheckout.data.object, id: "cs_second", payment_intent: "pi_second" } } };
    const responses = await Promise.all([deliver(oneTimeCheckout), deliver(second), deliver(oneTimeCheckout)]);
    expect(responses.map((response) => response.status)).toEqual([200, 200, 200]);
    expect((await entitlements()).map((row) => row.stripe_checkout_session_id).sort()).toEqual(["cs_one_time", "cs_second"]);
  });

  it("still moves the end of a subscription when its checkout is processed again", async () => {
    await deliver(subscriptionCheckout);
    const renewedEnd = periodEnd + 28 * 86_400;
    fetchMock.mockImplementation(async () => Response.json({ status: "active", items: { data: [{ current_period_end: renewedEnd }] } }));
    await deliver({ ...subscriptionCheckout, id: "evt_sub_checkout_again" });
    expect(await entitlements()).toEqual([
      expect.objectContaining({ expires_at: new Date(renewedEnd * 1000).toISOString(), stripe_checkout_session_id: "cs_sub" }),
    ]);
  });

  it.each([
    { shape: "invoice.subscription", event: legacyInvoicePaid },
    { shape: "invoice.parent.subscription_details.subscription", event: parentInvoicePaid },
  ])("renews to the current subscription period from $shape when the first line is a proration", async ({ event }) => {
    await grantSubscriptionUntil("2027-01-25T00:00:00Z");
    expect(await (await deliver(event)).json()).toEqual({ received: true, outcome: "processed" });
    expect(await entitlements()).toEqual([expect.objectContaining({ expires_at: periodEndIso })]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["https://api.stripe.com/v1/subscriptions/sub_1"]);
  });

  it.each([
    { name: "the lookup fails", reply: () => new Response(null, { status: 500 }) },
    { name: "the subscription carries no period end", reply: () => Response.json({ status: "active", items: { data: [] } }) },
  ])("answers 500 for a renewal when $name, then renews on retry", async ({ reply }) => {
    await grantSubscriptionUntil("2027-01-25T00:00:00Z");
    const renewal = { ...legacyInvoicePaid, data: { object: { ...legacyInvoicePaid.data.object, lines: { data: [] } } } };
    fetchMock.mockImplementationOnce(async () => reply());
    expect((await deliver(renewal)).status).toBe(500);
    expect(await recordedEvents()).toEqual([]);

    expect((await deliver(renewal)).status).toBe(200);
    expect(await entitlements()).toEqual([expect.objectContaining({ expires_at: periodEndIso })]);
  });

  it.each([
    { name: "an active update", event: subscriptionUpdated },
    { name: "a paid checkout", event: subscriptionCheckout },
    { name: "a paid invoice", event: legacyInvoicePaid },
  ])("keeps access revoked when $name arrives after the subscription was deleted", async ({ event }) => {
    await grantSubscriptionUntil(periodEndIso);
    fetchMock.mockImplementation(canceledSubscription);
    await deliver(subscriptionDeleted);
    expect((await deliver(event)).status).toBe(200);
    expect(await entitlements()).toEqual([expect.objectContaining({ expires_at: endedAtIso })]);
  });

  it("keeps access when an older past_due update arrives after the subscription recovered", async () => {
    await grantSubscriptionUntil(periodEndIso);
    const pastDue = { ...subscriptionUpdated, data: { object: { ...subscriptionUpdated.data.object, status: "past_due" } } };
    expect((await deliver(pastDue)).status).toBe(200);
    expect(await entitlements()).toEqual([expect.objectContaining({ expires_at: periodEndIso })]);
  });

  it.each([
    { name: "grants an active subscription", status: "active", expected: periodEndIso },
    { name: "ends an unpaid subscription", status: "past_due", expected: new Date(created * 1000).toISOString() },
  ])("$name from the event when the Stripe key may not read subscriptions", async ({ status, expected }) => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 403 }));
    const event = {
      ...subscriptionUpdated,
      data: { object: { ...subscriptionUpdated.data.object, status } },
    };
    expect((await deliver(event)).status).toBe(200);
    expect(await entitlements()).toMatchObject([{ stripe_subscription_id: "sub_1", expires_at: expected }]);
  });

  it("answers 500 for a subscription checkout when the Stripe key may not read subscriptions", async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 403 }));
    expect((await deliver(subscriptionCheckout)).status).toBe(500);
    expect(await entitlements()).toEqual([]);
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
