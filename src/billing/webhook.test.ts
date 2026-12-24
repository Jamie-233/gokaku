import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyStripeSignature } from "./stripe";
import {
  processStripeEvent,
  purchaseAnalytics,
  type CheckoutEntitlementUpdate,
  type StripeEvent,
  type StripeWebhookStore,
  type SubscriptionEntitlementUpdate,
} from "./webhook";

function sign(payload: string, secret: string, timestamp: number): string {
  const sig = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  return `t=${timestamp},v1=${sig}`;
}

function createMemoryStore(periodEnd: string | null = "2027-01-05T00:00:00.000Z") {
  const processed = new Set<string>();
  const checkouts: CheckoutEntitlementUpdate[] = [];
  const subscriptions: SubscriptionEntitlementUpdate[] = [];

  const store: StripeWebhookStore = {
    async hasProcessedEvent(eventId) {
      return processed.has(eventId);
    },
    async recordEvent(eventId) {
      processed.add(eventId);
    },
    async upsertCheckoutEntitlement(input) {
      checkouts.push(input);
    },
    async upsertSubscriptionEntitlement(input) {
      subscriptions.push(input);
    },
    async fetchSubscriptionPeriodEnd() {
      return periodEnd;
    },
  };

  return { store, processed, checkouts, subscriptions };
}

describe("verifyStripeSignature", () => {
  const secret = "whsec_test_secret";
  const payload = JSON.stringify({ id: "evt_1" });
  const now = 1_700_000_000;

  it("accepts a valid recent signature", () => {
    const header = sign(payload, secret, now - 30);
    expect(verifyStripeSignature(payload, header, secret, now)).toBe(true);
  });

  it("rejects tampered payloads, wrong secrets and stale timestamps", () => {
    const header = sign(payload, secret, now);
    expect(verifyStripeSignature(`${payload} `, header, secret, now)).toBe(false);
    expect(verifyStripeSignature(payload, header, "whsec_other", now)).toBe(false);
    expect(verifyStripeSignature(payload, sign(payload, secret, now - 400), secret, now)).toBe(false);
    expect(verifyStripeSignature(payload, null, secret, now)).toBe(false);
  });
});

describe("processStripeEvent", () => {
  it("grants a permanent entitlement for a one-time lifetime checkout and ignores duplicates", async () => {
    const { store, checkouts } = createMemoryStore();
    const event: StripeEvent = {
      id: "evt_life_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_1",
          mode: "payment",
          payment_status: "paid",
          customer: "cus_123",
          metadata: { user_id: "user-1", scope: "all" },
        },
      },
    };

    expect(await processStripeEvent(event, store)).toBe("processed");
    expect(await processStripeEvent(event, store)).toBe("duplicate");
    expect(checkouts).toEqual([
      {
        userId: "user-1",
        scope: "all",
        expiresAt: null,
        stripeCustomerId: "cus_123",
        stripeSubscriptionId: null,
        stripeCheckoutSessionId: "cs_test_1",
      },
    ]);
  });

  it("grants a fixed-term entitlement for one-time exam-cycle or duration_months checkouts", async () => {
    const { store, checkouts } = createMemoryStore();
    const now = new Date("2027-01-25T00:00:00.000Z");

    await processStripeEvent(
      {
        id: "evt_cycle_1",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_cycle_1",
            mode: "payment",
            payment_status: "paid",
            customer: "cus_c1",
            metadata: { user_id: "user-c1", scope: "exam:jlpt", expires_at: "2027-07-31T14:59:59.000Z" },
          },
        },
      },
      store,
      now,
    );

    await processStripeEvent(
      {
        id: "evt_dur_1",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_dur_1",
            mode: "payment",
            payment_status: "paid",
            customer: "cus_d1",
            metadata: { user_id: "user-d1", scope: "exam:jlpt", duration_months: "12" },
          },
        },
      },
      store,
      now,
    );

    expect(checkouts).toEqual([
      {
        userId: "user-c1",
        scope: "exam:jlpt",
        expiresAt: "2027-07-31T14:59:59.000Z",
        stripeCustomerId: "cus_c1",
        stripeSubscriptionId: null,
        stripeCheckoutSessionId: "cs_cycle_1",
      },
      {
        userId: "user-d1",
        scope: "exam:jlpt",
        expiresAt: "2028-01-25T00:00:00.000Z",
        stripeCustomerId: "cus_d1",
        stripeSubscriptionId: null,
        stripeCheckoutSessionId: "cs_dur_1",
      },
    ]);
  });

  it("grants a time-bounded entitlement for a subscription checkout", async () => {
    const { store, checkouts } = createMemoryStore("2027-01-10T00:00:00.000Z");
    const event: StripeEvent = {
      id: "evt_sub_checkout",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_sub_1",
          mode: "subscription",
          payment_status: "paid",
          customer: "cus_sub",
          subscription: "sub_123",
          client_reference_id: "user-2",
          metadata: { scope: "all" },
        },
      },
    };

    expect(await processStripeEvent(event, store)).toBe("processed");
    expect(checkouts[0]).toEqual({
      userId: "user-2",
      scope: "all",
      expiresAt: "2027-01-10T00:00:00.000Z",
      stripeCustomerId: "cus_sub",
      stripeSubscriptionId: "sub_123",
      stripeCheckoutSessionId: "cs_sub_1",
    });
  });

  it("ignores unpaid checkout sessions and invalid scopes", async () => {
    const { store, checkouts } = createMemoryStore();
    expect(
      await processStripeEvent(
        {
          id: "evt_unpaid",
          type: "checkout.session.completed",
          data: { object: { id: "cs_2", mode: "payment", payment_status: "unpaid", metadata: { user_id: "u", scope: "all" } } },
        },
        store,
      ),
    ).toBe("ignored");
    expect(
      await processStripeEvent(
        {
          id: "evt_bad_scope",
          type: "checkout.session.completed",
          data: { object: { id: "cs_3", mode: "payment", payment_status: "paid", metadata: { user_id: "u", scope: "invalid" } } },
        },
        store,
      ),
    ).toBe("ignored");
    expect(checkouts).toHaveLength(0);
  });

  it("updates expiration on subscription updates and revokes on deletion", async () => {
    const { store, subscriptions } = createMemoryStore();
    const now = new Date("2026-12-05T12:00:00.000Z");

    await processStripeEvent(
      {
        id: "evt_sub_update",
        type: "customer.subscription.updated",
        data: {
          object: {
            id: "sub_123",
            status: "active",
            customer: "cus_sub",
            current_period_end: 1_800_000_000,
            metadata: { user_id: "user-2", scope: "all" },
          },
        },
      },
      store,
      now,
    );

    await processStripeEvent(
      {
        id: "evt_sub_delete",
        type: "customer.subscription.deleted",
        data: {
          object: {
            id: "sub_123",
            status: "canceled",
            customer: "cus_sub",
            ended_at: 1_796_472_000,
          },
        },
      },
      store,
      now,
    );

    expect(subscriptions).toEqual([
      {
        userId: "user-2",
        scope: "all",
        expiresAt: new Date(1_800_000_000 * 1000).toISOString(),
        stripeCustomerId: "cus_sub",
        stripeSubscriptionId: "sub_123",
      },
      {
        userId: null,
        scope: null,
        expiresAt: new Date(1_796_472_000 * 1000).toISOString(),
        stripeCustomerId: "cus_sub",
        stripeSubscriptionId: "sub_123",
      },
    ]);
  });

  it("extends expiration on invoice.paid renewals", async () => {
    const { store, subscriptions } = createMemoryStore();
    const outcome = await processStripeEvent(
      {
        id: "evt_inv_1",
        type: "invoice.paid",
        data: {
          object: {
            subscription: "sub_999",
            customer: "cus_999",
            lines: { data: [{ period: { end: 1_810_000_000 } }] },
          },
        },
      },
      store,
    );
    expect(outcome).toBe("processed");
    expect(subscriptions[0]).toEqual({
      userId: null,
      scope: null,
      expiresAt: new Date(1_810_000_000 * 1000).toISOString(),
      stripeCustomerId: "cus_999",
      stripeSubscriptionId: "sub_999",
    });
  });
});

describe("purchaseAnalytics", () => {
  const completed = (object: Record<string, unknown>) => ({ id: "evt_1", type: "checkout.session.completed", data: { object } });

  it("describes a paid checkout with its acquisition source", () => {
    expect(
      purchaseAnalytics(
        completed({
          payment_status: "paid",
          mode: "subscription",
          currency: "usd",
          amount_total: 799,
          client_reference_id: "user-1",
          metadata: { user_id: "user-1", scope: "exam:jlpt", source: "x", medium: "social" },
        }),
      ),
    ).toEqual({
      userId: "user-1",
      properties: { exam: "jlpt", scope: "exam:jlpt", mode: "subscription", currency: "usd", amount_minor: 799, source: "x", medium: "social", campaign: null, country: null },
    });
  });

  it("ignores unpaid sessions and other events", () => {
    expect(purchaseAnalytics(completed({ payment_status: "unpaid", metadata: { user_id: "user-1" } }))).toBeNull();
    expect(purchaseAnalytics({ id: "evt_2", type: "invoice.paid", data: { object: {} } })).toBeNull();
    expect(purchaseAnalytics(completed({ payment_status: "paid" }))).toBeNull();
  });

  it("marks checkouts without a recorded source as unknown", () => {
    expect(purchaseAnalytics(completed({ payment_status: "paid", metadata: { user_id: "user-1" } }))?.properties.source).toBe("unknown");
  });
});
