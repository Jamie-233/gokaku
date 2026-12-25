import { describe, expect, it, vi } from "vitest";
import {
  YOUTUBE_SCOPES,
  exchangeYoutubeCode,
  readYoutubeChannel,
  readYoutubeClient,
  refreshYoutubeAccess,
  uploadYoutubeVideo,
  youtubeAuthorizeUrl,
  type Request,
} from "./youtube";

const client = { clientId: "client", clientSecret: "secret" };
const video = { title: "JLPT N2 <b>", description: "One > two", tags: ["JLPT"], language: "en" };
const bytes = new Uint8Array(10).fill(7);
const SESSION = "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=1";

type Answer = Response | Error;

function answering(...answers: Answer[]) {
  return vi.fn<Request>(async () => {
    const answer = answers.shift();
    if (!answer) throw new Error("unexpected request");
    if (answer instanceof Error) throw answer;
    return answer;
  });
}

const started = () => new Response(null, { status: 200, headers: { location: SESSION } });
const uploaded = () => Response.json({ id: "video-1" }, { status: 201 });
const refused = (status: number, reason: string) => Response.json({ error: { errors: [{ reason }] } }, { status });
const incomplete = (range?: string) => new Response(null, { status: 308, headers: range ? { range } : {} });

describe("readYoutubeClient", () => {
  it("needs both values", () => {
    expect(readYoutubeClient({ YOUTUBE_CLIENT_ID: "a" })).toBeNull();
    expect(readYoutubeClient({ YOUTUBE_CLIENT_ID: " a ", YOUTUBE_CLIENT_SECRET: "b" })).toEqual({ clientId: "a", clientSecret: "b" });
  });
});

describe("youtubeAuthorizeUrl", () => {
  it("asks for offline access to upload and to read the channel", () => {
    const url = new URL(youtubeAuthorizeUrl(client, "https://gokaku.me/callback", "state-1"));
    expect(url.origin).toBe("https://accounts.google.com");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "client",
      redirect_uri: "https://gokaku.me/callback",
      access_type: "offline",
      state: "state-1",
      scope: YOUTUBE_SCOPES.join(" "),
    });
    expect(url.toString()).not.toContain("secret");
  });
});

describe("exchangeYoutubeCode", () => {
  const grant = { access_token: "access", refresh_token: "refresh", scope: YOUTUBE_SCOPES.join(" ") };

  it("returns both tokens", async () => {
    expect(await exchangeYoutubeCode(client, "code", "uri", answering(Response.json(grant)))).toEqual({
      ok: true,
      accessToken: "access",
      refreshToken: "refresh",
    });
  });

  it("notices a permission left unticked", async () => {
    const request = answering(Response.json({ ...grant, scope: YOUTUBE_SCOPES[0] }));
    expect(await exchangeYoutubeCode(client, "code", "uri", request)).toEqual({ ok: false, reason: "missing_scope" });
  });

  it("fails without a refresh token or on an error", async () => {
    expect(await exchangeYoutubeCode(client, "code", "uri", answering(Response.json({ ...grant, refresh_token: undefined })))).toEqual({ ok: false, reason: "failed" });
    expect(await exchangeYoutubeCode(client, "code", "uri", answering(new Response("no", { status: 400 })))).toEqual({ ok: false, reason: "failed" });
  });
});

describe("refreshYoutubeAccess", () => {
  it("tells a withdrawn authorization from a passing error", async () => {
    expect(await refreshYoutubeAccess(client, "refresh", answering(Response.json({ access_token: "access" })))).toEqual({ ok: true, accessToken: "access" });
    expect(await refreshYoutubeAccess(client, "refresh", answering(Response.json({ error: "invalid_grant" }, { status: 400 })))).toEqual({ ok: false, revoked: true });
    expect(await refreshYoutubeAccess(client, "refresh", answering(new Response("busy", { status: 503 })))).toEqual({ ok: false, revoked: false });
  });
});

describe("readYoutubeChannel", () => {
  it("returns the channel, or nothing for an account without one", async () => {
    expect(await readYoutubeChannel("access", answering(Response.json({ items: [{ id: "UC1", snippet: { title: "Gokaku" } }] })))).toEqual({ kind: "channel", channel: { id: "UC1", name: "Gokaku" } });
    expect(await readYoutubeChannel("access", answering(Response.json({ pageInfo: { totalResults: 0 } })))).toEqual({ kind: "none" });
  });

  it("does not mistake a refused lookup for a missing channel", async () => {
    expect(await readYoutubeChannel("access", answering(refused(403, "accessNotConfigured")))).toEqual({ kind: "failed", reason: "accessNotConfigured" });
  });
});

describe("uploadYoutubeVideo", () => {
  it("publishes publicly, not made for kids, without characters YouTube refuses", async () => {
    const request = answering(started(), uploaded());
    expect(await uploadYoutubeVideo("access", bytes, video, request)).toEqual({ ok: true, externalId: "video-1" });
    const body = JSON.parse(String(request.mock.calls[0][1]?.body));
    expect(body.status).toEqual({ privacyStatus: "public", selfDeclaredMadeForKids: false });
    expect(body.snippet).toMatchObject({ title: "JLPT N2 b", description: "One  two", defaultLanguage: "en" });
    expect(request.mock.calls[1][0]).toBe(SESSION);
  });

  it("reports the reason when YouTube refuses to start", async () => {
    const request = answering(refused(400, "uploadLimitExceeded"));
    expect(await uploadYoutubeVideo("access", bytes, video, request)).toEqual({ ok: false, confirmed: true, reason: "uploadLimitExceeded" });
  });

  it("does not send the video to another host", async () => {
    const request = answering(new Response(null, { status: 200, headers: { location: "https://example.com/upload" } }));
    expect(await uploadYoutubeVideo("access", bytes, video, request)).toEqual({ ok: false, confirmed: true, reason: "no_session" });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("asks what happened after a lost answer instead of sending again", async () => {
    const request = answering(started(), new Error("socket closed"), uploaded());
    expect(await uploadYoutubeVideo("access", bytes, video, request)).toEqual({ ok: true, externalId: "video-1" });
    const check = request.mock.calls[2][1];
    expect(check?.body).toBeUndefined();
    expect(check?.headers).toMatchObject({ "Content-Range": "bytes */10" });
  });

  it("continues from where the upload stopped", async () => {
    const request = answering(started(), new Response(null, { status: 503 }), incomplete("bytes=0-3"), uploaded());
    expect(await uploadYoutubeVideo("access", bytes, video, request)).toEqual({ ok: true, externalId: "video-1" });
    const rest = request.mock.calls[3][1];
    expect(rest?.headers).toMatchObject({ "Content-Range": "bytes 4-9/10" });
    expect((rest?.body as Uint8Array).length).toBe(6);
  });

  it.each([401, 404, 410, 429])("does not call an upload refused when the check after a lost answer returns %i", async (status) => {
    const request = answering(started(), new Error("lost"), refused(status, "other"));
    expect(await uploadYoutubeVideo("access", bytes, video, request)).toEqual({ ok: false, confirmed: false, reason: "other" });
  });

  it("does not call an upload refused after continuing it", async () => {
    const request = answering(started(), new Error("lost"), incomplete("bytes=0-3"), refused(404, "notFound"));
    expect(await uploadYoutubeVideo("access", bytes, video, request)).toEqual({ ok: false, confirmed: false, reason: "notFound" });
  });

  it("reports a refusal of the video itself", async () => {
    const request = answering(started(), refused(400, "invalidTitle"));
    expect(await uploadYoutubeVideo("access", bytes, video, request)).toEqual({ ok: false, confirmed: true, reason: "invalidTitle" });
  });

  it("admits when the result stays unknown", async () => {
    const request = answering(started(), new Error("lost"), new Error("lost"));
    expect(await uploadYoutubeVideo("access", bytes, video, request)).toEqual({ ok: false, confirmed: false, reason: "no_answer" });
  });
});
