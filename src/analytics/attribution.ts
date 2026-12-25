export const ATTRIBUTION_COOKIE = "gk_ft";
export const ATTRIBUTION_MAX_AGE_SECONDS = 60 * 60 * 24 * 90;

const MAX_VALUE_LENGTH = 100;
const MAX_PATH_LENGTH = 200;
const SEARCH_ENGINES = ["google.", "bing.com", "yahoo.", "duckduckgo.com", "baidu.com", "naver.com", "yandex.", "coccoc.com", "ecosia.org"];

export type Attribution = {
  source: string;
  medium: string | null;
  campaign: string | null;
  content: string | null;
  term: string | null;
  referrer: string | null;
  landing: string;
  country: string | null;
  at: string;
};

function clean(value: string | null | undefined, max: number = MAX_VALUE_LENGTH): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, max);
  return trimmed.length > 0 ? trimmed : null;
}

function referrerHost(referrer: string | null, siteHost: string): string | null {
  if (!referrer) return null;
  try {
    const host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
    const site = siteHost.toLowerCase().replace(/^www\./, "");
    if (!host || host === site || host.endsWith(`.${site}`)) return null;
    return host;
  } catch {
    return null;
  }
}

export function countryCode(raw: string | null | undefined): string | null {
  const value = raw?.trim().toUpperCase();
  return value && /^[A-Z]{2}$/.test(value) && value !== "XX" ? value : null;
}

function isSearchEngine(host: string): boolean {
  return SEARCH_ENGINES.some((engine) => host.includes(engine));
}

export function firstTouch(url: URL, referrer: string | null, country: string | null, now: Date): Attribution {
  const params = url.searchParams;
  const host = referrerHost(referrer, url.hostname);
  const utmSource = clean(params.get("utm_source"))?.toLowerCase() ?? null;
  const utmMedium = clean(params.get("utm_medium"))?.toLowerCase() ?? null;
  const source = utmSource ?? host ?? "direct";
  const medium = utmMedium ?? (utmSource ? null : host ? (isSearchEngine(host) ? "organic" : "referral") : null);
  return {
    source,
    medium,
    campaign: clean(params.get("utm_campaign")),
    content: clean(params.get("utm_content")),
    term: clean(params.get("utm_term")),
    referrer: host,
    landing: clean(url.pathname, MAX_PATH_LENGTH) ?? "/",
    country: countryCode(country),
    at: now.toISOString(),
  };
}

export function campaignParams(attribution: Attribution | null): Record<string, string> {
  if (!attribution || attribution.source === "direct") return {};
  const { source, medium, campaign, content, term } = attribution;
  const params = { utm_source: source, utm_medium: medium, utm_campaign: campaign, utm_content: content, utm_term: term };
  return Object.fromEntries(Object.entries(params).filter((entry): entry is [string, string] => entry[1] !== null));
}

export function encodeAttribution(attribution: Attribution): string {
  return JSON.stringify(attribution);
}

export function decodeAttribution(raw: string | null | undefined): Attribution | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const source = clean(typeof parsed.source === "string" ? parsed.source : null);
    const at = typeof parsed.at === "string" && !Number.isNaN(Date.parse(parsed.at)) ? parsed.at : null;
    if (!source || !at) return null;
    const text = (key: string, max?: number) => clean(typeof parsed[key] === "string" ? (parsed[key] as string) : null, max);
    return {
      source,
      medium: text("medium"),
      campaign: text("campaign"),
      content: text("content"),
      term: text("term"),
      referrer: text("referrer"),
      landing: text("landing", MAX_PATH_LENGTH) ?? "/",
      country: countryCode(text("country")),
      at,
    };
  } catch {
    return null;
  }
}

export function channelOf(attribution: Pick<Attribution, "source" | "medium"> | null): string {
  if (!attribution) return "unknown";
  return attribution.medium ? `${attribution.source} / ${attribution.medium}` : attribution.source;
}
