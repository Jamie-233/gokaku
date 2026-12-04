import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseConfig } from "./config";
import { enabledProviders, type OAuthProvider } from "./oauth";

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

export async function fetchEnabledProviders(): Promise<OAuthProvider[]> {
  const config = supabaseConfig();
  if (!config) return [];
  try {
    const response = await fetch(`${config.url}/auth/v1/settings`, {
      headers: { apikey: config.anonKey },
      next: { revalidate: 300 },
    });
    return response.ok ? enabledProviders(await response.json()) : [];
  } catch {
    return [];
  }
}
