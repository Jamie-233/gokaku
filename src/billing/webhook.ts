import { parseScope, type Scope } from "@/domain/access";
import { createServiceClient } from "@/server/admin";
import { passKeyOfScope } from "./plans";
import { fetchStripeSubscriptionPeriodEnd } from "./stripe";

export type StripeEvent = {
  id: string;
  type: string;
  created?: number;
  data: {
    object: Record<string, unknown>;
  };
};

export type CheckoutEntitlementUpdate = {
  userId: string;
  scope: Scope;
  expiresAt: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  stripeCheckoutSessionId: string;
};

export type SubscriptionEntitlementUpdate = {
  userId: string | null;
  scope: Scope | null;
  expiresAt: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string;
};

export type StripeWebhookStore = {
  hasProcessedEvent(eventId: string): Promise<boolean>;
  recordEvent(eventId: string, type: string): Promise<void>;
  upsertCheckoutEntitlement(input: CheckoutEntitlementUpdate): Promise<void>;
  upsertSubscriptionEntitlement(input: SubscriptionEntitlementUpdate): Promise<void>;
  fetchSubscriptionPeriodEnd(subscriptionId: string): Promise<string | null>;
};

export type WebhookOutcome = "processed" | "duplicate" | "ignored";

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asUnixIso(value: unknown): string | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? new Date(value * 1000).toISOString()
    : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function subscriptionPeriodEnd(object: Record<string, unknown>): string | null {
  const direct = asUnixIso(object.current_period_end);
  if (direct) return direct;
  const items = asRecord(object.items);
  const data = Array.isArray(items?.data) ? items.data : [];
  const first = asRecord(data[0]);
  return asUnixIso(first?.current_period_end);
}

function oneTimeExpiresAt(metadata: Record<string, unknown> | null, purchasedAt: Date): string | null {
  const rawExpires = asString(metadata?.expires_at);
  if (rawExpires) {
    const parsed = Date.parse(rawExpires);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  }
  const rawMonths = asString(metadata?.duration_months);
  if (rawMonths && /^[1-9][0-9]*$/.test(rawMonths)) {
    const months = Number.parseInt(rawMonths, 10);
    if (months >= 1 && months <= 60) {
      const expiry = new Date(purchasedAt.getTime());
      expiry.setUTCMonth(expiry.getUTCMonth() + months);
      return expiry.toISOString();
    }
  }
  return null;
}

function requirePeriodEnd(expiresAt: string | null): string {
  if (!expiresAt) throw new Error("subscription period end unavailable");
  return expiresAt;
}

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["active", "trialing"]);

export async function processStripeEvent(
  event: StripeEvent,
  store: StripeWebhookStore,
  now = new Date(),
): Promise<WebhookOutcome> {
  if (await store.hasProcessedEvent(event.id)) return "duplicate";

  const object = event.data.object;
  const occurredAt = new Date(asUnixIso(event.created) ?? now);

  if (event.type === "checkout.session.completed") {
    const paymentStatus = asString(object.payment_status);
    if (paymentStatus !== "paid" && paymentStatus !== "no_payment_required") {
      await store.recordEvent(event.id, event.type);
      return "ignored";
    }
    const metadata = asRecord(object.metadata);
    const userId = asString(metadata?.user_id) ?? asString(object.client_reference_id);
    const rawScope = asString(metadata?.scope);
    const scope = rawScope ? parseScope(rawScope) : null;
    const sessionId = asString(object.id);
    if (!userId || !scope || !sessionId) {
      await store.recordEvent(event.id, event.type);
      return "ignored";
    }
    const mode = asString(object.mode);
    const stripeCustomerId = asString(object.customer);
    const stripeSubscriptionId = mode === "subscription" ? asString(object.subscription) : null;
    const expiresAt =
      mode === "subscription"
        ? requirePeriodEnd(stripeSubscriptionId ? await store.fetchSubscriptionPeriodEnd(stripeSubscriptionId) : null)
        : oneTimeExpiresAt(metadata, occurredAt);

    await store.upsertCheckoutEntitlement({
      userId,
      scope,
      expiresAt,
      stripeCustomerId,
      stripeSubscriptionId,
      stripeCheckoutSessionId: sessionId,
    });
    await store.recordEvent(event.id, event.type);
    return "processed";
  }

  if (
    event.type === "customer.subscription.created" ||
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    const subscriptionId = asString(object.id);
    if (!subscriptionId) {
      await store.recordEvent(event.id, event.type);
      return "ignored";
    }
    const metadata = asRecord(object.metadata);
    const userId = asString(metadata?.user_id);
    const rawScope = asString(metadata?.scope);
    const scope = rawScope ? parseScope(rawScope) : null;
    const status = asString(object.status);
    const stripeCustomerId = asString(object.customer);
    const expiresAt =
      event.type !== "customer.subscription.deleted" && status && ACTIVE_SUBSCRIPTION_STATUSES.has(status)
        ? requirePeriodEnd(subscriptionPeriodEnd(object) ?? (await store.fetchSubscriptionPeriodEnd(subscriptionId)))
        : (asUnixIso(object.ended_at) ?? occurredAt.toISOString());

    await store.upsertSubscriptionEntitlement({
      userId,
      scope,
      expiresAt,
      stripeCustomerId,
      stripeSubscriptionId: subscriptionId,
    });
    await store.recordEvent(event.id, event.type);
    return "processed";
  }

  if (event.type === "invoice.paid") {
    const subscriptionId = asString(object.subscription);
    if (!subscriptionId) {
      await store.recordEvent(event.id, event.type);
      return "ignored";
    }
    const lines = asRecord(object.lines);
    const lineItems = Array.isArray(lines?.data) ? lines.data : [];
    const firstLine = asRecord(lineItems[0]);
    const period = asRecord(firstLine?.period);
    const expiresAt = asUnixIso(period?.end) ?? (await store.fetchSubscriptionPeriodEnd(subscriptionId));
    if (!expiresAt) {
      await store.recordEvent(event.id, event.type);
      return "ignored";
    }
    await store.upsertSubscriptionEntitlement({
      userId: null,
      scope: null,
      expiresAt,
      stripeCustomerId: asString(object.customer),
      stripeSubscriptionId: subscriptionId,
    });
    await store.recordEvent(event.id, event.type);
    return "processed";
  }

  await store.recordEvent(event.id, event.type);
  return "ignored";
}

function throwOnError(operation: string, error: { code?: string } | null): void {
  if (error) throw new Error(`${operation} failed: ${error.code || "unknown"}`);
}

export function createSupabaseWebhookStore(): StripeWebhookStore | null {
  const service = createServiceClient();
  if (!service) return null;

  return {
    async hasProcessedEvent(eventId) {
      const { data, error } = await service.from("stripe_events").select("id").eq("id", eventId).maybeSingle();
      throwOnError("stripe event lookup", error);
      return Boolean(data);
    },
    async recordEvent(eventId, type) {
      const { error } = await service
        .from("stripe_events")
        .upsert({ id: eventId, type }, { onConflict: "id", ignoreDuplicates: true });
      throwOnError("stripe event record", error);
    },
    async upsertCheckoutEntitlement(input) {
      if (input.stripeSubscriptionId) {
        const { data: existing, error: lookupError } = await service
          .from("entitlements")
          .select("id")
          .eq("stripe_subscription_id", input.stripeSubscriptionId)
          .maybeSingle();
        throwOnError("checkout entitlement lookup", lookupError);
        if (existing) {
          const { error: updateError } = await service
            .from("entitlements")
            .update({
              scope: input.scope,
              expires_at: input.expiresAt,
              stripe_customer_id: input.stripeCustomerId,
              stripe_checkout_session_id: input.stripeCheckoutSessionId,
            })
            .eq("id", existing.id);
          throwOnError("checkout entitlement update", updateError);
          return;
        }
      }
      const { error } = await service.from("entitlements").upsert(
        {
          user_id: input.userId,
          scope: input.scope,
          expires_at: input.expiresAt,
          stripe_customer_id: input.stripeCustomerId,
          stripe_subscription_id: input.stripeSubscriptionId,
          stripe_checkout_session_id: input.stripeCheckoutSessionId,
        },
        { onConflict: "stripe_checkout_session_id" },
      );
      throwOnError("checkout entitlement upsert", error);
    },
    async upsertSubscriptionEntitlement(input) {
      const { data: existing, error: lookupError } = await service
        .from("entitlements")
        .select("id")
        .eq("stripe_subscription_id", input.stripeSubscriptionId)
        .maybeSingle();
      throwOnError("subscription entitlement lookup", lookupError);
      if (existing) {
        const patch: Record<string, string | null> = { expires_at: input.expiresAt };
        if (input.scope) patch.scope = input.scope;
        if (input.stripeCustomerId) patch.stripe_customer_id = input.stripeCustomerId;
        const { error: updateError } = await service.from("entitlements").update(patch).eq("id", existing.id);
        throwOnError("subscription entitlement update", updateError);
        return;
      }
      if (!input.userId || !input.scope) return;
      const { error: insertError } = await service.from("entitlements").insert({
        user_id: input.userId,
        scope: input.scope,
        expires_at: input.expiresAt,
        stripe_customer_id: input.stripeCustomerId,
        stripe_subscription_id: input.stripeSubscriptionId,
      });
      throwOnError("subscription entitlement insert", insertError);
    },
    fetchSubscriptionPeriodEnd: fetchStripeSubscriptionPeriodEnd,
  };
}

export type PurchaseAnalytics = {
  userId: string;
  properties: Record<string, string | number | null>;
};

export function purchaseAnalytics(event: StripeEvent): PurchaseAnalytics | null {
  if (event.type !== "checkout.session.completed") return null;
  const object = event.data.object;
  const paymentStatus = asString(object.payment_status);
  if (paymentStatus !== "paid" && paymentStatus !== "no_payment_required") return null;
  const metadata = asRecord(object.metadata);
  const userId = asString(metadata?.user_id) ?? asString(object.client_reference_id);
  if (!userId) return null;
  const amount = typeof object.amount_total === "number" ? object.amount_total : null;
  const scope = asString(metadata?.scope);
  const parsedScope = scope ? parseScope(scope) : null;
  return {
    userId,
    properties: {
      exam: parsedScope ? passKeyOfScope(parsedScope) : null,
      scope,
      mode: asString(object.mode),
      currency: asString(object.currency),
      amount_minor: amount,
      source: asString(metadata?.source) ?? "unknown",
      medium: asString(metadata?.medium),
      campaign: asString(metadata?.campaign),
      country: asString(metadata?.country),
    },
  };
}
