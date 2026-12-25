"use server";

import { revalidatePath } from "next/cache";
import { fetchStripeSubscription } from "@/billing/stripe";
import { createServiceClient, isAdmin } from "@/server/admin";
import { entitlementActive } from "./view";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const FINAL_SUBSCRIPTION_STATUSES = new Set(["canceled", "incomplete_expired"]);

export type EndEntitlementFailure =
  | "forbidden"
  | "unavailable"
  | "notFound"
  | "alreadyEnded"
  | "subscriptionLive"
  | "subscriptionUnknown"
  | "failed";

export type EndEntitlementResult = { ok: true } | { ok: false; reason: EndEntitlementFailure };

async function subscriptionBlock(subscriptionId: string): Promise<"subscriptionLive" | "subscriptionUnknown" | null> {
  const subscription = await fetchStripeSubscription(subscriptionId).catch(() => null);
  if (subscription === null || subscription === "forbidden") return "subscriptionUnknown";
  return FINAL_SUBSCRIPTION_STATUSES.has(subscription.status) ? null : "subscriptionLive";
}

export async function endEntitlement(entitlementId: unknown): Promise<EndEntitlementResult> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  if (typeof entitlementId !== "string" || !UUID.test(entitlementId)) return { ok: false, reason: "notFound" };
  const service = createServiceClient();
  if (!service) return { ok: false, reason: "unavailable" };

  const { data, error } = await service
    .from("entitlements")
    .select("id, expires_at, stripe_subscription_id")
    .eq("id", entitlementId)
    .maybeSingle();
  if (error) return { ok: false, reason: "failed" };
  if (!data) return { ok: false, reason: "notFound" };
  const row = data as { id: string; expires_at: string | null; stripe_subscription_id: string | null };
  if (!entitlementActive(row.expires_at, new Date())) return { ok: false, reason: "alreadyEnded" };

  const block = row.stripe_subscription_id ? await subscriptionBlock(row.stripe_subscription_id) : null;
  if (block) return { ok: false, reason: block };

  const update = service.from("entitlements").update({ expires_at: new Date().toISOString() }).eq("id", row.id);
  const unchangedSinceRead = row.expires_at === null ? update.is("expires_at", null) : update.eq("expires_at", row.expires_at);
  const { data: ended, error: updateError } = await unchangedSinceRead.select("id");
  if (updateError || !ended || ended.length === 0) return { ok: false, reason: "failed" };

  revalidatePath("/admin");
  revalidatePath("/admin/users");
  return { ok: true };
}
