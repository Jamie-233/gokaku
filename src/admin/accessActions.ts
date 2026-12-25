"use server";

import { revalidatePath } from "next/cache";
import { supabaseServiceConfig } from "@/auth/config";
import { fetchStripeSubscription } from "@/billing/stripe";
import { createServiceClient, isAdmin } from "@/server/admin";
import { openToken, sealToken } from "@/server/tokenCipher";
import { entitlementActive } from "./view";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const FINAL_SUBSCRIPTION_STATUSES = new Set(["canceled", "incomplete_expired"]);

export type ShownEntitlement = { id: string; userId: string; expiresAt: string | null };

type EndedEntitlement = ShownEntitlement & { endedAt: string };

export type AccessRefusal =
  | { ok: false; reason: "changed"; expiresAt: string | null }
  | {
      ok: false;
      reason: "forbidden" | "unavailable" | "notFound" | "alreadyEnded" | "subscriptionLive" | "subscriptionUnknown" | "failed";
    };

export type EndEntitlementResult = { ok: true; restoreToken: string } | AccessRefusal;

export type RestoreEntitlementResult = { ok: true } | AccessRefusal;

function parseShown(value: unknown): ShownEntitlement | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, userId, expiresAt } = value as Record<string, unknown>;
  if (typeof id !== "string" || !UUID.test(id) || typeof userId !== "string" || !UUID.test(userId)) return null;
  if (expiresAt !== null && (typeof expiresAt !== "string" || Number.isNaN(Date.parse(expiresAt)))) return null;
  return { id, userId, expiresAt };
}

async function subscriptionBlock(subscriptionId: string): Promise<"subscriptionLive" | "subscriptionUnknown" | null> {
  const subscription = await fetchStripeSubscription(subscriptionId).catch(() => null);
  if (subscription === null || subscription === "forbidden") return "subscriptionUnknown";
  return FINAL_SUBSCRIPTION_STATUSES.has(subscription.status) ? null : "subscriptionLive";
}

async function replaceEndDate({ id, userId, expiresAt }: ShownEntitlement, next: string | null): Promise<{ ok: true } | AccessRefusal> {
  const service = createServiceClient();
  if (!service) return { ok: false, reason: "unavailable" };
  const read = () =>
    service.from("entitlements").select("expires_at, stripe_subscription_id").eq("id", id).eq("user_id", userId).maybeSingle();

  const { data: row, error: readError } = await read();
  if (readError) return { ok: false, reason: "failed" };
  if (!row) return { ok: false, reason: "notFound" };
  const block = row.stripe_subscription_id ? await subscriptionBlock(String(row.stripe_subscription_id)) : null;
  if (block) return { ok: false, reason: block };

  const update = service.from("entitlements").update({ expires_at: next }).eq("id", id).eq("user_id", userId);
  const unchanged = expiresAt === null ? update.is("expires_at", null) : update.eq("expires_at", expiresAt);
  const { data: replaced, error: updateError } = await unchanged.select("id");
  if (updateError) return { ok: false, reason: "failed" };
  if (replaced.length === 0) {
    const { data: current, error: currentError } = await read();
    if (currentError) return { ok: false, reason: "failed" };
    return current ? { ok: false, reason: "changed", expiresAt: current.expires_at as string | null } : { ok: false, reason: "notFound" };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/users");
  return { ok: true };
}

export async function endEntitlement(shown: ShownEntitlement): Promise<EndEntitlementResult> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  const entitlement = parseShown(shown);
  if (!entitlement) return { ok: false, reason: "notFound" };
  const now = new Date();
  if (!entitlementActive(entitlement.expiresAt, now)) return { ok: false, reason: "alreadyEnded" };
  const secret = supabaseServiceConfig()?.serviceRoleKey;
  if (!secret) return { ok: false, reason: "unavailable" };

  const ended: EndedEntitlement = { ...entitlement, endedAt: now.toISOString() };
  const result = await replaceEndDate(entitlement, ended.endedAt);
  return result.ok ? { ok: true, restoreToken: sealToken(JSON.stringify(ended), secret) } : result;
}

export async function restoreEntitlement(restoreToken: string): Promise<RestoreEntitlementResult> {
  if (!(await isAdmin())) return { ok: false, reason: "forbidden" };
  const secret = supabaseServiceConfig()?.serviceRoleKey;
  if (!secret) return { ok: false, reason: "unavailable" };
  const opened = typeof restoreToken === "string" ? openToken(restoreToken, secret) : null;
  if (opened === null) return { ok: false, reason: "failed" };

  const { id, userId, expiresAt, endedAt } = JSON.parse(opened) as EndedEntitlement;
  return replaceEndDate({ id, userId, expiresAt: endedAt }, expiresAt);
}
