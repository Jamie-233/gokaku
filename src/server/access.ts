import { cache } from "react";
import { grants, parseScope, type Entitlement, type Scope } from "@/domain/access";
import { createSupabaseServer } from "@/auth/server";
import { createServiceClient } from "./admin";

export type UserEntitlement = {
  scope: Scope;
  expiresAt: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
};

type RawEntitlementRow = {
  scope: string;
  expires_at: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
};

export function toEntitlements(rows: readonly Pick<UserEntitlement, "scope" | "expiresAt">[]): Entitlement[] {
  return rows.map((row) => ({
    scope: row.scope,
    expiresAt: row.expiresAt ? new Date(row.expiresAt) : null,
  }));
}

export function checkUserAccess(
  rows: readonly Pick<UserEntitlement, "scope" | "expiresAt">[],
  scope: Scope,
  now = new Date(),
): boolean {
  return grants(toEntitlements(rows), scope, now);
}

export const getSignedInUser = cache(async (): Promise<{ id: string; email: string | null } | null> => {
  const supabase = await createSupabaseServer();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  return { id: data.user.id, email: data.user.email ?? null };
});

function normalizeRows(rows: readonly RawEntitlementRow[] | null | undefined): UserEntitlement[] {
  if (!rows) return [];
  const result: UserEntitlement[] = [];
  for (const row of rows) {
    const scope = parseScope(row.scope);
    if (!scope) continue;
    result.push({
      scope,
      expiresAt: row.expires_at,
      stripeCustomerId: row.stripe_customer_id,
      stripeSubscriptionId: row.stripe_subscription_id,
    });
  }
  return result;
}

export const listUserEntitlements = cache(async (userId: string): Promise<UserEntitlement[]> => {
  const service = createServiceClient();
  if (service) {
    const { data, error } = await service
      .from("entitlements")
      .select("scope, expires_at, stripe_customer_id, stripe_subscription_id")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) return [];
    return normalizeRows(data as RawEntitlementRow[] | null);
  }
  const supabase = await createSupabaseServer();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("entitlements")
    .select("scope, expires_at, stripe_customer_id, stripe_subscription_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) return [];
  return normalizeRows(data as RawEntitlementRow[] | null);
});

export async function hasAccess(
  user: { id: string } | null,
  scope: Scope,
  now = new Date(),
): Promise<boolean> {
  if (!user) return false;
  const rows = await listUserEntitlements(user.id);
  return checkUserAccess(rows, scope, now);
}

export async function countLifetimeClaims(): Promise<number> {
  const service = createServiceClient();
  if (!service) return 0;
  const { count, error } = await service
    .from("entitlements")
    .select("id", { count: "exact", head: true })
    .in("scope", ["all", "exam:jlpt"])
    .is("expires_at", null);
  if (error || typeof count !== "number") return 0;
  return count;
}
