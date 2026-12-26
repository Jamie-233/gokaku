import { parseScope, type Scope } from "@/domain/access";
import { createServiceClient } from "@/server/admin";
import { passKeyOfScope } from "./plans";
import { fetchStripeSubscription, parseStripeSubscription, unixToIso, type StripeSubscriptionState } from "./stripe";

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
  recordEvent(eventId: string, type: string): Promise<boolean>;
  upsertCheckoutEntitlement(input: CheckoutEntitlementUpdate): Promise<void>;
  upsertSubscriptionEntitlement(input: SubscriptionEntitlementUpdate): Promise<void>;
  fetchSubscription(subscriptionId: string): Promise<StripeSubscriptionState | "forbidden" | null>;
};

export type WebhookOutcome = "processed" | "duplicate" | "ignored";

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function invoiceSubscriptionId(invoice: Record<string, unknown>): string | null {
  const legacyId = asString(invoice.subscription);
  if (legacyId) return legacyId;
  const details = asRecord(asRecord(invoice.parent)?.subscription_details);
  if (!details) return null;
  const subscriptionId = asString(details.subscription);
  if (!subscriptionId) throw new Error("invoice subscription id unavailable");
  return subscriptionId;
}

function isPaidCheckout(event: StripeEvent): boolean {
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return false;
  const paymentStatus = asString(event.data.object.payment_status);
  return paymentStatus === "paid" || paymentStatus === "no_payment_required";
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

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["active", "trialing"]);

async function requireSubscription(
  store: StripeWebhookStore,
  subscriptionId: string | null,
  stateInEvent: StripeSubscriptionState | null = null,
): Promise<StripeSubscriptionState> {
  const fetched = subscriptionId ? await store.fetchSubscription(subscriptionId) : null;
  const subscription = fetched === "forbidden" ? stateInEvent : fetched;
  if (!subscription) throw new Error("subscription unavailable");
  return subscription;
}

function activeUntil(subscription: StripeSubscriptionState): string | null {
  if (!ACTIVE_SUBSCRIPTION_STATUSES.has(subscription.status)) return null;
  if (!subscription.periodEnd) throw new Error("subscription period end unavailable");
  return subscription.periodEnd;
}

function subscriptionExpiresAt(subscription: StripeSubscriptionState, occurredAt: Date): string {
  return activeUntil(subscription) ?? subscription.endedAt ?? occurredAt.toISOString();
}

export async function processStripeEvent(
  event: StripeEvent,
  store: StripeWebhookStore,
  now = new Date(),
): Promise<WebhookOutcome> {
  if (await store.hasProcessedEvent(event.id)) return "duplicate";

  const object = event.data.object;
  const occurredAt = new Date(unixToIso(event.created) ?? now);

  if (isPaidCheckout(event)) {
    const metadata = asRecord(object.metadata);
    const userId = asString(metadata?.user_id) ?? asString(object.client_reference_id);
    const rawScope = asString(metadata?.scope);
    const scope = rawScope ? parseScope(rawScope) : null;
    const sessionId = asString(object.id);
    if (!userId || !scope || !sessionId) {
      return (await store.recordEvent(event.id, event.type)) ? "ignored" : "duplicate";
    }
    const mode = asString(object.mode);
    const stripeCustomerId = asString(object.customer);
    const stripeSubscriptionId = mode === "subscription" ? asString(object.subscription) : null;
    const expiresAt =
      mode === "subscription"
        ? subscriptionExpiresAt(await requireSubscription(store, stripeSubscriptionId), occurredAt)
        : oneTimeExpiresAt(metadata, occurredAt);

    await store.upsertCheckoutEntitlement({
      userId,
      scope,
      expiresAt,
      stripeCustomerId,
      stripeSubscriptionId,
      stripeCheckoutSessionId: sessionId,
    });
    return (await store.recordEvent(event.id, event.type)) ? "processed" : "duplicate";
  }

  if (
    event.type === "customer.subscription.created" ||
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    const subscriptionId = asString(object.id);
    if (!subscriptionId) {
      return (await store.recordEvent(event.id, event.type)) ? "ignored" : "duplicate";
    }
    const metadata = asRecord(object.metadata);
    const userId = asString(metadata?.user_id);
    const rawScope = asString(metadata?.scope);
    const scope = rawScope ? parseScope(rawScope) : null;
    const stripeCustomerId = asString(object.customer);
    const expiresAt =
      event.type === "customer.subscription.deleted"
        ? (unixToIso(object.ended_at) ?? occurredAt.toISOString())
        : subscriptionExpiresAt(await requireSubscription(store, subscriptionId, parseStripeSubscription(object)), occurredAt);

    await store.upsertSubscriptionEntitlement({
      userId,
      scope,
      expiresAt,
      stripeCustomerId,
      stripeSubscriptionId: subscriptionId,
    });
    return (await store.recordEvent(event.id, event.type)) ? "processed" : "duplicate";
  }

  if (event.type === "invoice.paid") {
    const subscriptionId = invoiceSubscriptionId(object);
    if (!subscriptionId) {
      return (await store.recordEvent(event.id, event.type)) ? "ignored" : "duplicate";
    }
    const expiresAt = activeUntil(await requireSubscription(store, subscriptionId));
    if (!expiresAt) {
      return (await store.recordEvent(event.id, event.type)) ? "ignored" : "duplicate";
    }
    await store.upsertSubscriptionEntitlement({
      userId: null,
      scope: null,
      expiresAt,
      stripeCustomerId: asString(object.customer),
      stripeSubscriptionId: subscriptionId,
    });
    return (await store.recordEvent(event.id, event.type)) ? "processed" : "duplicate";
  }

  return (await store.recordEvent(event.id, event.type)) ? "ignored" : "duplicate";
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
      const { data, error } = await service
        .from("stripe_events")
        .upsert({ id: eventId, type }, { onConflict: "id", ignoreDuplicates: true })
        .select("id");
      throwOnError("stripe event record", error);
      return (data ?? []).length > 0;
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
        { onConflict: "stripe_checkout_session_id", ignoreDuplicates: true },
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
    fetchSubscription: fetchStripeSubscription,
  };
}

export type PurchaseAnalytics = {
  userId: string;
  properties: Record<string, string | number | null>;
};

export function purchaseAnalytics(event: StripeEvent): PurchaseAnalytics | null {
  if (!isPaidCheckout(event)) return null;
  const object = event.data.object;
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
