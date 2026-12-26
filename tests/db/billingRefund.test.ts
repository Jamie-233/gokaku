import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { endEntitlement } from "@/admin/accessActions";
import { recordPayment } from "@/billing/purchases";
import { createSupabaseWebhookStore, processStripeEvent, type StripeEvent } from "@/billing/webhook";
import { checkUserAccess } from "@/server/access";
import { createTestDatabase } from "./pglite";
import { seedUsers } from "./mockFixtures";
import { pgliteServiceClient } from "./serviceClient";

const state = vi.hoisted(() => ({ service: null as unknown }));

vi.mock("@/server/admin", () => ({ createServiceClient: () => state.service, isAdmin: async () => true }));
vi.mock("@/auth/config", () => ({ supabaseServiceConfig: () => ({ serviceRoleKey: "test-only-access-token-key" }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/billing/stripe", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/billing/stripe")>()),
  fetchStripeSubscription: async () => {
    throw new Error("one-time passes must not fetch subscriptions");
  },
}));

const buyer = "00000000-0000-4000-8000-00000000000a";
const otherBuyer = "00000000-0000-4000-8000-00000000000b";
const purchasedAt = Date.parse("2027-01-25T00:00:00.000Z") / 1000;
const refundedAt = Date.parse("2027-01-26T00:00:00.000Z") / 1000;
const expiresAt = "2027-07-31T14:59:59.000Z";
const expiryMetadata = { scope: "exam:jlpt", expires_at: expiresAt };

let db: PGlite;

function checkout(id: string, eventId: string, userId: string, type = "checkout.session.completed"): StripeEvent {
  return {
    id: eventId,
    type,
    created: purchasedAt,
    data: {
      object: {
        id,
        mode: "payment",
        payment_status: "paid",
        amount_total: 1900,
        payment_intent: `pi_${id}`,
        customer: userId === buyer ? "cus_buyer" : "cus_other",
        metadata: { ...expiryMetadata, user_id: userId },
      },
    },
  };
}

function refund(): StripeEvent {
  return {
    id: "evt_refund",
    type: "charge.refunded",
    created: refundedAt,
    data: { object: { id: "ch_1", refunded: true, payment_intent: "pi_cs_refunded", customer: "cus_buyer", created: purchasedAt } },
  };
}

beforeAll(async () => {
  db = await createTestDatabase();
  await seedUsers(db, buyer, otherBuyer);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.exec("truncate public.entitlements, public.stripe_events, public.purchases");
  state.service = pgliteServiceClient(db);
  vi.useFakeTimers({ now: new Date(refundedAt * 1000), toFake: ["Date"] });
});

afterEach(() => vi.useRealTimers());

describe("a full refund followed by a manual access end", () => {
  it("records only the refunded purchase, ends only its access, and never restores it on late checkout events", async () => {
    const store = createSupabaseWebhookStore();
    expect(store).not.toBeNull();
    expect(await processStripeEvent(checkout("cs_refunded", "evt_paid_refunded", buyer), store!)).toBe("processed");
    expect(await processStripeEvent(checkout("cs_kept", "evt_paid_kept", otherBuyer), store!)).toBe("processed");

    expect(await processStripeEvent(checkout("cs_same_buyer", "evt_paid_same_buyer", buyer), store!)).toBe("processed");
    await recordPayment(checkout("cs_same_buyer", "evt_paid_same_buyer", buyer));
    await recordPayment(checkout("cs_refunded", "evt_paid_refunded", buyer));
    await recordPayment(checkout("cs_kept", "evt_paid_kept", otherBuyer));
    await recordPayment(refund());

    const purchases = await db.query<{ id: string; refunded: boolean }>(
      "select stripe_checkout_session_id as id, refunded_at is not null as refunded from public.purchases order by id",
    );
    expect(purchases.rows).toEqual([
      { id: "cs_kept", refunded: false },
      { id: "cs_refunded", refunded: true },
      { id: "cs_same_buyer", refunded: false },
    ]);

    const entitlements = await db.query<{ id: string; user_id: string; expires_at: Date }>(
      "select id, user_id, expires_at from public.entitlements where stripe_checkout_session_id = 'cs_refunded'",
    );
    const owned = entitlements.rows[0]!;
    expect(checkUserAccess([{ scope: "exam:jlpt", expiresAt: owned.expires_at.toISOString() }], "mock:n2-02", new Date(purchasedAt * 1000))).toBe(true);
    expect(checkUserAccess([{ scope: "exam:jlpt", expiresAt: owned.expires_at.toISOString() }], "mock:toeic-01", new Date(purchasedAt * 1000))).toBe(false);

    expect(await endEntitlement({ id: owned.id, userId: buyer, expiresAt: owned.expires_at.toISOString() })).toMatchObject({ ok: true });
    const endedAt = new Date(refundedAt * 1000).toISOString();
    expect(checkUserAccess([{ scope: "exam:jlpt", expiresAt: endedAt }], "mock:n2-02", new Date(refundedAt * 1000))).toBe(false);

    const late = checkout("cs_refunded", "evt_late_refunded", buyer, "checkout.session.async_payment_succeeded");
    expect(await processStripeEvent(late, store!)).toBe("processed");
    expect(await processStripeEvent(late, store!)).toBe("duplicate");
    const rows = await db.query<{ user_id: string; scope: string; expires_at: Date }>(
      "select user_id, scope, expires_at from public.entitlements order by stripe_checkout_session_id",
    );
    expect(rows.rows).toEqual([
      { user_id: otherBuyer, scope: "exam:jlpt", expires_at: new Date(expiresAt) },
      { user_id: buyer, scope: "exam:jlpt", expires_at: new Date(endedAt) },
      { user_id: buyer, scope: "exam:jlpt", expires_at: new Date(expiresAt) },
    ]);
  });

  it("expires a cycle pass at its exact boundary without affecting another level", async () => {
    const owned = [{ scope: "exam:jlpt" as const, expiresAt }];
    expect(checkUserAccess(owned, "level:n2", new Date("2027-07-31T14:59:58.999Z"))).toBe(true);
    expect(checkUserAccess(owned, "level:n2", new Date(expiresAt))).toBe(false);
    expect(checkUserAccess(owned, "exam:toeic", new Date(purchasedAt * 1000))).toBe(false);
  });
});
