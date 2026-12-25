import { covers, type Scope } from "@/domain/access";
import { readUserEntitlements, type UserEntitlement } from "@/server/access";
import type { createServiceClient } from "@/server/admin";
import { purchaseConflict, type PurchaseConflict } from "./membership";
import type { DisplayPlan } from "./plans";
import {
  BillingFault,
  createCheckoutSession,
  expireCheckoutSession,
  readCheckoutSession,
  readCollectedPayment,
  readPaymentIntent,
  sameCheckoutTerms,
  subscriptionEnded,
  type CheckoutInput,
  type StripeCheckoutSession,
} from "./stripe";
import { createSupabaseWebhookStore, processStripeEvent, type WebhookOutcome } from "./webhook";

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;

export type SellablePlan = DisplayPlan & { priceId: string };

export type CheckoutBuyer = Pick<CheckoutInput, "userId" | "email" | "successUrl" | "cancelUrl" | "attribution">;

export type CheckoutRefusal = "subscriptionOpen" | "paymentPending" | PurchaseConflict;

export type CheckoutOutcome =
  | { ok: true; url: string }
  | { ok: false; reason: "failed" | CheckoutRefusal; voucherUrl?: string | null };

type EarlierCheckout =
  | { state: "closed"; subscriptionId: string | null }
  | { state: "open"; session: StripeCheckoutSession }
  | { state: "pending"; voucherUrl: string | null };

const FAILED_PAYMENT_STATUSES = new Set(["requires_payment_method", "canceled"]);

async function readReservation(service: ServiceClient, userId: string, scope: Scope): Promise<string | null> {
  const { data, error } = await service
    .from("checkout_reservations")
    .select("checkout_session_id")
    .eq("user_id", userId)
    .eq("scope", scope)
    .maybeSingle();
  if (error) throw new BillingFault(`checkout_reservations read failed with ${error.code || "unknown"}`);
  return data ? (data.checkout_session_id as string) : null;
}

async function replaceReservation(
  service: ServiceClient,
  { userId, scope }: Pick<CheckoutInput, "userId" | "scope">,
  earlierId: string | null,
  sessionId: string,
): Promise<boolean> {
  const reservations = service.from("checkout_reservations");
  const { data, error } = earlierId
    ? await reservations
        .update({ checkout_session_id: sessionId })
        .eq("user_id", userId)
        .eq("scope", scope)
        .eq("checkout_session_id", earlierId)
        .select("checkout_session_id")
    : await reservations
        .upsert({ user_id: userId, scope, checkout_session_id: sessionId }, { onConflict: "user_id,scope", ignoreDuplicates: true })
        .select("checkout_session_id");
  if (error) throw new BillingFault(`checkout_reservations write failed with ${error.code || "unknown"}`);
  return data.length > 0;
}

async function hasEntitlement(service: ServiceClient, sessionId: string): Promise<boolean> {
  const { data, error } = await service.from("entitlements").select("id").eq("stripe_checkout_session_id", sessionId).maybeSingle();
  if (error) throw new BillingFault(`entitlements read failed with ${error.code || "unknown"}`);
  return data !== null;
}

async function grantPaidCheckout(session: StripeCheckoutSession): Promise<void> {
  const payment = await readCollectedPayment(session);
  if (payment.refunded) return;
  const store = createSupabaseWebhookStore();
  const event = {
    id: `recovered_${session.id}`,
    type: "checkout.session.completed",
    created: payment.paidAt ?? session.created,
    data: { object: { ...session } },
  };
  const outcome: WebhookOutcome | null = store && (await processStripeEvent(event, store).catch(() => null));
  if (outcome === null || outcome === "ignored") throw new BillingFault("a paid checkout could not be granted");
}

async function settleEarlierCheckout(service: ServiceClient, sessionId: string): Promise<EarlierCheckout> {
  const session = await readCheckoutSession(sessionId);
  if (session?.status === "open") return { state: "open", session };
  if (session?.status === "complete" && session.payment_status === "unpaid") {
    const payment = session.payment_intent ? await readPaymentIntent(session.payment_intent) : null;
    if (payment && !FAILED_PAYMENT_STATUSES.has(payment.status)) return { state: "pending", voucherUrl: payment.voucherUrl };
  } else if (session?.status === "complete" && !(await hasEntitlement(service, sessionId))) {
    await grantPaidCheckout(session);
  }
  return { state: "closed", subscriptionId: session?.subscription ?? null };
}

function reusableUrl(session: StripeCheckoutSession | null, input: CheckoutInput): string | null {
  return session?.status === "open" && session.url && sameCheckoutTerms(session, input) ? session.url : null;
}

async function hasOpenSubscription(rows: readonly UserEntitlement[], scope: Scope, earlier: EarlierCheckout): Promise<boolean> {
  const owned = rows.filter((row) => covers(row.scope, scope)).map((row) => row.stripeSubscriptionId);
  const ids = new Set([...owned, earlier.state === "closed" ? earlier.subscriptionId : null].filter((id) => id !== null));
  return (await Promise.all([...ids].map(subscriptionEnded))).includes(false);
}

async function joinCurrentCheckout(service: ServiceClient, input: CheckoutInput): Promise<CheckoutOutcome> {
  const sessionId = await readReservation(service, input.userId, input.scope);
  const url = sessionId ? reusableUrl(await readCheckoutSession(sessionId), input) : null;
  return url ? { ok: true, url } : { ok: false, reason: "failed" };
}

async function decideCheckout(service: ServiceClient, plan: SellablePlan, buyer: CheckoutBuyer): Promise<CheckoutOutcome> {
  const earlierId = await readReservation(service, buyer.userId, plan.scope);
  const earlier: EarlierCheckout = earlierId
    ? await settleEarlierCheckout(service, earlierId)
    : { state: "closed", subscriptionId: null };
  const entitlements = await readUserEntitlements(buyer.userId);
  if (!entitlements) throw new BillingFault("entitlements could not be read");
  const conflict = purchaseConflict(plan, entitlements, new Date());
  if (conflict) return { ok: false, reason: conflict };
  if (earlier.state === "pending") return { ok: false, reason: "paymentPending", voucherUrl: earlier.voucherUrl };

  const { priceId, mode, scope, expiresAt, durationMonths } = plan;
  const customerId = entitlements.find((row) => row.stripeCustomerId)?.stripeCustomerId ?? null;
  const input: CheckoutInput = { ...buyer, priceId, mode, scope, expiresAt, durationMonths, customerId };
  if (earlier.state === "open") {
    const url = reusableUrl(earlier.session, input);
    if (url) return { ok: true, url };
    if (!(await expireCheckoutSession(earlier.session.id))) return { ok: false, reason: "failed" };
  }
  if (mode === "subscription" && (await hasOpenSubscription(entitlements, scope, earlier))) return { ok: false, reason: "subscriptionOpen" };

  const created = await createCheckoutSession(input);
  if (await replaceReservation(service, input, earlierId, created.id)) return { ok: true, url: created.url };
  await expireCheckoutSession(created.id);
  return joinCurrentCheckout(service, input);
}

export async function openCheckout(service: ServiceClient, plan: SellablePlan, buyer: CheckoutBuyer): Promise<CheckoutOutcome> {
  try {
    return await decideCheckout(service, plan, buyer);
  } catch (error) {
    console.error(`checkout not opened: ${error instanceof BillingFault ? error.message : "unexpected error"}`);
    return { ok: false, reason: "failed" };
  }
}
