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

export class BillingFault extends Error {}

function stripeFault(action: string, response: Response | null): BillingFault {
  return new BillingFault(`stripe ${action} answered ${response?.status ?? "nothing"}`);
}

async function stripeRead<T>(resource: string, path: string): Promise<T | null> {
  const response = await stripeFetch(path);
  if (response?.status === 404) return null;
  if (!response?.ok) throw stripeFault(`${resource} read`, response);
  return (await response.json()) as T;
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

const ENDED_SUBSCRIPTION_STATUSES = new Set(["canceled", "incomplete_expired"]);

export async function subscriptionEnded(subscriptionId: string): Promise<boolean> {
  const subscription = await stripeRead<{ status: string }>("subscription", `/subscriptions/${encodeURIComponent(subscriptionId)}`);
  return subscription === null || ENDED_SUBSCRIPTION_STATUSES.has(subscription.status);
}

export type CheckoutInput = {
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
};

export type StripeCheckoutSession = {
  id: string;
  status: "open" | "complete" | "expired";
  payment_status: "paid" | "unpaid" | "no_payment_required";
  created: number;
  url: string | null;
  customer: string | null;
  success_url: string | null;
  payment_intent: string | null;
  subscription: string | null;
  metadata: Record<string, string> | null;
};

function checkoutTerms(input: CheckoutInput): Record<string, string> {
  const terms: Record<string, string> = { price_id: input.priceId };
  if (input.mode === "payment" && input.expiresAt) terms.expires_at = input.expiresAt;
  else if (input.mode === "payment" && input.durationMonths) terms.duration_months = String(input.durationMonths);
  return terms;
}

export function sameCheckoutTerms(session: StripeCheckoutSession, input: CheckoutInput): boolean {
  const terms = checkoutTerms(input);
  return (
    session.success_url === input.successUrl &&
    session.customer === input.customerId &&
    ["price_id", "expires_at", "duration_months"].every((key) => session.metadata?.[key] === terms[key])
  );
}

export async function createCheckoutSession(input: CheckoutInput): Promise<{ id: string; url: string }> {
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
  for (const [key, value] of Object.entries(checkoutTerms(input))) form[`metadata[${key}]`] = value;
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
  const response = await stripeFetch("/checkout/sessions", { method: "POST", form });
  if (!response?.ok) throw stripeFault("checkout session create", response);
  const { id, url } = (await response.json()) as StripeCheckoutSession;
  if (!id || !url) throw new BillingFault("stripe checkout session has no page");
  return { id, url };
}

export async function readCheckoutSession(sessionId: string): Promise<StripeCheckoutSession | null> {
  return stripeRead("checkout session", `/checkout/sessions/${encodeURIComponent(sessionId)}`);
}

export async function expireCheckoutSession(sessionId: string): Promise<boolean> {
  const response = await stripeFetch(`/checkout/sessions/${encodeURIComponent(sessionId)}/expire`, { method: "POST" });
  if (response?.status === 400) return false;
  if (!response?.ok) throw stripeFault("checkout session expire", response);
  return true;
}

export type PendingPayment = { status: string; voucherUrl: string | null };

type StripePaymentIntentPayload = {
  status: string;
  next_action?: { konbini_display_details?: { hosted_voucher_url?: string | null } | null } | null;
};

export async function readPaymentIntent(paymentIntentId: string): Promise<PendingPayment | null> {
  const payment = await stripeRead<StripePaymentIntentPayload>("payment intent", `/payment_intents/${encodeURIComponent(paymentIntentId)}`);
  return payment && { status: payment.status, voucherUrl: payment.next_action?.konbini_display_details?.hosted_voucher_url ?? null };
}

export type CollectedPayment = { paidAt: number | null; refunded: boolean };

function sessionChargesQuery(session: StripeCheckoutSession): Record<string, string> | null {
  if (session.payment_status === "no_payment_required") return null;
  if (session.payment_intent) return { payment_intent: session.payment_intent };
  return session.customer ? { customer: session.customer, "created[gte]": String(session.created) } : null;
}

export async function readCollectedPayment(session: StripeCheckoutSession): Promise<CollectedPayment> {
  const query = sessionChargesQuery(session);
  if (!query) return { paidAt: null, refunded: false };
  const charges = await stripeRead<{ data: { created: number; paid: boolean; refunded: boolean }[] }>(
    "charges",
    `/charges?${new URLSearchParams({ ...query, limit: "100" })}`,
  );
  const paid = (charges?.data ?? []).filter((charge) => charge.paid);
  return { paidAt: paid[0]?.created ?? null, refunded: paid.length > 0 && paid.every((charge) => charge.refunded) };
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
