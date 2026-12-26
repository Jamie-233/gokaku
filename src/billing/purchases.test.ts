import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { seedUsers } from "../../tests/db/mockFixtures";
import { createTestDatabase } from "../../tests/db/pglite";
import { pgliteServiceClient } from "../../tests/db/serviceClient";
import { recordPayment } from "./purchases";
import type { StripeEvent } from "./webhook";

const state = vi.hoisted(() => ({ service: null as unknown }));

vi.mock("@/server/admin", () => ({ createServiceClient: () => state.service }));

const buyer = "00000000-0000-4000-8000-00000000000a";
const paidAt = Date.parse("2026-12-27T03:00:00Z") / 1000;

let db: PGlite;

function checkout(session: Record<string, unknown> = {}, type = "checkout.session.completed"): StripeEvent {
  return {
    id: "evt_paid",
    type,
    created: paidAt,
    data: {
      object: {
        id: "cs_1",
        mode: "payment",
        payment_status: "paid",
        amount_total: 1900,
        payment_intent: "pi_1",
        customer: "cus_1",
        metadata: { user_id: buyer, scope: "exam:jlpt" },
        ...session,
      },
    },
  };
}

function refund(charge: Record<string, unknown> = {}): StripeEvent {
  return {
    id: "evt_refund",
    type: "charge.refunded",
    created: paidAt + 3600,
    data: { object: { id: "ch_1", refunded: true, payment_intent: "pi_1", customer: "cus_1", created: paidAt - 60, ...charge } },
  };
}

async function seedSubscription(
  sessionId: string,
  subscriptionId: string,
  options: { created?: number; customer?: string; includeCustomerOnEntitlement?: boolean } = {},
): Promise<void> {
  const customer = options.customer ?? "cus_1";
  await recordPayment({
    ...checkout({ id: sessionId, mode: "subscription", payment_intent: null, customer }),
    ...(options.created === undefined ? {} : { created: options.created }),
  });
  await db.query(
    "insert into public.entitlements (user_id, scope, stripe_customer_id, stripe_checkout_session_id, stripe_subscription_id) values ($1, $2, $3, $4, $5)",
    [buyer, "exam:jlpt", options.includeCustomerOnEntitlement ? customer : null, sessionId, subscriptionId],
  );
}

async function purchases() {
  return (
    await db.query("select stripe_checkout_session_id as id, user_id, amount_minor, refunded_at is not null as refunded from public.purchases order by 1")
  ).rows;
}

beforeAll(async () => {
  db = await createTestDatabase();
  await seedUsers(db, buyer);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.exec("truncate public.purchases, public.stripe_events, public.entitlements");
  state.service = pgliteServiceClient(db);
});

describe("recordPayment", () => {
  it("stores the amount of a paid checkout once", async () => {
    await recordPayment(checkout());
    await recordPayment(checkout());
    expect(await purchases()).toEqual([{ id: "cs_1", user_id: buyer, amount_minor: 1900, refunded: false }]);
  });

  it("keeps free promo-code orders at zero", async () => {
    await recordPayment(checkout({ payment_status: "no_payment_required", amount_total: 0, payment_intent: null }));
    expect(await purchases()).toMatchObject([{ amount_minor: 0 }]);
  });

  it("ignores checkouts that are not paid yet, unrelated events and partial refunds", async () => {
    await recordPayment(checkout({ payment_status: "unpaid" }));
    await recordPayment(checkout({}, "customer.subscription.updated"));
    await recordPayment(refund({ refunded: false }));
    expect(await purchases()).toEqual([]);
    await recordPayment(checkout());
    expect(await purchases()).toMatchObject([{ refunded: false }]);
  });

  it("marks a full refund of a one-time pass", async () => {
    await recordPayment(checkout());
    await recordPayment(checkout({ id: "cs_2", payment_intent: "pi_2" }));
    await recordPayment(refund());
    expect(await purchases()).toMatchObject([
      { id: "cs_1", refunded: true },
      { id: "cs_2", refunded: false },
    ]);
  });

  it("keeps a full refund when its event arrives before the paid checkout without marking other orders", async () => {
    await seedSubscription("cs_subscription", "sub_1");
    await recordPayment(checkout({ id: "cs_other", payment_intent: "pi_other" }));
    await recordPayment(refund());
    await recordPayment(checkout());
    await recordPayment(checkout());
    await recordPayment(refund());
    expect(await purchases()).toMatchObject([
      { id: "cs_1", refunded: true },
      { id: "cs_other", refunded: false },
      { id: "cs_subscription", refunded: false },
    ]);
  });

  it("matches the first legacy subscription invoice in the charge window, but not a later renewal", async () => {
    await seedSubscription("cs_1", "sub_1");
    await recordPayment(checkout({ id: "cs_free", payment_status: "no_payment_required", amount_total: 0, payment_intent: null }));
    await recordPayment(refund({ invoice: "in_renewal", payment_intent: "pi_renewal", created: paidAt + 31 * 24 * 60 * 60 }));
    expect(await purchases()).toMatchObject([{ refunded: false }, { refunded: false }]);
    await recordPayment(refund({ invoice: "in_initial", payment_intent: "pi_invoice" }));
    expect(await purchases()).toMatchObject([{ refunded: true }, { refunded: false }]);
  });

  it("reconciles a full refund and checkout delivered concurrently", async () => {
    await Promise.all([recordPayment(checkout()), recordPayment(refund())]);
    expect(await purchases()).toMatchObject([{ id: "cs_1", refunded: true }]);
  });

  it("does not guess which subscription purchase owns an ambiguous legacy invoice refund", async () => {
    await seedSubscription("cs_1", "sub_1");
    await seedSubscription("cs_2", "sub_2");
    await recordPayment(refund({ invoice: "in_initial", payment_intent: "pi_invoice" }));
    expect(await purchases()).toMatchObject([{ refunded: false }, { refunded: false }]);
  });

  it("does not attribute an older subscription renewal refund to a newer subscription of the same customer", async () => {
    await seedSubscription("cs_old", "sub_old", { created: paidAt - 30 * 24 * 60 * 60 });
    await seedSubscription("cs_new", "sub_new", { created: paidAt });
    await recordPayment(refund({ invoice: "in_old_renewal", payment_intent: "pi_old_renewal", created: paidAt - 60 }));
    expect(await purchases()).toMatchObject([
      { id: "cs_new", refunded: false },
      { id: "cs_old", refunded: false },
    ]);
  });

  it("does not attribute a legacy invoice refund when the customer has another subscription entitlement", async () => {
    await seedSubscription("cs_1", "sub_1", { includeCustomerOnEntitlement: true });
    await db.query(
      "insert into public.entitlements (user_id, scope, stripe_customer_id, stripe_subscription_id) values ($1, $2, $3, $4)",
      [buyer, "exam:toeic", "cus_1", "sub_2"],
    );
    await recordPayment(refund({ invoice: "in_sub_2", payment_intent: "pi_sub_2" }));
    expect(await purchases()).toMatchObject([{ id: "cs_1", refunded: false }]);
  });

  it("does not attribute a legacy invoice refund when another subscription purchase has no entitlement yet", async () => {
    await seedSubscription("cs_1", "sub_1");
    await recordPayment(checkout({ id: "cs_2", mode: "subscription", payment_intent: null }));
    await recordPayment(refund({ invoice: "in_sub_2", payment_intent: "pi_sub_2" }));
    expect(await purchases()).toMatchObject([
      { id: "cs_1", refunded: false },
      { id: "cs_2", refunded: false },
    ]);
  });

  it("does not attribute a legacy invoice refund whose charge amount disagrees with the purchase", async () => {
    await seedSubscription("cs_1", "sub_1");
    await recordPayment(refund({ invoice: "in_other", payment_intent: "pi_other", amount: 799 }));
    expect(await purchases()).toMatchObject([{ id: "cs_1", refunded: false }]);
  });

  it("never stores customer identifiers or timestamps in stripe_events for legacy refunds", async () => {
    await recordPayment(refund({ invoice: "in_initial", payment_intent: "pi_initial" }));
    const events = (await db.query("select id, type from public.stripe_events order by id")).rows;
    expect(events).toEqual([{ id: "refund:pi_initial", type: "charge.refunded" }]);
  });

  it("propagates database errors and unavailable service clients to the webhook", async () => {
    await expect(recordPayment(checkout({
      metadata: { user_id: "00000000-0000-4000-8000-0000000000ff", scope: "exam:jlpt" },
    }))).rejects.toThrow("payment record failed: 23503");
    state.service = null;
    await expect(recordPayment(checkout())).rejects.toThrow("payment record unavailable");
  });
});
