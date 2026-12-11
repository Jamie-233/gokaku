export const POSTHOG_PROXY_PATH = "/ingest";

export type PosthogRegion = "us" | "eu";

export type PosthogHosts = { ingest: string; assets: string; ui: string };

export type EventProperties = Record<string, string | number | boolean | null | undefined>;

type Env = Record<string, string | undefined>;

export function posthogRegion(env: Env = process.env): PosthogRegion {
  return env.NEXT_PUBLIC_POSTHOG_REGION?.trim().toLowerCase() === "eu" ? "eu" : "us";
}

export function posthogHosts(region: PosthogRegion): PosthogHosts {
  return {
    ingest: `https://${region}.i.posthog.com`,
    assets: `https://${region}-assets.i.posthog.com`,
    ui: `https://${region}.posthog.com`,
  };
}

export function posthogKey(env: Env = process.env): string | null {
  const key = env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
  return key && /^phc_[A-Za-z0-9]+$/.test(key) ? key : null;
}

export function cleanProperties(properties: EventProperties): Record<string, string | number | boolean | null> {
  const cleaned: Record<string, string | number | boolean | null> = {};
  for (const [name, value] of Object.entries(properties)) {
    if (value === undefined || value === "") continue;
    cleaned[name] = value;
  }
  return cleaned;
}

export async function captureServerEvent(
  event: string,
  distinctId: string,
  properties: EventProperties = {},
  fetchImpl: typeof fetch = fetch,
  env: Env = process.env,
): Promise<boolean> {
  const key = posthogKey(env);
  if (!key) return false;
  try {
    const response = await fetchImpl(`${posthogHosts(posthogRegion(env)).ingest}/i/v0/e/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: key,
        event,
        distinct_id: distinctId,
        properties: { ...cleanProperties(properties), $lib: "gokaku-server" },
        timestamp: new Date().toISOString(),
      }),
    });
    if (!response.ok) console.error(`analytics capture failed: ${event} (${response.status})`);
    return response.ok;
  } catch {
    console.error(`analytics capture failed: ${event}`);
    return false;
  }
}
