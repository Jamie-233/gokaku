import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCheckoutSession } from "./stripe";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fake");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => Response.json({ url: "https://checkout.example/session" }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function requestForm(overrides: Partial<Parameters<typeof createCheckoutSession>[0]>): Promise<URLSearchParams> {
  const url = await createCheckoutSession({
    priceId: "price_1",
    mode: "payment",
    userId: "user-1",
    email: "learner@example.com",
    scope: "exam:jlpt",
    customerId: null,
    successUrl: "https://gokaku.example/success",
    cancelUrl: "https://gokaku.example/cancel",
    ...overrides,
  });
  expect(url).toBe("https://checkout.example/session");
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
