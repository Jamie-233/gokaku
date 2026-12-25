import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { RawStripePrice } from "@/billing/plans";
import type { StripeCheckoutSession } from "@/billing/stripe";
import { seedUsers } from "./mockFixtures";
import { createTestDatabase } from "./pglite";
import { pgliteServiceClient } from "./serviceClient";

const state = vi.hoisted(() => ({ service: null as unknown, userId: "" }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin: "https://gokaku.test" }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/server", () => ({ after: () => undefined }));
vi.mock("@/server/analytics", () => ({ captureUserEvent: async () => undefined }));
vi.mock("@/server/attribution", () => ({ attributionProperties: () => ({}), readAttribution: async () => null }));
vi.mock("@/server/admin", () => ({ createServiceClient: () => state.service }));
vi.mock("@/auth/server", () => ({
  createSupabaseServer: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: state.userId, email: "learner@example.com" } } }) },
  }),
}));

import { startCheckout } from "@/billing/actions";
import { createSupabaseWebhookStore, processStripeEvent, type StripeEvent } from "@/billing/webhook";

type FakeSession = StripeCheckoutSession & { mode: string };

const buyer = "00000000-0000-4000-8000-00000000000a";
const otherBuyer = "00000000-0000-4000-8000-00000000000b";
const NOW = "2026-12-25T00:00:00Z";
const OPENED_AT = Date.parse("2026-12-10T00:00:00Z") / 1000;
const PAID_AT = Date.parse("2026-12-11T00:00:00Z") / 1000;
const PERIOD_END = "2027-01-11T00:00:00.000Z";
const VOUCHER = "https://payments.test/voucher";

const base = { active: true, unit_amount: 1900, currency: "usd" } as const;
const PRICES: RawStripePrice[] = [
  { ...base, id: "price_month", type: "recurring", recurring: { interval: "month" }, metadata: { scope: "exam:jlpt" } },
  { ...base, id: "price_twelve", type: "one_time", metadata: { scope: "exam:jlpt", plan: "annual", duration_months: "12" } },
  { ...base, id: "price_permanent", type: "one_time", metadata: { scope: "exam:jlpt", plan: "lifetime" } },
  { ...base, id: "price_bundle", type: "one_time", metadata: { scope: "all", plan: "lifetime" } },
];

const sessions = new Map<string, FakeSession>();
const subscriptions = new Map<string, string>();
const payments = new Map<string, { status: string; next_action?: unknown }>();
const refusals = new Map<string, number>();
const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
let charges: { created: number; paid: boolean; refunded: boolean }[];
let createdSessions: number;
let beforeCreate: () => Promise<void>;
let paidOnExpire: boolean;

let db: PGlite;

async function createSession(form: URLSearchParams): Promise<Response> {
  await beforeCreate();
  createdSessions += 1;
  const id = `cs_${createdSessions}`;
  const metadata: Record<string, string> = {};
  for (const [key, value] of form) {
    const name = /^metadata\[(.+)\]$/.exec(key)?.[1];
    if (name) metadata[name] = value;
  }
  const session: FakeSession = {
    id,
    status: "open",
    payment_status: "unpaid",
    created: OPENED_AT,
    url: `https://checkout.test/${id}`,
    customer: form.get("customer"),
    success_url: form.get("success_url"),
    payment_intent: null,
    subscription: null,
    metadata,
    mode: form.get("mode") ?? "",
  };
  sessions.set(id, session);
  return Response.json(session);
}

function expireSession(session: FakeSession): Response {
  if (paidOnExpire) pay(session);
  if (session.status !== "open") return new Response(null, { status: 400 });
  Object.assign(session, { status: "expired", url: null });
  return Response.json(session);
}

const found = (value: unknown) => (value ? Response.json(value) : new Response(null, { status: 404 }));

const fakeStripe: typeof fetch = async (target, init) => {
  const path = new URL(String(target)).pathname.replace("/v1/", "");
  const refusal = [...refusals].find(([prefix]) => path.startsWith(prefix));
  if (refusal) return new Response(null, { status: refusal[1] });
  if (path === "prices") return Response.json({ data: PRICES });
  if (path === "charges") return Response.json({ data: charges });
  if (path === "checkout/sessions") return createSession(new URLSearchParams(String(init?.body)));
  const [resource, id, action] = path.replace("checkout/", "").split("/");
  const session = sessions.get(id);
  if (resource === "sessions") return session && action === "expire" ? expireSession(session) : found(session);
  if (resource === "payment_intents") return found(payments.get(id));
  const status = subscriptions.get(id);
  return found(status && { status, current_period_end: Date.parse(PERIOD_END) / 1000 });
};

function pay(session: FakeSession, paymentStatus: FakeSession["payment_status"] = "paid") {
  Object.assign(session, { status: "complete", payment_status: paymentStatus, url: null, customer: "cus_1" });
  if (session.mode === "subscription") session.subscription = "sub_1";
  else if (paymentStatus !== "no_payment_required") session.payment_intent = "pi_1";
  if (paymentStatus === "paid") charges = [{ created: PAID_AT, paid: true, refunded: false }];
}

function awaitStorePayment(session: FakeSession) {
  pay(session, "unpaid");
  payments.set("pi_1", { status: "requires_action", next_action: { konbini_display_details: { hosted_voucher_url: VOUCHER } } });
}

const openSessions = () => [...sessions.values()].filter((session) => session.status === "open").map((session) => session.id);

async function started(priceId: string): Promise<FakeSession> {
  const result = await startCheckout(priceId, "en");
  if (!result.ok) throw new Error(result.reason);
  return [...sessions.values()].find((session) => session.url === result.url)!;
}

function deliver(session: FakeSession) {
  const event: StripeEvent = {
    id: `evt_${session.id}`,
    type: "checkout.session.completed",
    created: PAID_AT,
    data: { object: { ...session } },
  };
  return processStripeEvent(event, createSupabaseWebhookStore()!);
}

async function grant({ expiresAt, sessionId = null, subscriptionId = null }: { expiresAt: string | null; sessionId?: string | null; subscriptionId?: string | null }) {
  await db.query(
    `insert into public.entitlements (user_id, scope, expires_at, stripe_checkout_session_id, stripe_customer_id, stripe_subscription_id)
     values ($1, 'exam:jlpt', $2, $3, $4, $5)`,
    [buyer, expiresAt, sessionId, subscriptionId && "cus_1", subscriptionId],
  );
}

async function entitlements() {
  const { rows } = await db.query<{ session: string | null; subscription: string | null; expires_at: Date | null }>(
    `select stripe_checkout_session_id as session, stripe_subscription_id as subscription, expires_at
     from public.entitlements order by stripe_checkout_session_id`,
  );
  return rows.map((row) => ({ ...row, expires_at: row.expires_at?.toISOString() ?? null }));
}

const restorePrivileges = () => db.exec("grant insert on public.stripe_events, public.entitlements to service_role");

beforeAll(async () => {
  db = await createTestDatabase();
  await seedUsers(db, buyer, otherBuyer);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  vi.useFakeTimers({ now: Date.parse(NOW), toFake: ["Date"] });
  await restorePrivileges();
  await db.exec("truncate public.checkout_reservations, public.entitlements, public.stripe_events");
  for (const store of [sessions, subscriptions, payments, refusals]) store.clear();
  charges = [];
  createdSessions = 0;
  beforeCreate = async () => undefined;
  paidOnExpire = false;
  errorLog.mockClear();
  state.service = pgliteServiceClient(db);
  state.userId = buyer;
  vi.stubGlobal("fetch", fakeStripe);
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fake");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("one payable checkout per buyer and scope", () => {
  it("continues the open checkout when the same plan is chosen again", async () => {
    const first = await started("price_twelve");
    expect(await startCheckout("price_twelve", "en")).toEqual({ ok: true, url: first.url });
    expect(sessions.size).toBe(1);
  });

  it("closes the earlier checkout when another plan is chosen", async () => {
    await started("price_twelve");
    await started("price_permanent");
    expect(openSessions()).toEqual(["cs_2"]);
  });

  it.each([
    { name: "the same plan", second: "price_twelve", opened: 2 },
    { name: "different plans", second: "price_permanent", opened: 1 },
  ])("leaves one open checkout when two devices choose $name at the same moment", async ({ second, opened }) => {
    let creating = 0;
    let release: () => void = () => undefined;
    const bothCreating = new Promise<void>((resolve) => {
      release = resolve;
    });
    beforeCreate = () => {
      creating += 1;
      if (creating === 2) release();
      return bothCreating;
    };
    const results = await Promise.all([startCheckout("price_twelve", "en"), startCheckout(second, "en")]);
    const urls = results.flatMap((result) => (result.ok ? [result.url] : []));
    expect(openSessions()).toHaveLength(1);
    expect(urls).toEqual(Array(opened).fill(`https://checkout.test/${openSessions()[0]}`));
  });

  it("keeps checkouts of other buyers and other scopes open", async () => {
    await started("price_twelve");
    await started("price_bundle");
    state.userId = otherBuyer;
    await started("price_twelve");
    expect(openSessions()).toEqual(["cs_1", "cs_2", "cs_3"]);
  });

  it("starts again after the earlier checkout expired or no longer exists", async () => {
    Object.assign(await started("price_twelve"), { status: "expired", url: null });
    expect((await started("price_twelve")).id).toBe("cs_2");
    sessions.delete("cs_2");
    expect((await started("price_twelve")).id).toBe("cs_3");
  });

  it("opens nothing new when the earlier checkout is paid while it is being closed", async () => {
    await started("price_twelve");
    paidOnExpire = true;
    expect(await startCheckout("price_permanent", "en")).toEqual({ ok: false, reason: "failed" });
    expect(sessions.size).toBe(1);
  });
});

describe("a convenience store payment", () => {
  it("is waited for, with a link to its payment details", async () => {
    const session = await started("price_twelve");
    awaitStorePayment(session);
    expect(await deliver(session)).toBe("ignored");
    for (const priceId of ["price_twelve", "price_permanent"]) {
      expect(await startCheckout(priceId, "en")).toEqual({ ok: false, reason: "paymentPending", voucherUrl: VOUCHER });
    }
    expect(sessions.size).toBe(1);
  });

  it.each(["requires_payment_method", "canceled"])("no longer blocks a purchase once Stripe reports %s", async (status) => {
    awaitStorePayment(await started("price_twelve"));
    payments.set("pi_1", { status });
    expect((await started("price_twelve")).id).toBe("cs_2");
  });
});

describe("a paid checkout", () => {
  it("does not sell the same access again after its event was processed", async () => {
    const session = await started("price_permanent");
    pay(session);
    expect(await deliver(session)).toBe("processed");
    expect(await startCheckout("price_permanent", "en")).toEqual({ ok: false, reason: "alreadyPermanent" });
    expect(sessions.size).toBe(1);
  });

  it("still sells a longer plan", async () => {
    const session = await started("price_twelve");
    pay(session);
    await deliver(session);
    expect((await started("price_permanent")).id).toBe("cs_2");
  });

  it.each(["paid", "no_payment_required"] as const)("is granted at the next purchase when it is %s and its event was lost", async (paymentStatus) => {
    pay(await started("price_permanent"), paymentStatus);
    expect(await startCheckout("price_permanent", "en")).toEqual({ ok: false, reason: "alreadyPermanent" });
    expect(await entitlements()).toEqual([{ session: "cs_1", subscription: null, expires_at: null }]);
    expect(sessions.size).toBe(1);
  });

  it("runs from the day it was paid when its event was lost, also if the event arrives after all", async () => {
    const session = await started("price_twelve");
    pay(session);
    expect((await started("price_permanent")).id).toBe("cs_2");
    const granted = [{ session: "cs_1", subscription: null, expires_at: "2027-12-11T00:00:00.000Z" }];
    expect(await entitlements()).toEqual(granted);
    expect(await deliver(session)).toBe("processed");
    expect(await entitlements()).toEqual(granted);
  });

  it("is granted once when its event and the next purchase meet", async () => {
    const session = await started("price_permanent");
    pay(session);
    const [, result] = await Promise.all([deliver(session), startCheckout("price_permanent", "en")]);
    expect(result).toEqual({ ok: false, reason: "alreadyPermanent" });
    expect(await entitlements()).toHaveLength(1);
  });

  it("does not block later purchases when access was granted by hand", async () => {
    pay(await started("price_twelve"));
    await grant({ expiresAt: "2027-07-31T14:59:59Z" });
    expect((await started("price_permanent")).id).toBe("cs_2");
  });

  it("stays ended after its access was ended", async () => {
    pay(await started("price_twelve"));
    await grant({ expiresAt: "2026-12-20T00:00:00Z", sessionId: "cs_1" });
    expect((await started("price_twelve")).id).toBe("cs_2");
    expect(await entitlements()).toEqual([{ session: "cs_1", subscription: null, expires_at: "2026-12-20T00:00:00.000Z" }]);
  });

  it("is not granted after a full refund and can be bought again", async () => {
    pay(await started("price_twelve"));
    charges = [{ created: PAID_AT, paid: true, refunded: true }];
    expect((await started("price_twelve")).id).toBe("cs_2");
    expect(await entitlements()).toEqual([]);
  });

  it("keeps the access it was granted when a later step fails", async () => {
    pay(await started("price_twelve"));
    await db.exec("revoke insert on public.stripe_events from service_role");
    expect(await startCheckout("price_permanent", "en")).toEqual({ ok: false, reason: "failed" });
    const granted = [{ session: "cs_1", subscription: null, expires_at: "2027-12-11T00:00:00.000Z" }];
    expect(await entitlements()).toEqual(granted);

    await restorePrivileges();
    beforeCreate = async () => {
      throw new Error("offline");
    };
    expect(await startCheckout("price_permanent", "en")).toEqual({ ok: false, reason: "failed" });
    expect(await entitlements()).toEqual(granted);
    expect(errorLog.mock.calls).toEqual([
      ["checkout not opened: a paid checkout could not be granted"],
      ["checkout not opened: unexpected error"],
    ]);
  });
});

describe("a subscription", () => {
  it.each(["past_due", "unpaid", "incomplete", "paused"])("blocks a second one while it is %s", async (status) => {
    await grant({ expiresAt: "2026-12-01T00:00:00Z", subscriptionId: "sub_1" });
    subscriptions.set("sub_1", status);
    expect(await startCheckout("price_month", "en")).toEqual({ ok: false, reason: "subscriptionOpen" });
    expect(sessions.size).toBe(0);
    expect((await started("price_twelve")).id).toBe("cs_1");
  });

  it.each(["canceled", "incomplete_expired", null])("can be bought again when it is %s", async (status) => {
    await grant({ expiresAt: "2026-12-01T00:00:00Z", subscriptionId: "sub_1" });
    if (status) subscriptions.set("sub_1", status);
    expect((await started("price_month")).id).toBe("cs_1");
  });

  it("returns to the open checkout whose first payment did not go through", async () => {
    const session = await started("price_month");
    await grant({ expiresAt: "2026-12-01T00:00:00Z", subscriptionId: "sub_1" });
    subscriptions.set("sub_1", "incomplete");
    session.customer = "cus_1";
    expect(await startCheckout("price_month", "en")).toEqual({ ok: true, url: session.url });
  });

  it("is granted at the next purchase when its event was lost", async () => {
    pay(await started("price_month"));
    subscriptions.set("sub_1", "active");
    expect(await startCheckout("price_month", "en")).toEqual({ ok: false, reason: "alreadySubscribed" });
    expect(await entitlements()).toEqual([{ session: "cs_1", subscription: "sub_1", expires_at: PERIOD_END }]);
  });

  it("is neither granted nor sold twice when its payment was refunded and it still renews", async () => {
    pay(await started("price_month"));
    subscriptions.set("sub_1", "active");
    charges = [{ created: PAID_AT, paid: true, refunded: true }];
    expect(await startCheckout("price_month", "en")).toEqual({ ok: false, reason: "subscriptionOpen" });
    expect(await entitlements()).toEqual([]);
    subscriptions.set("sub_1", "canceled");
    expect((await started("price_month")).id).toBe("cs_2");
  });
});

describe("when something cannot be read", () => {
  it.each([
    { path: "checkout/sessions/", line: "stripe checkout session read answered 403", prepare: async () => void (await started("price_twelve")) },
    { path: "charges", line: "stripe charges read answered 403", prepare: async () => pay(await started("price_twelve")) },
    { path: "payment_intents", line: "stripe payment intent read answered 403", prepare: async () => awaitStorePayment(await started("price_twelve")) },
    { path: "subscriptions", line: "stripe subscription read answered 403", prepare: () => grant({ expiresAt: "2026-12-01T00:00:00Z", subscriptionId: "sub_1" }) },
  ])("opens nothing and logs one line when Stripe refuses $path", async ({ path, line, prepare }) => {
    await prepare();
    const before = sessions.size;
    refusals.set(path, 403);
    expect(await startCheckout("price_month", "en")).toEqual({ ok: false, reason: "failed" });
    expect(sessions.size).toBe(before);
    expect(errorLog.mock.calls).toEqual([[`checkout not opened: ${line}`]]);
  });

  it("opens nothing without the reservations table while paid checkouts are still granted", async () => {
    const session = await started("price_permanent");
    pay(session);
    await db.exec("alter table public.checkout_reservations rename to checkout_reservations_away");
    try {
      expect(await startCheckout("price_twelve", "en")).toEqual({ ok: false, reason: "failed" });
      expect(errorLog.mock.calls).toEqual([["checkout not opened: checkout_reservations read failed with 42P01"]]);
      expect(await deliver(session)).toBe("processed");
      expect(await entitlements()).toHaveLength(1);
    } finally {
      await db.exec("alter table public.checkout_reservations_away rename to checkout_reservations");
    }
    expect(sessions.size).toBe(1);
  });
});
