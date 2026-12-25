import { createHmac } from "node:crypto";
import type { SendResult } from "./socialPublish";

const AUTHORIZE_URL = "https://www.facebook.com/dialog/oauth";
const GRAPH_URL = "https://graph.facebook.com/v27.0";

const PUBLISH_SCOPES = ["instagram_basic", "instagram_content_publish"];

const RENEWAL_SCOPE = "business_management";

const REQUEST_MS = 15_000;
const STATUS_MS = 5_000;
const PUBLISH_MS = 45_000;

const STATUS_CHECKS = 12;
const STATUS_PAUSE_MS = 10_000;

const RECENT_MEDIA = 5;

const UNCERTAIN_CODES = [-2, -1, 1, 2];

const SETTLED_STATUSES = ["FINISHED", "ERROR", "EXPIRED"];

type Request = typeof fetch;

type Json = Record<string, unknown>;

export type InstagramClient = { appId: string; appSecret: string; configId: string };

export type InstagramProfile = { id: string; name: string };

export type InstagramReel = { videoUrl: string; caption: string };

export function readInstagramClient(env: Record<string, string | undefined> = process.env): InstagramClient | null {
  const appId = env.META_APP_ID?.trim();
  const appSecret = env.META_APP_SECRET?.trim();
  const configId = env.INSTAGRAM_LOGIN_CONFIG_ID?.trim();
  return appId && appSecret && configId ? { appId, appSecret, configId } : null;
}

export function instagramAuthorizeUrl(client: InstagramClient, redirectUri: string, state: string): string {
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: client.appId,
    config_id: client.configId,
    redirect_uri: redirectUri,
    response_type: "code",
    state,
  }).toString();
  return url.toString();
}

type Answer = { kind: "ok"; body: Json } | { kind: "refused"; reason: string; certain: boolean } | { kind: "lost" };

type Call = { query?: Record<string, string>; token?: string; json?: Json; timeoutMs?: number };

function record(value: unknown): Json {
  return typeof value === "object" && value !== null ? (value as Json) : {};
}

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function readRefusal(status: number, body: Json): Answer {
  const { code, error_subcode: subcode, is_transient: transient } = record(body.error);
  if (typeof code !== "number") return { kind: "refused", reason: `http_${status}`, certain: false };
  const reason = typeof subcode === "number" ? `meta_${code}_${subcode}` : `meta_${code}`;
  return { kind: "refused", reason, certain: transient !== true && !UNCERTAIN_CODES.includes(code) };
}

async function ask(request: Request, path: string, { query, token, json, timeoutMs = REQUEST_MS }: Call): Promise<Answer> {
  const response = await request(query ? `${GRAPH_URL}${path}?${new URLSearchParams(query)}` : `${GRAPH_URL}${path}`, {
    method: json ? "POST" : "GET",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(json ? { "Content-Type": "application/json" } : {}) },
    body: json ? JSON.stringify(json) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  }).catch(() => null);
  if (!response || response.status >= 500) return { kind: "lost" };
  const body = record(await response.json().catch(() => null));
  return response.ok ? { kind: "ok", body } : readRefusal(response.status, body);
}

export async function exchangeInstagramCode(
  client: InstagramClient,
  code: string,
  redirectUri: string,
  request: Request = fetch,
): Promise<string | null> {
  const answer = await ask(request, "/oauth/access_token", {
    query: { client_id: client.appId, client_secret: client.appSecret, redirect_uri: redirectUri, code },
  });
  return answer.kind === "ok" ? text(answer.body.access_token) : null;
}

export type TokenCheck = { kind: "usable"; expiresAt: Date | null } | { kind: "missing_scope" } | { kind: "invalid" } | { kind: "unknown" };

export async function checkInstagramToken(client: InstagramClient, token: string, request: Request = fetch): Promise<TokenCheck> {
  const answer = await ask(request, "/debug_token", {
    query: { input_token: token, access_token: `${client.appId}|${client.appSecret}` },
  });
  if (answer.kind !== "ok") return { kind: "unknown" };
  const { is_valid: valid, expires_at: expires, scopes } = record(answer.body.data);
  if (valid === false) return { kind: "invalid" };
  if (valid !== true) return { kind: "unknown" };
  const expiresAt = typeof expires === "number" && expires > 0 ? new Date(expires * 1000) : null;
  const needed = expiresAt ? [...PUBLISH_SCOPES, RENEWAL_SCOPE] : PUBLISH_SCOPES;
  const granted: unknown[] = Array.isArray(scopes) ? scopes : [];
  return needed.every((scope) => granted.includes(scope)) ? { kind: "usable", expiresAt } : { kind: "missing_scope" };
}

export async function renewInstagramToken(client: InstagramClient, token: string, request: Request = fetch): Promise<string | null> {
  const owner = await ask(request, "/me", { query: { fields: "client_business_id" }, token });
  const businessId = owner.kind === "ok" ? text(owner.body.client_business_id) : null;
  if (!businessId) return null;
  const answer = await ask(request, `/${encodeURIComponent(businessId)}/system_user_access_tokens`, {
    json: {
      access_token: token,
      appsecret_proof: createHmac("sha256", client.appSecret).update(token).digest("hex"),
      set_token_expires_in_60_days: true,
    },
  });
  return answer.kind === "ok" ? text(answer.body.access_token) : null;
}

export async function revokeInstagramToken(client: InstagramClient, token: string, request: Request = fetch): Promise<void> {
  await ask(request, "/oauth/revoke", {
    query: { client_id: client.appId, client_secret: client.appSecret, revoke_token: token, access_token: token },
  });
}

export async function readInstagramProfiles(token: string, request: Request = fetch): Promise<InstagramProfile[] | null> {
  const answer = await ask(request, "/me/assigned_instagram_accounts", { query: { fields: "id,username" }, token });
  if (answer.kind !== "ok" || !Array.isArray(answer.body.data)) return null;
  return answer.body.data.flatMap((item) => {
    const { id, username } = record(item);
    const accountId = text(id);
    return accountId ? [{ id: accountId, name: text(username) ?? accountId }] : [];
  });
}

async function readContainer(request: Request, token: string, container: string): Promise<{ status: string | null; reason: string }> {
  const answer = await ask(request, `/${container}`, { query: { fields: "status_code,status" }, token, timeoutMs: STATUS_MS });
  const body = answer.kind === "ok" ? answer.body : {};
  const status = text(body.status_code);
  const subcode = /\b2207\d{3}\b/.exec(String(body.status ?? ""))?.[0];
  return { status, reason: `container_${subcode ?? status?.toLowerCase() ?? "unknown"}` };
}

async function waitForContainer(request: Request, token: string, container: string, pause: (ms: number) => Promise<void>): Promise<string | null> {
  for (let check = 0; check < STATUS_CHECKS; check += 1) {
    if (check > 0) await pause(STATUS_PAUSE_MS);
    const { status, reason } = await readContainer(request, token, container);
    if (status === "FINISHED") return null;
    if (status === "ERROR" || status === "EXPIRED") return reason;
  }
  return "container_timeout";
}

async function findMedia(request: Request, token: string, accountId: string, caption: string): Promise<string | null> {
  const answer = await ask(request, `/${accountId}/media`, { query: { fields: "id,caption", limit: String(RECENT_MEDIA) }, token, timeoutMs: STATUS_MS });
  if (answer.kind !== "ok" || !Array.isArray(answer.body.data)) return null;
  return text(answer.body.data.map(record).find((media) => media.caption === caption)?.id);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function publishInstagramReel(
  { accountId, accessToken }: { accountId: string; accessToken: string },
  reel: InstagramReel,
  request: Request = fetch,
  pause: (ms: number) => Promise<void> = sleep,
): Promise<SendResult> {
  const created = await ask(request, `/${accountId}/media`, {
    token: accessToken,
    json: { media_type: "REELS", video_url: reel.videoUrl, caption: reel.caption, share_to_feed: true },
  });
  if (created.kind === "refused") return { ok: false, confirmed: true, reason: created.reason };
  const container = created.kind === "ok" ? text(created.body.id) : null;
  if (!container) return { ok: false, confirmed: true, reason: "no_container" };
  const unready = await waitForContainer(request, accessToken, container, pause);
  if (unready) return { ok: false, confirmed: true, reason: unready };

  const published = await ask(request, `/${accountId}/media_publish`, {
    token: accessToken,
    json: { creation_id: container },
    timeoutMs: PUBLISH_MS,
  });
  const mediaId = published.kind === "ok" ? text(published.body.id) : null;
  if (mediaId) return { ok: true, externalId: mediaId };

  const { status } = await readContainer(request, accessToken, container);
  if (status === "PUBLISHED") {
    const found = await findMedia(request, accessToken, accountId, reel.caption);
    return found ? { ok: true, externalId: found } : { ok: false, confirmed: false, reason: "published_without_id" };
  }
  if (published.kind !== "refused") return { ok: false, confirmed: false, reason: "no_answer" };
  const settled = status !== null && SETTLED_STATUSES.includes(status);
  return { ok: false, confirmed: published.certain && settled, reason: published.reason };
}
