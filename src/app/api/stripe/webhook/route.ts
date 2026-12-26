import { after, NextResponse } from "next/server";
import { captureUserEvent } from "@/server/analytics";
import { recordPayment } from "@/billing/purchases";
import { verifyStripeSignature } from "@/billing/stripe";
import { createSupabaseWebhookStore, processStripeEvent, purchaseAnalytics, type StripeEvent, type WebhookOutcome } from "@/billing/webhook";

export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const store = createSupabaseWebhookStore();
  if (!webhookSecret || !store) {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }

  const payload = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!verifyStripeSignature(payload, signature, webhookSecret)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  }

  const candidate = parsed as Partial<StripeEvent>;
  if (
    typeof candidate.id !== "string" ||
    typeof candidate.type !== "string" ||
    typeof candidate.data !== "object" ||
    candidate.data === null ||
    typeof candidate.data.object !== "object" ||
    candidate.data.object === null
  ) {
    return NextResponse.json({ error: "invalid_event" }, { status: 400 });
  }

  let outcome: WebhookOutcome;
  try {
    await recordPayment(candidate as StripeEvent);
    outcome = await processStripeEvent(candidate as StripeEvent, store);
  } catch {
    console.error(`stripe webhook failed: ${candidate.id} ${candidate.type}`);
    return NextResponse.json({ error: "processing_failed" }, { status: 500 });
  }
  const purchase = outcome === "processed" ? purchaseAnalytics(candidate as StripeEvent) : null;
  if (purchase) after(() => captureUserEvent("purchase_completed", purchase.userId, purchase.properties));
  return NextResponse.json({ received: true, outcome });
}
