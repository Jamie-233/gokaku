const JST = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatJst(timestamp: string | null | undefined): string | null {
  if (!timestamp) return null;
  const parts = Object.fromEntries(JST.formatToParts(new Date(timestamp)).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

export function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const page = Number(raw);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

export type EntitlementRow = {
  id: string;
  scope: string;
  expires_at: string | null;
  stripe_subscription_id: string | null;
  stripe_checkout_session_id: string | null;
};

export type EntitlementSource = "subscription" | "purchase" | "manual";

export type ActiveEntitlement = { id: string; scope: string; expiresAt: string | null; source: EntitlementSource };

export function entitlementActive(expiresAt: string | null, now: Date): boolean {
  return expiresAt === null || new Date(expiresAt) > now;
}

function entitlementSource(row: EntitlementRow): EntitlementSource {
  if (row.stripe_subscription_id) return "subscription";
  return row.stripe_checkout_session_id ? "purchase" : "manual";
}

export function activeEntitlements(rows: readonly EntitlementRow[], now: Date): ActiveEntitlement[] {
  return rows
    .filter((row) => entitlementActive(row.expires_at, now))
    .map((row) => ({ id: row.id, scope: row.scope, expiresAt: row.expires_at, source: entitlementSource(row) }));
}

export function signInProviders(appMetadata: unknown): string[] {
  if (typeof appMetadata !== "object" || appMetadata === null) return [];
  const { providers, provider } = appMetadata as { providers?: unknown; provider?: unknown };
  if (Array.isArray(providers)) return providers.filter((value): value is string => typeof value === "string");
  return typeof provider === "string" ? [provider] : [];
}
