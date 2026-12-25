import { after } from "next/server";
import { createServiceClient } from "@/server/admin";
import { unixToIso } from "./stripe";
import { purchaseAnalytics, type StripeEvent } from "./webhook";

const SUBSCRIPTION_CHARGE_WINDOW_MS = 24 * 60 * 60 * 1000;

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;
type PaymentWrite = (service: ServiceClient) => Promise<{ code?: string } | null>;

function idOf(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function eventTime(event: StripeEvent): string {
  return unixToIso(event.created) ?? new Date().toISOString();
}

function purchaseWrite(event: StripeEvent): PaymentWrite | null {
  const purchase = purchaseAnalytics(event);
  const session = event.data.object;
  const sessionId = idOf(session.id);
  if (!purchase || !sessionId || typeof session.amount_total !== "number") return null;
  const row = {
    stripe_checkout_session_id: sessionId,
    user_id: purchase.userId,
    amount_minor: session.amount_total,
    stripe_payment_intent_id: idOf(session.payment_intent),
    stripe_customer_id: idOf(session.customer),
    paid_at: eventTime(event),
  };
  return async (service) =>
    (await service.from("purchases").upsert(row, { onConflict: "stripe_checkout_session_id", ignoreDuplicates: true })).error;
}

function refundWrite(event: StripeEvent): PaymentWrite | null {
  const charge = event.data.object;
  if (event.type !== "charge.refunded" || charge.refunded !== true) return null;
  const refund = { refunded_at: eventTime(event) };
  const paymentIntentId = idOf(charge.payment_intent);
  const customerId = idOf(charge.customer);
  const chargedAt = Date.parse(unixToIso(charge.created) ?? "");
  return async (service) => {
    if (paymentIntentId) {
      const { data, error } = await service
        .from("purchases")
        .update(refund)
        .eq("stripe_payment_intent_id", paymentIntentId)
        .select("stripe_checkout_session_id");
      if (error || (data ?? []).length > 0) return error;
    }
    if (!customerId || Number.isNaN(chargedAt)) return null;
    const { error } = await service
      .from("purchases")
      .update(refund)
      .eq("stripe_customer_id", customerId)
      .is("stripe_payment_intent_id", null)
      .gte("paid_at", new Date(chargedAt - SUBSCRIPTION_CHARGE_WINDOW_MS).toISOString())
      .lte("paid_at", new Date(chargedAt + SUBSCRIPTION_CHARGE_WINDOW_MS).toISOString());
    return error;
  };
}

export function recordPayment(event: StripeEvent): void {
  const write = purchaseWrite(event) ?? refundWrite(event);
  if (!write) return;
  after(async () => {
    try {
      const service = createServiceClient();
      const error = service ? await write(service) : null;
      if (error) console.error(`payment record failed: ${event.id} ${error.code || "unknown"}`);
    } catch {
      console.error(`payment record failed: ${event.id}`);
    }
  });
}
