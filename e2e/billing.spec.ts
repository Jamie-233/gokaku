import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };

function signStripePayload(payload: string, secret: string, timestamp: number): string {
  const digest = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${payload}`, "utf8")
    .digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

test("pricing page displays checkout statuses and guides unauthenticated visitors to sign in", async ({ page }) => {
  await page.goto("/en/pricing?checkout=canceled");
  await expect(page.getByRole("status")).toHaveText(en.pricing.checkoutCanceled);

  await page.goto("/en/pricing?checkout=success");
  await expect(page.getByRole("status")).toHaveText(en.pricing.checkoutPending);

  const signInLinks = page.getByRole("link", { name: en.pricing.ctaSignIn });
  const linkCount = await signInLinks.count();
  if (linkCount > 0) {
    await signInLinks.first().click();
    await expect(page).toHaveURL(/\/(?:en\/)?login\?next=(?:%2F|\/)en(?:%2F|\/)pricing/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.account.loginTitle);
  }
});

test("Stripe webhook enforces HMAC signature verification and handles test-mode events", async ({ request }) => {
  const invalidResponse = await request.post("/api/stripe/webhook", {
    headers: {
      "content-type": "application/json",
      "stripe-signature": "t=1700000000,v1=deadbeef",
    },
    data: JSON.stringify({ id: "evt_invalid", type: "ping", data: { object: {} } }),
  });

  expect([400, 503]).toContain(invalidResponse.status());

  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (secret && invalidResponse.status() === 400) {
    const payload = JSON.stringify({
      id: `evt_e2e_ping_${Date.now()}`,
      type: "e2e.ping",
      data: { object: {} },
    });
    const signature = signStripePayload(payload, secret, Math.floor(Date.now() / 1000));
    const validResponse = await request.post("/api/stripe/webhook", {
      headers: {
        "content-type": "application/json",
        "stripe-signature": signature,
      },
      data: payload,
    });
    expect(validResponse.status()).toBe(200);
    const body = (await validResponse.json()) as { received?: boolean; outcome?: string };
    expect(body).toEqual({ received: true, outcome: "ignored" });
  }
});

test("signed audio endpoint denies unauthenticated requests for paid audio", async ({ request }) => {
  const response = await request.get("/api/audio/N5-LIS-0001");
  expect(response.status()).not.toBe(200);
  expect([401, 403, 404, 503]).toContain(response.status());
});
