import { createHmac, timingSafeEqual } from "node:crypto";
import type { Attribution } from "@/analytics/attribution";
import type { Scope } from "@/domain/access";
import { parseStripePrices, type BillingMode, type DisplayPlan, type RawStripePrice } from "./plans";

const STRIPE_API_BASE = "https://api.stripe.com/v1";
const SIGNATURE_TOLERANCE_SECONDS = 300;

export function stripeSecretKey(): string | null {
  const value = process.env.STRIPE_SECRET_KEY?.trim();
  return value ? value : null;
}

export function stripeConfigured(): boolean {
  return stripeSecretKey() !== null;
}

type StripeRequestInit = { method?: "GET" | "POST"; form?: Record<string, string> };

async function stripeFetch(path: string, init: StripeRequestInit = {}): Promise<Response | null> {
  const secretKey = stripeSecretKey();
  if (!secretKey) return null;
  const headers: Record<string, string> = { Authorization: `Bearer ${secretKey}` };
  let body: string | undefined;
  if (init.form) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(init.form).toString();
  }
  return fetch(`${STRIPE_API_BASE}${path}`, {
    method: init.method ?? "GET",
    headers,
    body,
    cache: "no-store",
  });
}

async function stripeRequest<T>(path: string, init: StripeRequestInit = {}): Promise<T | null> {
  const response = await stripeFetch(path, init);
  return response?.ok ? ((await response.json()) as T) : null;
}

export async function listStripePlans(): Promise<DisplayPlan[] | null> {
  if (!stripeConfigured()) return null;
  const payload = await stripeRequest<{ data?: RawStripePrice[] }>("/prices?active=true&limit=100");
  if (!payload || !Array.isArray(payload.data)) return null;
  return parseStripePrices(payload.data);
}

export type StripeSubscriptionState = {
  status: string;
  periodEnd: string | null;
  endedAt: string | null;
};

export function unixToIso(value: unknown): string | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? new Date(value * 1000).toISOString()
    : null;
}

type StripeSubscriptionPayload = {
  status?: string;
  ended_at?: number | null;
  current_period_end?: number | null;
  items?: { data?: { current_period_end?: number | null }[] };
};

export function parseStripeSubscription(payload: StripeSubscriptionPayload): StripeSubscriptionState | null {
  if (!payload.status) return null;
  return {
    status: payload.status,
    periodEnd: unixToIso(payload.current_period_end ?? payload.items?.data?.[0]?.current_period_end),
    endedAt: unixToIso(payload.ended_at),
  };
}

export async function fetchStripeSubscription(
  subscriptionId: string,
): Promise<StripeSubscriptionState | "forbidden" | null> {
  const response = await stripeFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}`);
  if (response?.status === 403) return "forbidden";
  return response?.ok ? parseStripeSubscription((await response.json()) as StripeSubscriptionPayload) : null;
}

export async function createCheckoutSession(input: {
  priceId: string;
  mode: BillingMode;
  userId: string;
  email: string | null;
  scope: Scope;
  customerId: string | null;
  successUrl: string;
  cancelUrl: string;
  expiresAt?: string | null;
  durationMonths?: number | null;
  attribution?: Pick<Attribution, "source" | "medium" | "campaign" | "country"> | null;
}): Promise<string | null> {
  const form: Record<string, string> = {
    mode: input.mode,
    "line_items[0][price]": input.priceId,
    "line_items[0][quantity]": "1",
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    client_reference_id: input.userId,
    allow_promotion_codes: "true",
    "metadata[user_id]": input.userId,
    "metadata[scope]": input.scope,
  };
  if (input.mode === "payment" && input.expiresAt) {
    form["metadata[expires_at]"] = input.expiresAt;
  } else if (input.mode === "payment" && input.durationMonths) {
    form["metadata[duration_months]"] = String(input.durationMonths);
  }
  for (const key of ["source", "medium", "campaign", "country"] as const) {
    const value = input.attribution?.[key];
    if (value) form[`metadata[${key}]`] = value;
  }
  if (input.customerId) {
    form.customer = input.customerId;
  } else {
    if (input.email) form.customer_email = input.email;
    if (input.mode === "payment") form.customer_creation = "always";
  }
  if (input.mode === "subscription") {
    form["subscription_data[metadata][user_id]"] = input.userId;
    form["subscription_data[metadata][scope]"] = input.scope;
  }
  const payload = await stripeRequest<{ url?: string }>("/checkout/sessions", { method: "POST", form });
  return typeof payload?.url === "string" && payload.url ? payload.url : null;
}

export async function createBillingPortalSession(customerId: string, returnUrl: string): Promise<string | null> {
  const payload = await stripeRequest<{ url?: string }>("/billing_portal/sessions", {
    method: "POST",
    form: { customer: customerId, return_url: returnUrl },
  });
  return typeof payload?.url === "string" && payload.url ? payload.url : null;
}

export function verifyStripeSignature(
  payload: string,
  header: string | null,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!header || !secret) return false;
  let timestamp: number | null = null;
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const [key, value] = part.trim().split("=");
    if (key === "t" && value && /^[0-9]+$/.test(value)) {
      timestamp = Number.parseInt(value, 10);
    } else if (key === "v1" && value) {
      signatures.push(value);
    }
  }
  if (timestamp === null || signatures.length === 0) return false;
  if (Math.abs(nowSeconds - timestamp) > SIGNATURE_TOLERANCE_SECONDS) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  for (const signature of signatures) {
    if (!/^[0-9a-f]+$/i.test(signature) || signature.length !== expected.length) continue;
    const candidate = Buffer.from(signature, "hex");
    if (candidate.length === expectedBuffer.length && timingSafeEqual(candidate, expectedBuffer)) return true;
  }
  return false;
}
