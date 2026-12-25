import { languageOfPath } from "@/i18n/languages";
import { localizedPath } from "@/seo/site";
import { isVercelProductionRuntime, type RuntimePlatformEnv } from "./config";

export const OAUTH_PROVIDERS = ["google", "facebook", "x"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

const FALLBACK_PATH = "/account";
const CANONICAL_PRODUCTION_ORIGIN = "https://gokaku.me";
const PRODUCTION_HOSTS = new Set(["gokaku.me", "www.gokaku.me"]);
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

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

export function safeNextPath(raw: unknown, fallback: string = FALLBACK_PATH): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(raw)) return fallback;
  const base = new URL(CANONICAL_PRODUCTION_ORIGIN);
  const resolved = URL.canParse(raw, base) ? new URL(raw, base) : null;
  return resolved?.origin === base.origin && !resolved.pathname.startsWith("//") ? raw : fallback;
}

export function failedLoginPath(destination: string): string {
  const query = new URLSearchParams({ login: "failed", next: destination });
  return `${localizedPath(languageOfPath(destination), "/login")}?${query}`;
}

type HeaderReader = { get(name: string): string | null };

function firstHeaderToken(value: string | null): string {
  if (!value) return "";
  return value.split(",")[0]?.trim() ?? "";
}

export function resolveOAuthCallbackUrl(
  requestHeaders: HeaderReader,
  rawNext: unknown,
  env: RuntimePlatformEnv = process.env,
): string | null {
  const nextPath = safeNextPath(rawNext);
  if (isVercelProductionRuntime(env)) {
    const callback = new URL("/api/auth/callback", CANONICAL_PRODUCTION_ORIGIN);
    callback.searchParams.set("next", nextPath);
    return callback.toString();
  }

  const host = firstHeaderToken(requestHeaders.get("x-forwarded-host")) || firstHeaderToken(requestHeaders.get("host"));
  if (!host || /[/?#@\\\s]/.test(host)) return null;

  const rawProto = firstHeaderToken(requestHeaders.get("x-forwarded-proto")).toLowerCase();
  const isPreview = env.VERCEL_ENV?.trim() === "preview";

  let originUrl: URL;
  try {
    const defaultProto = isPreview ? "https" : "http";
    const proto = rawProto === "https" || rawProto === "http" ? rawProto : defaultProto;
    originUrl = new URL(`${proto}://${host}`);
  } catch {
    return null;
  }

  const hostname = originUrl.hostname.toLowerCase();
  if (PRODUCTION_HOSTS.has(hostname)) return null;
  if (isPreview && (originUrl.protocol !== "https:" || LOOPBACK_HOSTS.has(hostname))) {
    return null;
  }

  const callback = new URL("/api/auth/callback", originUrl.origin);
  callback.searchParams.set("next", nextPath);
  return callback.toString();
}
