const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const CHANNELS_URL = "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true";
const UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";
const UPLOAD_ORIGIN = "https://www.googleapis.com";

export const YOUTUBE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
] as const;

const EDUCATION_CATEGORY = "27";

const MAX_SEND_ATTEMPTS = 3;

export type Request = typeof fetch;

export type YoutubeClient = { clientId: string; clientSecret: string };

export type YoutubeChannel = { id: string; name: string };

export type YoutubeVideo = { title: string; description: string; tags: readonly string[]; language: string };

export function readYoutubeClient(env: Record<string, string | undefined> = process.env): YoutubeClient | null {
  const clientId = env.YOUTUBE_CLIENT_ID?.trim();
  const clientSecret = env.YOUTUBE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function youtubeAuthorizeUrl(client: YoutubeClient, redirectUri: string, state: string): string {
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: YOUTUBE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent select_account",
    state,
  }).toString();
  return url.toString();
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const body: unknown = await response.json().catch(() => null);
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
}

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function postForm(request: Request, url: string, fields: Record<string, string>): Promise<Response> {
  return request(url, { method: "POST", body: new URLSearchParams(fields), cache: "no-store" });
}

export type GrantResult = { ok: true; accessToken: string; refreshToken: string } | { ok: false; reason: "missing_scope" | "failed" };

export async function exchangeYoutubeCode(client: YoutubeClient, code: string, redirectUri: string, request: Request = fetch): Promise<GrantResult> {
  const response = await postForm(request, TOKEN_URL, {
    client_id: client.clientId,
    client_secret: client.clientSecret,
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
  });
  if (!response.ok) return { ok: false, reason: "failed" };
  const body = await readJson(response);
  const accessToken = text(body.access_token);
  const refreshToken = text(body.refresh_token);
  const granted = new Set((text(body.scope) ?? "").split(" "));
  if (!YOUTUBE_SCOPES.every((scope) => granted.has(scope))) return { ok: false, reason: "missing_scope" };
  return accessToken && refreshToken ? { ok: true, accessToken, refreshToken } : { ok: false, reason: "failed" };
}

export type AccessResult = { ok: true; accessToken: string } | { ok: false; revoked: boolean };

export async function refreshYoutubeAccess(client: YoutubeClient, refreshToken: string, request: Request = fetch): Promise<AccessResult> {
  const response = await postForm(request, TOKEN_URL, {
    client_id: client.clientId,
    client_secret: client.clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  const body = await readJson(response);
  const accessToken = text(body.access_token);
  if (response.ok && accessToken) return { ok: true, accessToken };
  return { ok: false, revoked: body.error === "invalid_grant" };
}

export async function revokeYoutubeToken(token: string, request: Request = fetch): Promise<void> {
  await postForm(request, REVOKE_URL, { token });
}

async function errorReason(response: Response): Promise<string> {
  const { error } = (await readJson(response)) as { error?: { errors?: { reason?: unknown }[] } };
  const reason = text(error?.errors?.[0]?.reason);
  return reason && /^\w+$/.test(reason) ? reason : `http_${response.status}`;
}

export type ChannelResult = { kind: "channel"; channel: YoutubeChannel } | { kind: "none" } | { kind: "failed"; reason: string };

export async function readYoutubeChannel(accessToken: string, request: Request = fetch): Promise<ChannelResult> {
  const response = await request(CHANNELS_URL, { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
  if (!response.ok) return { kind: "failed", reason: await errorReason(response) };
  const { items } = (await readJson(response)) as { items?: { id?: unknown; snippet?: { title?: unknown } }[] };
  const id = text(items?.[0]?.id);
  return id ? { kind: "channel", channel: { id, name: text(items?.[0]?.snippet?.title) ?? id } } : { kind: "none" };
}

export type UploadResult = { ok: true; videoId: string } | { ok: false; confirmed: boolean; reason: string };

type Step = { kind: "done"; videoId: string } | { kind: "rejected"; reason: string } | { kind: "partial"; offset: number } | { kind: "unclear" };

async function readStep(sending: Promise<Response>): Promise<Step> {
  const response = await sending.catch(() => null);
  if (!response || response.status >= 500) return { kind: "unclear" };
  if (response.status === 308) {
    const last = /^bytes=0-(\d+)$/.exec(response.headers.get("range") ?? "")?.[1];
    return { kind: "partial", offset: last ? Number(last) + 1 : 0 };
  }
  if (!response.ok) return { kind: "rejected", reason: await errorReason(response) };
  const videoId = text((await readJson(response)).id);
  return videoId ? { kind: "done", videoId } : { kind: "unclear" };
}

function forbidden(value: string): string {
  return value.replace(/[<>]/g, "");
}

export async function uploadYoutubeVideo(
  accessToken: string,
  bytes: Uint8Array<ArrayBuffer>,
  video: YoutubeVideo,
  request: Request = fetch,
): Promise<UploadResult> {
  const authorization = { Authorization: `Bearer ${accessToken}` };
  const started = await request(UPLOAD_URL, {
    method: "POST",
    headers: {
      ...authorization,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Length": String(bytes.length),
      "X-Upload-Content-Type": "video/mp4",
    },
    body: JSON.stringify({
      snippet: {
        title: forbidden(video.title),
        description: forbidden(video.description),
        tags: video.tags,
        categoryId: EDUCATION_CATEGORY,
        defaultLanguage: video.language,
      },
      status: { privacyStatus: "public", selfDeclaredMadeForKids: false },
    }),
  }).catch(() => null);
  if (!started) return { ok: false, confirmed: true, reason: "network" };
  if (!started.ok) return { ok: false, confirmed: true, reason: await errorReason(started) };
  const session = started.headers.get("location");
  if (!session || new URL(session).origin !== UPLOAD_ORIGIN) return { ok: false, confirmed: true, reason: "no_session" };

  const send = (range: string | null, body?: Uint8Array<ArrayBuffer>) =>
    readStep(
      request(session, {
        method: "PUT",
        redirect: "manual",
        headers: { ...authorization, ...(range ? { "Content-Range": range } : {}), ...(body ? { "Content-Type": "video/mp4" } : {}) },
        body,
      }),
    );
  let offset = 0;
  let answerLost = false;
  for (let attempt = 0; attempt < MAX_SEND_ATTEMPTS; attempt += 1) {
    let step = await send(offset > 0 ? `bytes ${offset}-${bytes.length - 1}/${bytes.length}` : null, bytes.subarray(offset));
    if (step.kind === "unclear") {
      answerLost = true;
      step = await send(`bytes */${bytes.length}`);
    }
    if (step.kind === "done") return { ok: true, videoId: step.videoId };
    if (step.kind === "rejected") return { ok: false, confirmed: !answerLost, reason: step.reason };
    if (step.kind === "partial") offset = Math.min(step.offset, bytes.length - 1);
    else return { ok: false, confirmed: false, reason: "no_answer" };
  }
  return { ok: false, confirmed: false, reason: "incomplete" };
}
