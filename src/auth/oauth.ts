export const OAUTH_PROVIDERS = ["google", "facebook", "twitter"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

const FALLBACK_PATH = "/account";

export function parseProvider(raw: unknown): OAuthProvider | null {
  return OAUTH_PROVIDERS.find((provider) => provider === raw) ?? null;
}

export function enabledProviders(settings: unknown): OAuthProvider[] {
  if (typeof settings !== "object" || settings === null) return [];
  const external = (settings as { external?: unknown }).external;
  if (typeof external !== "object" || external === null) return [];
  return OAUTH_PROVIDERS.filter((provider) => (external as Record<string, unknown>)[provider] === true);
}

export function safeNextPath(raw: unknown): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return FALLBACK_PATH;
  return raw;
}
