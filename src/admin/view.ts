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

export type EntitlementRow = { scope: string; expires_at: string | null };

export function activeScopes(rows: readonly EntitlementRow[], now: Date): string[] {
  return rows.filter((row) => row.expires_at === null || new Date(row.expires_at) > now).map((row) => row.scope);
}

export function signInProviders(appMetadata: unknown): string[] {
  if (typeof appMetadata !== "object" || appMetadata === null) return [];
  const { providers, provider } = appMetadata as { providers?: unknown; provider?: unknown };
  if (Array.isArray(providers)) return providers.filter((value): value is string => typeof value === "string");
  return typeof provider === "string" ? [provider] : [];
}
