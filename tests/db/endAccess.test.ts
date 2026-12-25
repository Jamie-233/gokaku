import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDatabase } from "./pglite";
import { pgliteServiceClient } from "./serviceClient";

const holder = vi.hoisted(() => ({ service: null as unknown, admin: true }));

vi.mock("@/server/admin", () => ({ createServiceClient: () => holder.service, isAdmin: async () => holder.admin }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { endEntitlement } from "@/admin/accessActions";
import { createSupabaseWebhookStore, processStripeEvent, type StripeEvent } from "@/billing/webhook";
import { hasAccess } from "@/server/access";

const buyer = { id: "00000000-0000-4000-8000-00000000000a" };
const FUTURE = "2099-07-31T14:59:59.000Z";
const PAST = "2020-01-01T00:00:00.000Z";

type EntitlementRecord = {
  id: string;
  user_id: string;
  scope: string;
  expires_at: Date | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  stripe_checkout_session_id: string | null;
  created_at: Date;
};

type NewEntitlement = { scope?: string; expiresAt?: string | null; subscriptionId?: string | null; sessionId?: string | null };

let db: PGlite;
let stripe: () => Response;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.query("insert into auth.users (id) values ($1)", [buyer.id]);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.exec("delete from public.entitlements; delete from public.stripe_events;");
  holder.service = pgliteServiceClient(db);
  holder.admin = true;
  stripe = () => Response.json({ status: "active", current_period_end: Date.parse(FUTURE) / 1000 });
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_key");
  vi.stubGlobal("fetch", vi.fn(async () => stripe()));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function give({ scope = "exam:jlpt", expiresAt = FUTURE, subscriptionId = null, sessionId = null }: NewEntitlement = {}): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.entitlements (user_id, scope, expires_at, stripe_customer_id, stripe_subscription_id, stripe_checkout_session_id)
     values ($1, $2, $3, 'cus_1', $4, $5) returning id`,
    [buyer.id, scope, expiresAt, subscriptionId, sessionId],
  );
  return rows[0].id;
}

async function record(id: string): Promise<EntitlementRecord> {
  const { rows } = await db.query<EntitlementRecord>(
    `select id, user_id, scope, expires_at, stripe_customer_id, stripe_subscription_id, stripe_checkout_session_id, created_at
     from public.entitlements where id = $1`,
    [id],
  );
  return rows[0];
}

describe("endEntitlement", () => {
  it.each([
    ["a fixed-term purchase", { sessionId: "cs_1" }],
    ["a permanent purchase", { sessionId: "cs_1", expiresAt: null }],
    ["a manual grant", {}],
  ])("ends %s at once and keeps the record", async (_, input: NewEntitlement) => {
    const id = await give(input);
    const before = await record(id);
    expect(await hasAccess(buyer, "level:n2")).toBe(true);

    const startedAt = Date.now();
    expect(await endEntitlement(id)).toEqual({ ok: true });

    const after = await record(id);
    expect(after).toEqual({ ...before, expires_at: after.expires_at });
    expect(after.expires_at?.getTime()).toBeGreaterThanOrEqual(startedAt);
    expect(after.expires_at?.getTime()).toBeLessThanOrEqual(Date.now());
    expect(await hasAccess(buyer, "level:n2")).toBe(false);
    expect(await hasAccess(buyer, "mock:n2-02")).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("ends only the chosen entitlement", async () => {
    const jlpt = await give({ sessionId: "cs_1" });
    const toeic = await give({ scope: "exam:toeic", sessionId: "cs_2" });
    expect(await endEntitlement(jlpt)).toEqual({ ok: true });
    expect((await record(toeic)).expires_at?.toISOString()).toBe(FUTURE);
    expect(await hasAccess(buyer, "exam:toeic")).toBe(true);
    expect(await hasAccess(buyer, "exam:jlpt")).toBe(false);
  });

  it("refuses anyone who is not an admin", async () => {
    const id = await give({ sessionId: "cs_1" });
    holder.admin = false;
    expect(await endEntitlement(id)).toEqual({ ok: false, reason: "forbidden" });
    expect((await record(id)).expires_at?.toISOString()).toBe(FUTURE);
  });

  it("refuses when the database is not configured", async () => {
    holder.service = null;
    expect(await endEntitlement("00000000-0000-4000-8000-0000000000ff")).toEqual({ ok: false, reason: "unavailable" });
  });

  it.each([null, 7, "", "not-an-id", "00000000-0000-4000-8000-0000000000ff"])("reports %j as not found", async (id) => {
    expect(await endEntitlement(id)).toEqual({ ok: false, reason: "notFound" });
  });

  it("keeps the original end date of access that is already over", async () => {
    const id = await give({ sessionId: "cs_1", expiresAt: PAST });
    expect(await endEntitlement(id)).toEqual({ ok: false, reason: "alreadyEnded" });
    expect((await record(id)).expires_at?.toISOString()).toBe(PAST);
  });
});

describe("endEntitlement on a subscription", () => {
  it.each(["active", "trialing", "past_due", "unpaid", "paused", "incomplete"])("refuses while Stripe reports %s", async (status) => {
    const id = await give({ subscriptionId: "sub_1", sessionId: "cs_1" });
    stripe = () => Response.json({ status });
    expect(await endEntitlement(id)).toEqual({ ok: false, reason: "subscriptionLive" });
    expect((await record(id)).expires_at?.toISOString()).toBe(FUTURE);
  });

  it.each(["canceled", "incomplete_expired"])("ends access once Stripe reports %s", async (status) => {
    const id = await give({ subscriptionId: "sub_1", sessionId: "cs_1" });
    stripe = () => Response.json({ status });
    expect(await endEntitlement(id)).toEqual({ ok: true });
    expect(await hasAccess(buyer, "exam:jlpt")).toBe(false);
  });

  it.each([
    ["denies the request", () => new Response(null, { status: 403 })],
    ["does not know the subscription", () => new Response(null, { status: 404 })],
    [
      "cannot be reached",
      () => {
        throw new Error("offline");
      },
    ],
  ])("refuses when Stripe %s", async (_, answer: () => Response) => {
    const id = await give({ subscriptionId: "sub_1", sessionId: "cs_1" });
    stripe = answer;
    expect(await endEntitlement(id)).toEqual({ ok: false, reason: "subscriptionUnknown" });
    expect((await record(id)).expires_at?.toISOString()).toBe(FUTURE);
  });
});

describe("Stripe events after access was ended", () => {
  it("does not restore a one-time purchase when the same event is delivered again", async () => {
    const event: StripeEvent = {
      id: "evt_1",
      type: "checkout.session.completed",
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          id: "cs_1",
          mode: "payment",
          payment_status: "paid",
          customer: "cus_1",
          metadata: { user_id: buyer.id, scope: "exam:jlpt", expires_at: FUTURE },
        },
      },
    };
    const store = createSupabaseWebhookStore();
    if (!store) throw new Error("webhook store unavailable");
    expect(await processStripeEvent(event, store)).toBe("processed");
    expect(await hasAccess(buyer, "exam:jlpt")).toBe(true);

    const { rows } = await db.query<{ id: string }>("select id from public.entitlements where stripe_checkout_session_id = 'cs_1'");
    expect(await endEntitlement(rows[0].id)).toEqual({ ok: true });

    expect(await processStripeEvent(event, store)).toBe("duplicate");
    expect(await hasAccess(buyer, "exam:jlpt")).toBe(false);
  });
});
