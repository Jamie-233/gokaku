export const OAUTH_PROVIDERS = ["google", "facebook", "x"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

const FALLBACK_PATH = "/account";

export function parseProvider(raw: unknown): OAuthProvider | null {
  return OAUTH_PROVIDERS.find((provider) => provider === raw) ?? null;
}

function externalSettings(settings: unknown): Record<string, unknown> {
  if (typeof settings !== "object" || settings === null) return {};
  const external = (settings as { external?: unknown }).external;
  return typeof external === "object" && external !== null ? (external as Record<string, unknown>) : {};
}

export function enabledProviders(settings: unknown): OAuthProvider[] {
  const external = externalSettings(settings);
  return OAUTH_PROVIDERS.filter((provider) => external[provider] === true);
}

export function unreportedProviders(settings: unknown): OAuthProvider[] {
  const external = externalSettings(settings);
  return OAUTH_PROVIDERS.filter((provider) => !(provider in external));
}

export function safeNextPath(raw: unknown): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return FALLBACK_PATH;
  return raw;
}
