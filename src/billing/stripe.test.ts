import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BillingFault,
  createCheckoutSession,
  expireCheckoutSession,
  fetchStripeSubscription,
  readCheckoutSession,
  readCollectedPayment,
  readPaymentIntent,
  sameCheckoutTerms,
  subscriptionEnded,
  type CheckoutInput,
  type StripeCheckoutSession,
} from "./stripe";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fake");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => Response.json({ id: "cs_1", url: "https://checkout.example/session" }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const checkoutInput: CheckoutInput = {
  priceId: "price_1",
  mode: "payment",
  userId: "user-1",
  email: "learner@example.com",
  scope: "exam:jlpt",
  customerId: null,
  successUrl: "https://gokaku.example/success",
  cancelUrl: "https://gokaku.example/cancel",
};

async function requestForm(overrides: Partial<CheckoutInput>): Promise<URLSearchParams> {
  const session = await createCheckoutSession({ ...checkoutInput, ...overrides });
  expect(session).toEqual({ id: "cs_1", url: "https://checkout.example/session" });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [target, init] = fetchMock.mock.calls[0];
  expect(target).toBe("https://api.stripe.com/v1/checkout/sessions");
  return new URLSearchParams(String(init?.body));
}

describe("createCheckoutSession", () => {
  it("creates a customer for a one-time payment without an existing customer", async () => {
    const form = await requestForm({});
    expect(form.get("customer_creation")).toBe("always");
    expect(form.get("customer_email")).toBe("learner@example.com");
    expect(form.has("customer")).toBe(false);
  });

  it("creates a customer for a one-time payment when no email is known", async () => {
    const form = await requestForm({ email: null });
    expect(form.get("customer_creation")).toBe("always");
    expect(form.has("customer_email")).toBe(false);
  });

  it("reuses an existing customer for a one-time payment without asking for a new one", async () => {
    const form = await requestForm({ customerId: "cus_1" });
    expect(form.get("customer")).toBe("cus_1");
    expect(form.has("customer_creation")).toBe(false);
    expect(form.has("customer_email")).toBe(false);
  });

  it.each([null, "cus_1"])("never sends customer_creation for a subscription with customer %s", async (customerId) => {
    const form = await requestForm({ mode: "subscription", customerId });
    expect(form.has("customer_creation")).toBe(false);
    expect(form.get("subscription_data[metadata][user_id]")).toBe("user-1");
  });
});

const session: StripeCheckoutSession = {
  id: "cs_1",
  status: "open",
  payment_status: "unpaid",
  created: 1_800_000_000,
  url: "https://checkout.example/session",
  customer: null,
  success_url: checkoutInput.successUrl,
  payment_intent: null,
  subscription: null,
  metadata: { user_id: "user-1", scope: "exam:jlpt", price_id: "price_1", duration_months: "12", source: "x" },
};

describe("sameCheckoutTerms", () => {
  it("matches the plan, term, customer and return page of an open session", () => {
    expect(sameCheckoutTerms(session, { ...checkoutInput, durationMonths: 12 })).toBe(true);
  });

  it.each([
    { name: "another price", change: { priceId: "price_2" } },
    { name: "another term", change: { durationMonths: 24 } },
    { name: "no term", change: { durationMonths: null } },
    { name: "a fixed expiry", change: { expiresAt: "2027-07-31T14:59:59.000Z" } },
    { name: "another customer", change: { customerId: "cus_1" } },
    { name: "another language", change: { successUrl: "https://gokaku.example/ja/success" } },
  ])("does not match $name", ({ change }) => {
    expect(sameCheckoutTerms(session, { ...checkoutInput, durationMonths: 12, ...change })).toBe(false);
  });
});

describe("Stripe requests before a purchase", () => {
  const answer = (status: number, body: unknown = {}) => fetchMock.mockImplementation(async () => Response.json(body, { status }));

  it("expires a session with a POST request", async () => {
    answer(200, { id: "cs_1", status: "expired" });
    expect(await expireCheckoutSession("cs_1")).toBe(true);
    const [target, init] = fetchMock.mock.calls[0];
    expect(target).toBe("https://api.stripe.com/v1/checkout/sessions/cs_1/expire");
    expect(init?.method).toBe("POST");
  });

  it("reports a session that has already finished", async () => {
    answer(400);
    expect(await expireCheckoutSession("cs_1")).toBe(false);
  });

  it.each([
    { name: "create", run: () => createCheckoutSession(checkoutInput), fault: "stripe checkout session create answered 403" },
    { name: "expire", run: () => expireCheckoutSession("cs_1"), fault: "stripe checkout session expire answered 403" },
    { name: "session read", run: () => readCheckoutSession("cs_1"), fault: "stripe checkout session read answered 403" },
    { name: "payment read", run: () => readPaymentIntent("pi_1"), fault: "stripe payment intent read answered 403" },
    { name: "charges read", run: () => readCollectedPayment({ ...session, payment_intent: "pi_1" }), fault: "stripe charges read answered 403" },
    { name: "subscription read", run: () => subscriptionEnded("sub_1"), fault: "stripe subscription read answered 403" },
  ])("names the refused $name without any id", async ({ run, fault }) => {
    answer(403, { error: { message: "The provided key does not have the required permissions" } });
    await expect(run()).rejects.toThrow(new BillingFault(fault));
  });

  it("treats a session Stripe does not know as gone", async () => {
    answer(404);
    expect(await readCheckoutSession("cs_1")).toBeNull();
  });

  it("reads the convenience store payment page", async () => {
    answer(200, {
      status: "requires_action",
      next_action: { type: "konbini_display_details", konbini_display_details: { hosted_voucher_url: "https://payments.example/voucher" } },
    });
    expect(await readPaymentIntent("pi_1")).toEqual({ status: "requires_action", voucherUrl: "https://payments.example/voucher" });
    answer(200, { status: "requires_payment_method", next_action: null });
    expect(await readPaymentIntent("pi_1")).toEqual({ status: "requires_payment_method", voucherUrl: null });
  });

  it.each([
    ["active", false],
    ["trialing", false],
    ["past_due", false],
    ["unpaid", false],
    ["incomplete", false],
    ["paused", false],
    ["canceled", true],
    ["incomplete_expired", true],
  ])("reads a subscription that is %s as ended: %s", async (status, ended) => {
    answer(200, { status });
    expect(await subscriptionEnded("sub_1")).toBe(ended);
  });

  it("reads a subscription Stripe does not know as ended", async () => {
    answer(404);
    expect(await subscriptionEnded("sub_1")).toBe(true);
  });
});

describe("readCollectedPayment", () => {
  const paid = { ...session, status: "complete", payment_status: "paid" } as const;
  const charge = (overrides: Record<string, unknown> = {}) => ({ created: 1_800_000_100, paid: true, refunded: false, ...overrides });

  it.each([
    { name: "a kept payment", charges: [charge()], expected: { paidAt: 1_800_000_100, refunded: false } },
    { name: "a full refund", charges: [charge({ refunded: true })], expected: { paidAt: 1_800_000_100, refunded: true } },
    { name: "a declined attempt before a kept payment", charges: [charge(), charge({ paid: false })], expected: { paidAt: 1_800_000_100, refunded: false } },
    { name: "a declined attempt before a full refund", charges: [charge({ refunded: true }), charge({ paid: false })], expected: { paidAt: 1_800_000_100, refunded: true } },
    { name: "no charge", charges: [], expected: { paidAt: null, refunded: false } },
  ])("reads $name", async ({ charges, expected }) => {
    fetchMock.mockImplementation(async () => Response.json({ data: charges }));
    expect(await readCollectedPayment({ ...paid, payment_intent: "pi_1" })).toEqual(expected);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.stripe.com/v1/charges?payment_intent=pi_1&limit=100");
  });

  it("looks up a subscription payment by customer since the checkout opened", async () => {
    fetchMock.mockImplementation(async () => Response.json({ data: [charge()] }));
    await readCollectedPayment({ ...paid, customer: "cus_1", subscription: "sub_1" });
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.stripe.com/v1/charges?customer=cus_1&created%5Bgte%5D=1800000000&limit=100");
  });

  it("does not look for a charge when nothing had to be paid", async () => {
    expect(await readCollectedPayment({ ...paid, payment_status: "no_payment_required", customer: "cus_1" })).toEqual({ paidAt: null, refunded: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("fetchStripeSubscription", () => {
  const periodEnd = Date.parse("2027-02-25T00:00:00.000Z") / 1000;

  it.each([
    { shape: "the subscription", payload: { current_period_end: periodEnd } },
    { shape: "the subscription item", payload: { items: { data: [{ current_period_end: periodEnd }] } } },
  ])("reads the period end from $shape", async ({ payload }) => {
    fetchMock.mockImplementation(async () => Response.json({ status: "active", ended_at: null, ...payload }));
    expect(await fetchStripeSubscription("sub_1")).toEqual({ status: "active", periodEnd: "2027-02-25T00:00:00.000Z", endedAt: null });
  });

  it("reports when the key may not read subscriptions", async () => {
    fetchMock.mockImplementation(async () => Response.json({ error: { type: "invalid_request_error" } }, { status: 403 }));
    expect(await fetchStripeSubscription("sub_1")).toBe("forbidden");
  });

  it.each([
    { name: "an error response", reply: () => Response.json({ error: { type: "api_error" } }, { status: 500 }) },
    { name: "a body without a status", reply: () => Response.json({}) },
  ])("returns nothing for $name", async ({ reply }) => {
    fetchMock.mockImplementation(async () => reply());
    expect(await fetchStripeSubscription("sub_1")).toBeNull();
  });
});
