import { createServiceClient } from "@/server/admin";
import { unixToIso } from "./stripe";
import { purchaseAnalytics, type StripeEvent } from "./webhook";

const SUBSCRIPTION_CHARGE_WINDOW_MS = 24 * 60 * 60 * 1000;

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;
type PaymentWrite = (service: ServiceClient) => Promise<void>;

function idOf(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function eventTime(event: StripeEvent): string {
  return unixToIso(event.created) ?? new Date().toISOString();
}

function requireWrite(error: { code?: string } | null): void {
  if (error) throw new Error(`payment record failed: ${error.code || "unknown"}`);
}

function refundEventKey(paymentIntentId: string): string {
  return `refund:${paymentIntentId}`;
}

async function readRefundTime(service: ServiceClient, paymentIntentId: string): Promise<string | null> {
  const { data, error } = await service
    .from("stripe_events")
    .select("processed_at")
    .eq("id", refundEventKey(paymentIntentId))
    .maybeSingle();
  requireWrite(error);
  return data?.processed_at ?? null;
}

async function markPaymentIntentRefunded(service: ServiceClient, paymentIntentId: string, refundedAt: string): Promise<boolean> {
  const { data, error } = await service
    .from("purchases")
    .update({ refunded_at: refundedAt })
    .eq("stripe_payment_intent_id", paymentIntentId)
    .select("stripe_checkout_session_id");
  requireWrite(error);
  return (data ?? []).length > 0;
}

function purchaseWrite(event: StripeEvent): PaymentWrite | null {
  const purchase = purchaseAnalytics(event);
  const session = event.data.object;
  const sessionId = idOf(session.id);
  if (!purchase || !sessionId || typeof session.amount_total !== "number") return null;
  const paymentIntentId = idOf(session.payment_intent);
  const row = {
    stripe_checkout_session_id: sessionId,
    user_id: purchase.userId,
    amount_minor: session.amount_total,
    stripe_payment_intent_id: paymentIntentId,
    stripe_customer_id: idOf(session.customer),
    paid_at: eventTime(event),
  };
  return async (service) => {
    const { error } = await service.from("purchases").upsert(row, { onConflict: "stripe_checkout_session_id", ignoreDuplicates: true });
    requireWrite(error);
    if (!paymentIntentId) return;
    const refundedAt = await readRefundTime(service, paymentIntentId);
    if (refundedAt) await markPaymentIntentRefunded(service, paymentIntentId, refundedAt);
  };
}

async function markLegacySubscriptionRefunded(
  service: ServiceClient,
  customerId: string,
  chargedAt: number,
  chargeAmount: number | null,
  refundedAt: string,
): Promise<void> {
  const { data: candidates, error: lookupError } = await service
    .from("purchases")
    .select("stripe_checkout_session_id, paid_at, amount_minor")
    .eq("stripe_customer_id", customerId)
    .is("stripe_payment_intent_id", null)
    .gte("amount_minor", 1)
    .limit(2);
  requireWrite(lookupError);
  if (candidates?.length !== 1) return;

  const candidate = candidates[0];
  const paidAt = Date.parse(candidate.paid_at);
  if (!Number.isFinite(paidAt) || Math.abs(paidAt - chargedAt) > SUBSCRIPTION_CHARGE_WINDOW_MS) return;
  if (chargeAmount !== null && candidate.amount_minor !== chargeAmount) return;

  const { data: subscription, error: subscriptionError } = await service
    .from("entitlements")
    .select("stripe_checkout_session_id")
    .eq("stripe_checkout_session_id", candidate.stripe_checkout_session_id)
    .not("stripe_subscription_id", "is", null)
    .maybeSingle();
  requireWrite(subscriptionError);
  if (!subscription) return;

  const { data: customerSubscriptions, error: customerSubError } = await service
    .from("entitlements")
    .select("stripe_checkout_session_id")
    .eq("stripe_customer_id", customerId)
    .not("stripe_subscription_id", "is", null)
    .limit(2);
  requireWrite(customerSubError);
  if ((customerSubscriptions ?? []).some((row) => row.stripe_checkout_session_id !== candidate.stripe_checkout_session_id)) return;

  const { error } = await service
    .from("purchases")
    .update({ refunded_at: refundedAt })
    .eq("stripe_checkout_session_id", candidate.stripe_checkout_session_id)
    .is("refunded_at", null);
  requireWrite(error);
}

function refundWrite(event: StripeEvent): PaymentWrite | null {
  const charge = event.data.object;
  if (event.type !== "charge.refunded" || charge.refunded !== true) return null;
  const paymentIntentId = idOf(charge.payment_intent);
  const customerId = idOf(charge.customer);
  const chargedAt = Date.parse(unixToIso(charge.created) ?? "");
  const chargeAmount = typeof charge.amount === "number" ? charge.amount : null;
  const refundedAt = eventTime(event);
  return async (service) => {
    let recordedAt = refundedAt;
    if (paymentIntentId) {
      const { error } = await service.from("stripe_events").upsert(
        { id: refundEventKey(paymentIntentId), type: event.type, processed_at: refundedAt },
        { onConflict: "id", ignoreDuplicates: true },
      );
      requireWrite(error);
      const savedAt = await readRefundTime(service, paymentIntentId);
      if (!savedAt) throw new Error("payment refund record unavailable");
      recordedAt = savedAt;
      if (await markPaymentIntentRefunded(service, paymentIntentId, recordedAt)) return;
    }
    if (idOf(charge.invoice) && customerId && Number.isFinite(chargedAt)) {
      await markLegacySubscriptionRefunded(service, customerId, chargedAt, chargeAmount, recordedAt);
    }
  };
}

export async function recordPayment(event: StripeEvent): Promise<void> {
  const write = purchaseWrite(event) ?? refundWrite(event);
  if (!write) return;
  const service = createServiceClient();
  if (!service) throw new Error("payment record unavailable");
  await write(service);
}
