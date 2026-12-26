import { beforeEach, describe, expect, it, vi } from "vitest";
import { openBillingPortal, startCheckout } from "./actions";
import { parseStripePrices, type RawStripePrice } from "./plans";

type EntitlementRow = {
  scope: string;
  expires_at: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
};

const stripe = vi.hoisted(() => ({
  prices: null as RawStripePrice[] | null,
  createCheckoutSession: vi.fn(async () => ({ id: "cs_1", url: "https://checkout.test/session" })),
  createBillingPortalSession: vi.fn(async (): Promise<string | null> => "https://portal.test/session"),
}));
const linkFinishedDiagnostic = vi.hoisted(() => vi.fn(async () => undefined));
const database = vi.hoisted(() => ({ rows: [] as unknown[], failing: false }));

vi.mock("next/headers", () => ({ headers: async () => new Headers({ origin: "https://gokaku.test" }) }));
vi.mock("next/server", () => ({ after: () => undefined }));
vi.mock("@/server/analytics", () => ({ captureUserEvent: async () => undefined }));
vi.mock("@/server/attribution", () => ({ attributionProperties: () => ({}), readAttribution: async () => null }));
vi.mock("@/server/diagnosticFinish", () => ({ linkFinishedDiagnostic }));
vi.mock("@/auth/server", () => ({
  createSupabaseServer: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1", email: null } } }) },
  }),
}));
vi.mock("@/server/admin", () => ({
  createServiceClient: () => ({
    from: (table: string) =>
      table === "checkout_reservations"
        ? {
            select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
            upsert: () => ({ select: async () => ({ data: [{ checkout_session_id: "cs_1" }], error: null }) }),
          }
        : {
            select: () => ({
              eq: () => ({
                order: async () => (database.failing ? { data: null, error: { message: "unavailable" } } : { data: database.rows, error: null }),
              }),
            }),
          },
  }),
}));
vi.mock("./stripe", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./stripe")>()),
  stripeConfigured: () => true,
  listStripePlans: async () => stripe.prices === null ? null : parseStripePrices(stripe.prices),
  subscriptionEnded: async () => true,
  createCheckoutSession: stripe.createCheckoutSession,
  createBillingPortalSession: stripe.createBillingPortalSession,
}));

vi.spyOn(console, "error").mockImplementation(() => {});

const NOW = "2026-12-25T00:00:00Z";
const FUTURE = "2027-03-01T00:00:00Z";
const PAST = "2026-12-01T00:00:00Z";

const base = { active: true, unit_amount: 1900, currency: "usd" } as const;
const PRICES: RawStripePrice[] = [
  { ...base, id: "price_month", type: "recurring", recurring: { interval: "month" }, metadata: { scope: "exam:jlpt" } },
  { ...base, id: "price_bundle_month", type: "recurring", recurring: { interval: "month" }, metadata: { scope: "all" } },
  { ...base, id: "price_permanent", type: "one_time", metadata: { scope: "exam:jlpt", plan: "lifetime" } },
  { ...base, id: "price_twelve_months", type: "one_time", metadata: { scope: "exam:jlpt", plan: "annual", duration_months: "12" } },
  { ...base, id: "price_cycle", type: "one_time", metadata: { scope: "exam:jlpt", plan: "cycle", expires_at: "2027-07-31T23:59:59+09:00" } },
  { ...base, id: "price_unlaunched", type: "one_time", metadata: { scope: "exam:itpassport", plan: "lifetime" } },
  { ...base, id: "price_inactive", active: false, type: "one_time", metadata: { scope: "exam:jlpt", plan: "lifetime" } },
  { ...base, id: "price_invalid_copy", type: "one_time", metadata: { scope: "exam:jlpt", plan: "cycle", duration_months: "7" } },
];

function row(overrides: Partial<EntitlementRow> = {}): EntitlementRow {
  return { scope: "exam:jlpt", expires_at: null, stripe_customer_id: null, stripe_subscription_id: null, ...overrides };
}

const subscription = (overrides: Partial<EntitlementRow> = {}) =>
  row({ expires_at: FUTURE, stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1", ...overrides });

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse(NOW), toFake: ["Date"] });
  stripe.prices = PRICES;
  stripe.createCheckoutSession.mockClear();
  stripe.createBillingPortalSession.mockClear();
  database.rows = [];
  database.failing = false;
});

describe("startCheckout", () => {
  it("opens checkout for a new buyer", async () => {
    expect(await startCheckout("price_cycle", "en")).toEqual({ ok: true, url: "https://checkout.test/session" });
    expect(stripe.createCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({ priceId: "price_cycle", expiresAt: "2027-07-31T14:59:59.000Z" }));
  });

  it("ties an earlier diagnostic to the buyer", async () => {
    linkFinishedDiagnostic.mockClear();
    await startCheckout("price_cycle", "en");
    expect(linkFinishedDiagnostic).toHaveBeenCalledWith("user-1");
  });

  it("refuses a fixed-expiry pass after its expiry", async () => {
    vi.setSystemTime(Date.parse("2027-07-31T14:59:59Z"));
    expect(await startCheckout("price_cycle", "en")).toEqual({ ok: false, reason: "invalidPrice" });
    expect(stripe.createCheckoutSession).not.toHaveBeenCalled();
  });

  it("does not create checkout when the live catalog cannot be read", async () => {
    stripe.prices = null;
    expect(await startCheckout("price_cycle", "en")).toEqual({ ok: false, reason: "invalidPrice" });
    expect(stripe.createCheckoutSession).not.toHaveBeenCalled();
  });

  it.each(["preview-usd-cycle", "price_unlaunched", "price_invalid_copy", "price_inactive", "price_unknown"])("refuses %s before creating checkout", async (priceId) => {
    expect(await startCheckout(priceId, "en")).toEqual({ ok: false, reason: "invalidPrice" });
    expect(stripe.createCheckoutSession).not.toHaveBeenCalled();
  });

  it.each(["price_month", "price_permanent", "price_cycle"])("refuses %s when permanent access already covers the scope", async (priceId) => {
    for (const scope of ["exam:jlpt", "all"]) {
      database.rows = [row({ scope })];
      expect(await startCheckout(priceId, "en")).toEqual({ ok: false, reason: "alreadyPermanent" });
    }
    expect(stripe.createCheckoutSession).not.toHaveBeenCalled();
  });

  it("refuses a second subscription while one covers the scope", async () => {
    for (const scope of ["exam:jlpt", "all"]) {
      database.rows = [subscription({ scope })];
      expect(await startCheckout("price_month", "en")).toEqual({ ok: false, reason: "alreadySubscribed" });
    }
    database.rows = [subscription({ expires_at: null })];
    expect(await startCheckout("price_month", "en")).toEqual({ ok: false, reason: "alreadySubscribed" });
    expect(stripe.createCheckoutSession).not.toHaveBeenCalled();
  });

  it("refuses a one-time pass that would not extend the current access", async () => {
    const refused: [string, EntitlementRow][] = [
      ["price_cycle", row({ expires_at: "2027-07-31T14:59:59Z" })],
      ["price_cycle", row({ scope: "all", expires_at: "2027-12-25T00:00:00Z" })],
      ["price_cycle", subscription({ expires_at: "2027-12-25T00:00:00Z" })],
      ["price_twelve_months", row({ expires_at: "2027-12-25T00:00:00Z" })],
    ];
    for (const [priceId, owned] of refused) {
      database.rows = [owned];
      expect(await startCheckout(priceId, "en"), `${priceId} with ${JSON.stringify(owned)}`).toEqual({ ok: false, reason: "alreadyCovered" });
    }
    expect(stripe.createCheckoutSession).not.toHaveBeenCalled();
  });

  it("still sells what the current access does not include", async () => {
    const allowed: [string, EntitlementRow][] = [
      ["price_permanent", subscription()],
      ["price_permanent", row({ expires_at: FUTURE })],
      ["price_month", row({ expires_at: FUTURE })],
      ["price_cycle", row({ expires_at: FUTURE })],
      ["price_twelve_months", row({ expires_at: "2027-07-31T14:59:59Z" })],
      ["price_cycle", row({ scope: "level:n3", expires_at: "2028-01-01T00:00:00Z" })],
      ["price_month", subscription({ expires_at: PAST })],
      ["price_month", row({ scope: "level:n3" })],
      ["price_bundle_month", row()],
      ["price_bundle_month", subscription()],
    ];
    for (const [priceId, owned] of allowed) {
      database.rows = [owned];
      expect(await startCheckout(priceId, "en"), `${priceId} with ${JSON.stringify(owned)}`).toMatchObject({ ok: true });
    }
  });

  it("does not charge when the current access cannot be read", async () => {
    database.failing = true;
    expect(await startCheckout("price_permanent", "en")).toEqual({ ok: false, reason: "failed" });
    expect(stripe.createCheckoutSession).not.toHaveBeenCalled();
  });
});

describe("openBillingPortal", () => {
  it("opens the customer that holds the subscription", async () => {
    database.rows = [row({ stripe_customer_id: "cus_one_time" }), subscription({ stripe_customer_id: "cus_subscriber" })];
    expect(await openBillingPortal("en")).toEqual({ ok: true, url: "https://portal.test/session" });
    expect(stripe.createBillingPortalSession).toHaveBeenCalledWith("cus_subscriber", expect.any(String));
  });
});
