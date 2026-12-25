import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { seedUsers } from "../../tests/db/mockFixtures";
import { createTestDatabase } from "../../tests/db/pglite";
import { pgliteServiceClient } from "../../tests/db/serviceClient";
import { recordPayment } from "./purchases";
import type { StripeEvent } from "./webhook";

const state = vi.hoisted(() => ({ service: null as unknown, afterTasks: [] as (() => unknown)[] }));

vi.mock("@/server/admin", () => ({ createServiceClient: () => state.service }));
vi.mock("next/server", () => ({ after: (task: () => unknown) => state.afterTasks.push(task) }));

const buyer = "00000000-0000-4000-8000-00000000000a";
const paidAt = Date.parse("2026-12-27T03:00:00Z") / 1000;
const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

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

async function deliver(event: StripeEvent): Promise<void> {
  recordPayment(event);
  for (const task of state.afterTasks.splice(0)) await task();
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
  await db.exec("truncate public.purchases");
  state.service = pgliteServiceClient(db);
  state.afterTasks.length = 0;
  errorLog.mockClear();
});

describe("recordPayment", () => {
  it("stores the amount of a paid checkout once", async () => {
    await deliver(checkout());
    await deliver(checkout());
    expect(await purchases()).toEqual([{ id: "cs_1", user_id: buyer, amount_minor: 1900, refunded: false }]);
  });

  it("keeps free promo-code orders at zero", async () => {
    await deliver(checkout({ payment_status: "no_payment_required", amount_total: 0, payment_intent: null }));
    expect(await purchases()).toMatchObject([{ amount_minor: 0 }]);
  });

  it("ignores checkouts that are not paid yet and unrelated events", () => {
    recordPayment(checkout({ payment_status: "unpaid" }));
    recordPayment(checkout({}, "customer.subscription.updated"));
    recordPayment(refund({ refunded: false }));
    expect(state.afterTasks).toHaveLength(0);
  });

  it("marks a full refund of a one-time pass", async () => {
    await deliver(checkout());
    await deliver(checkout({ id: "cs_2", payment_intent: "pi_2" }));
    await deliver(refund());
    expect(await purchases()).toMatchObject([
      { id: "cs_1", refunded: true },
      { id: "cs_2", refunded: false },
    ]);
  });

  it("matches a refunded first subscription payment by customer, but not a later renewal", async () => {
    await deliver(checkout({ mode: "subscription", payment_intent: null }));
    await deliver(refund({ payment_intent: "pi_invoice", created: paidAt + 31 * 24 * 60 * 60 }));
    expect(await purchases()).toMatchObject([{ refunded: false }]);
    await deliver(refund({ payment_intent: "pi_invoice" }));
    expect(await purchases()).toMatchObject([{ refunded: true }]);
  });

  it("never throws and logs only the event id", async () => {
    await deliver(checkout({ metadata: { user_id: "00000000-0000-4000-8000-0000000000ff", scope: "exam:jlpt" } }));
    state.service = {
      from: () => {
        throw new Error("down");
      },
    };
    await deliver(checkout());
    state.service = null;
    await deliver(checkout());
    expect(errorLog.mock.calls.flat()).toEqual(["payment record failed: evt_paid 23503", "payment record failed: evt_paid"]);
  });
});
