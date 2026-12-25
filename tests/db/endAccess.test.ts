import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sealToken } from "@/server/tokenCipher";
import { createTestDatabase } from "./pglite";
import { pgliteServiceClient } from "./serviceClient";

const holder = vi.hoisted(() => ({ service: null as unknown, admin: true, serviceKey: "service-key" }));

vi.mock("@/server/admin", () => ({ createServiceClient: () => holder.service, isAdmin: async () => holder.admin }));
vi.mock("@/auth/config", () => ({
  supabaseConfig: () => null,
  supabaseServiceConfig: () => ({ serviceRoleKey: holder.serviceKey }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { endEntitlement, restoreEntitlement, type ShownEntitlement } from "@/admin/accessActions";
import { createSupabaseWebhookStore, processStripeEvent, type StripeEvent } from "@/billing/webhook";
import { hasAccess } from "@/server/access";

const buyer = { id: "00000000-0000-4000-8000-00000000000a" };
const otherUser = { id: "00000000-0000-4000-8000-00000000000b" };
const UNKNOWN_ID = "00000000-0000-4000-8000-0000000000ff";
const FUTURE = "2099-07-31T14:59:59+00:00";
const LATER = "2099-08-31T14:59:59+00:00";
const WITH_MICROSECONDS = "2099-07-31T14:59:59.123456+00:00";
const PAST = "2020-01-01T00:00:00+00:00";

type EntitlementRecord = { user_id: string; expires_at: string | null };

type NewEntitlement = { scope?: string; expiresAt?: string | null; subscriptionId?: string | null; sessionId?: string | null };

let db: PGlite;
let stripe: () => Response | Promise<Response>;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.query("insert into auth.users (id) values ($1), ($2)", [buyer.id, otherUser.id]);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.exec("delete from public.entitlements; delete from public.stripe_events;");
  holder.service = pgliteServiceClient(db);
  holder.admin = true;
  holder.serviceKey = "service-key";
  stripe = () => Response.json({ status: "canceled" });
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
  const { rows } = await db.query<{ row: EntitlementRecord }>(
    "select to_jsonb(entitlement) - 'updated_at' as row from public.entitlements entitlement where id = $1",
    [id],
  );
  return rows[0].row;
}

async function shown(id: string): Promise<ShownEntitlement> {
  const { user_id, expires_at } = await record(id);
  return { id, userId: user_id, expiresAt: expires_at };
}

async function setEndDate(id: string, expiresAt: string | null): Promise<void> {
  await db.query("update public.entitlements set expires_at = $2 where id = $1", [id, expiresAt]);
}

async function endShown(id: string): Promise<string> {
  const result = await endEntitlement(await shown(id));
  if (!result.ok) throw new Error(`ending was refused: ${result.reason}`);
  return result.restoreToken;
}

function changeRowBeforeUpdate(change: () => Promise<void>): void {
  const client = pgliteServiceClient(db);
  holder.service = {
    from: (table: string) => {
      const query = client.from(table);
      const update = query.update.bind(query);
      const send = query.then.bind(query);
      query.update = (patch) => {
        query.then = (onFulfilled, onRejected) => change().then(() => send(onFulfilled, onRejected));
        return update(patch);
      };
      return query;
    },
  };
}

function changedTo(expiresAt: string | null) {
  return { ok: false, reason: "changed", expiresAt: expiresAt === null ? null : new Date(expiresAt).toISOString() };
}

const ENDABLE: [string, NewEntitlement][] = [
  ["a fixed-term purchase", { sessionId: "cs_1" }],
  ["a permanent purchase", { sessionId: "cs_1", expiresAt: null }],
  ["a manual grant", {}],
  ["an end date with microseconds", { expiresAt: WITH_MICROSECONDS }],
];

describe("endEntitlement", () => {
  it.each(ENDABLE)("ends %s at once and keeps the record", async (_, input) => {
    const id = await give(input);
    const before = await record(id);
    expect(await hasAccess(buyer, "level:n2")).toBe(true);

    const startedAt = Date.now();
    expect(await endEntitlement(await shown(id))).toEqual({ ok: true, restoreToken: expect.any(String) });

    const after = await record(id);
    expect(after).toEqual({ ...before, expires_at: after.expires_at });
    expect(Date.parse(String(after.expires_at))).toBeGreaterThanOrEqual(startedAt);
    expect(Date.parse(String(after.expires_at))).toBeLessThanOrEqual(Date.now());
    expect(await hasAccess(buyer, "level:n2")).toBe(false);
    expect(await hasAccess(buyer, "mock:n2-02")).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("ends only the chosen entitlement", async () => {
    const jlpt = await give({ sessionId: "cs_1" });
    const toeic = await give({ scope: "exam:toeic", sessionId: "cs_2" });
    await endShown(jlpt);
    expect((await record(toeic)).expires_at).toBe(FUTURE);
    expect(await hasAccess(buyer, "exam:toeic")).toBe(true);
    expect(await hasAccess(buyer, "exam:jlpt")).toBe(false);
  });

  it("refuses anyone who is not an admin", async () => {
    const id = await give({ sessionId: "cs_1" });
    holder.admin = false;
    expect(await endEntitlement(await shown(id))).toEqual({ ok: false, reason: "forbidden" });
    expect((await record(id)).expires_at).toBe(FUTURE);
  });

  it("refuses when the database is not configured", async () => {
    const entitlement = await shown(await give());
    holder.service = null;
    expect(await endEntitlement(entitlement)).toEqual({ ok: false, reason: "unavailable" });
  });

  it.each([
    null,
    "not-an-object",
    { id: "not-an-id", userId: buyer.id, expiresAt: FUTURE },
    { id: UNKNOWN_ID, userId: "not-an-id", expiresAt: FUTURE },
    { id: UNKNOWN_ID, userId: buyer.id, expiresAt: "not-a-date" },
    { id: UNKNOWN_ID, userId: buyer.id },
    { id: UNKNOWN_ID, userId: buyer.id, expiresAt: FUTURE },
  ])("reports %j as not found", async (input) => {
    expect(await endEntitlement(input as ShownEntitlement)).toEqual({ ok: false, reason: "notFound" });
  });

  it("keeps the original end date of access that is already over", async () => {
    const id = await give({ sessionId: "cs_1", expiresAt: PAST });
    expect(await endEntitlement(await shown(id))).toEqual({ ok: false, reason: "alreadyEnded" });
    expect((await record(id)).expires_at).toBe(PAST);
  });
});

describe("ending an entitlement that is not what the owner was shown", () => {
  it.each([
    ["moved to a later date", FUTURE, LATER],
    ["became permanent", FUTURE, null],
    ["got an end date", null, LATER],
    ["was already ended", FUTURE, PAST],
  ])("refuses and reports the new end date when it %s", async (_, before, after) => {
    const id = await give({ sessionId: "cs_1", expiresAt: before });
    const entitlement = await shown(id);
    await setEndDate(id, after);
    expect(await endEntitlement(entitlement)).toEqual(changedTo(after));
    expect((await record(id)).expires_at).toBe(after);
  });

  it("refuses an entitlement that belongs to another account", async () => {
    const id = await give({ sessionId: "cs_1" });
    expect(await endEntitlement({ ...(await shown(id)), userId: otherUser.id })).toEqual({ ok: false, reason: "notFound" });
    expect((await record(id)).expires_at).toBe(FUTURE);
  });

  it.each([
    ["the end date", FUTURE, LATER],
    ["a permanent end date", null, LATER],
  ])("refuses when %s changes between the read and the update", async (_, before, after) => {
    const id = await give({ sessionId: "cs_1", expiresAt: before });
    const entitlement = await shown(id);
    changeRowBeforeUpdate(() => setEndDate(id, after));
    expect(await endEntitlement(entitlement)).toEqual(changedTo(after));
    expect((await record(id)).expires_at).toBe(after);
    expect(await hasAccess(buyer, "exam:jlpt")).toBe(true);
  });

  it("refuses when the account changes between the read and the update", async () => {
    const id = await give({ sessionId: "cs_1" });
    const entitlement = await shown(id);
    changeRowBeforeUpdate(async () => {
      await db.query("update public.entitlements set user_id = $2 where id = $1", [id, otherUser.id]);
    });
    expect(await endEntitlement(entitlement)).toEqual({ ok: false, reason: "notFound" });
    expect(await record(id)).toMatchObject({ user_id: otherUser.id, expires_at: FUTURE });
  });

  it("refuses when a Stripe event moves the end date while the subscription is being checked", async () => {
    const id = await give({ subscriptionId: "sub_1", sessionId: "cs_1" });
    const entitlement = await shown(id);
    stripe = async () => {
      await setEndDate(id, LATER);
      return Response.json({ status: "canceled" });
    };
    expect(await endEntitlement(entitlement)).toEqual(changedTo(LATER));
    expect((await record(id)).expires_at).toBe(LATER);
  });
});

describe("restoreEntitlement", () => {
  it.each(ENDABLE)("puts back the exact end date of %s", async (_, input) => {
    const id = await give(input);
    const before = await record(id);
    const restoreToken = await endShown(id);
    expect(await hasAccess(buyer, "level:n2")).toBe(false);

    expect(await restoreEntitlement(restoreToken)).toEqual({ ok: true });
    expect(await record(id)).toEqual(before);
    expect(await hasAccess(buyer, "level:n2")).toBe(true);
  });

  it("restores only the entitlement that was just ended", async () => {
    const jlpt = await give({ sessionId: "cs_1" });
    const toeic = await give({ scope: "exam:toeic", sessionId: "cs_2" });
    await endShown(toeic);
    await restoreEntitlement(await endShown(jlpt));
    expect(await hasAccess(buyer, "exam:jlpt")).toBe(true);
    expect(await hasAccess(buyer, "exam:toeic")).toBe(false);
  });

  it("works once", async () => {
    const id = await give({ sessionId: "cs_1" });
    const restoreToken = await endShown(id);
    await restoreEntitlement(restoreToken);
    expect(await restoreEntitlement(restoreToken)).toEqual(changedTo(FUTURE));

    await endShown(id);
    expect(await restoreEntitlement(restoreToken)).toMatchObject({ ok: false, reason: "changed" });
    expect(await hasAccess(buyer, "exam:jlpt")).toBe(false);
  });

  it("refuses anyone who is not an admin", async () => {
    const id = await give({ sessionId: "cs_1" });
    const restoreToken = await endShown(id);
    const ended = await record(id);
    holder.admin = false;
    expect(await restoreEntitlement(restoreToken)).toEqual({ ok: false, reason: "forbidden" });
    expect(await record(id)).toEqual(ended);
  });

  it("accepts only what ending returned, so no other end date can be written", async () => {
    const id = await give({ sessionId: "cs_1" });
    const restoreToken = await endShown(id);
    const ended = await record(id);
    const chosen = JSON.stringify({ id, userId: buyer.id, expiresAt: null, endedAt: ended.expires_at });
    for (const forged of [null, "", chosen, sealToken(chosen, "another-key"), `${restoreToken.slice(0, -4)}AAAA`]) {
      expect(await restoreEntitlement(forged as string)).toEqual({ ok: false, reason: "failed" });
    }
    expect(await record(id)).toEqual(ended);
  });

  it("refuses when the entitlement changed after it was ended", async () => {
    const id = await give({ sessionId: "cs_1" });
    const restoreToken = await endShown(id);
    await setEndDate(id, LATER);
    expect(await restoreEntitlement(restoreToken)).toEqual(changedTo(LATER));
    expect((await record(id)).expires_at).toBe(LATER);
  });

  it("refuses when the end date changes between the read and the update", async () => {
    const id = await give({ sessionId: "cs_1" });
    const restoreToken = await endShown(id);
    changeRowBeforeUpdate(() => setEndDate(id, LATER));
    expect(await restoreEntitlement(restoreToken)).toEqual(changedTo(LATER));
    expect((await record(id)).expires_at).toBe(LATER);
  });
});

describe("a subscription", () => {
  it.each(["active", "trialing", "past_due", "unpaid", "paused", "incomplete"])("is not ended while Stripe reports %s", async (status) => {
    const id = await give({ subscriptionId: "sub_1", sessionId: "cs_1" });
    stripe = () => Response.json({ status });
    expect(await endEntitlement(await shown(id))).toEqual({ ok: false, reason: "subscriptionLive" });
    expect((await record(id)).expires_at).toBe(FUTURE);
  });

  it.each(["canceled", "incomplete_expired"])("is ended and can be put back once Stripe reports %s", async (status) => {
    const id = await give({ subscriptionId: "sub_1", sessionId: "cs_1" });
    stripe = () => Response.json({ status });
    const restoreToken = await endShown(id);
    expect(await hasAccess(buyer, "exam:jlpt")).toBe(false);
    expect(await restoreEntitlement(restoreToken)).toEqual({ ok: true });
    expect((await record(id)).expires_at).toBe(FUTURE);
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
  ])("is neither ended nor put back when Stripe %s", async (_, answer: () => Response) => {
    const id = await give({ subscriptionId: "sub_1", sessionId: "cs_1" });
    const restoreToken = await endShown(id);
    const ended = await record(id);
    stripe = answer;
    expect(await restoreEntitlement(restoreToken)).toEqual({ ok: false, reason: "subscriptionUnknown" });
    expect(await record(id)).toEqual(ended);

    await setEndDate(id, FUTURE);
    expect(await endEntitlement(await shown(id))).toEqual({ ok: false, reason: "subscriptionUnknown" });
    expect((await record(id)).expires_at).toBe(FUTURE);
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
    await endShown(rows[0].id);

    expect(await processStripeEvent(event, store)).toBe("duplicate");
    expect(await hasAccess(buyer, "exam:jlpt")).toBe(false);
  });
});
