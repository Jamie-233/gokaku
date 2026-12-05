import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseConfig } from "./config";
import { OAUTH_PROVIDERS, enabledProviders, unreportedProviders, type OAuthProvider } from "./oauth";

export async function createSupabaseServer() {
  const config = supabaseConfig();
  if (!config) return null;
  const cookieStore = await cookies();
  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {}
      },
    },
  });
}

const PROVIDER_CHECK_SECONDS = 300;

async function readSettings(url: string, anonKey: string): Promise<unknown> {
  try {
    const response = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: anonKey },
      next: { revalidate: PROVIDER_CHECK_SECONDS },
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

async function redirectsToProvider(url: string, anonKey: string, provider: OAuthProvider): Promise<boolean> {
  try {
    const response = await fetch(`${url}/auth/v1/authorize?provider=${provider}`, {
      headers: { apikey: anonKey },
      redirect: "manual",
      next: { revalidate: PROVIDER_CHECK_SECONDS },
    });
    return response.status >= 300 && response.status < 400;
  } catch {
    return false;
  }
}

export async function fetchEnabledProviders(): Promise<OAuthProvider[]> {
  const config = supabaseConfig();
  if (!config) return [];
  const settings = await readSettings(config.url, config.anonKey);
  const unreported = unreportedProviders(settings);
  const probed = await Promise.all(unreported.map((provider) => redirectsToProvider(config.url, config.anonKey, provider)));
  const enabled = new Set([...enabledProviders(settings), ...unreported.filter((_, index) => probed[index])]);
  return OAUTH_PROVIDERS.filter((provider) => enabled.has(provider));
}
