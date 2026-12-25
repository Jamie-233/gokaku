import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  checkInstagramToken,
  exchangeInstagramCode,
  instagramAuthorizeUrl,
  publishInstagramReel,
  readInstagramClient,
  readInstagramProfiles,
  renewInstagramToken,
} from "./instagram";

const client = { appId: "100", appSecret: "secret", configId: "300" };
const access = { accountId: "17841", accessToken: "token" };
const reel = { videoUrl: "https://r2.example.com/video.mp4?X-Amz-Signature=1", caption: "One\n\n#JLPT" };
const PUBLISH_SCOPES = ["instagram_basic", "instagram_content_publish"];

type Answer = Response | Error;

function answering(...answers: Answer[]) {
  return vi.fn<typeof fetch>(async () => {
    const answer = answers.shift();
    if (!answer) throw new Error("unexpected request");
    if (answer instanceof Error) throw answer;
    return answer;
  });
}

function sent(request: ReturnType<typeof answering>, index: number) {
  const [input, init] = request.mock.calls[index];
  const url = new URL(String(input));
  return { url, init, json: init?.body ? JSON.parse(String(init.body)) : null };
}

const id = (value: string) => Response.json({ id: value });
const container = (status_code: string, status = "") => Response.json({ id: "900", status_code, status });
const refused = (code: number, subcode?: number, extra = {}) =>
  Response.json({ error: { message: "private detail", code, error_subcode: subcode, ...extra } }, { status: 400 });
const debugged = (data: object) => Response.json({ data });

describe("readInstagramClient", () => {
  it("needs all three values", () => {
    expect(readInstagramClient({ META_APP_ID: "100", META_APP_SECRET: "secret" })).toBeNull();
    expect(readInstagramClient({ META_APP_ID: " 100 ", META_APP_SECRET: "secret", INSTAGRAM_LOGIN_CONFIG_ID: "300" })).toEqual(client);
  });
});

describe("instagramAuthorizeUrl", () => {
  it("opens the saved login configuration with a state and without the secret", () => {
    const url = new URL(instagramAuthorizeUrl(client, "https://gokaku.me/callback", "state-1"));
    expect(url.origin).toBe("https://www.facebook.com");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: "100",
      config_id: "300",
      redirect_uri: "https://gokaku.me/callback",
      response_type: "code",
      state: "state-1",
    });
    expect(url.toString()).not.toContain("secret");
  });
});

describe("exchangeInstagramCode", () => {
  it("returns the token, or nothing when Meta refuses", async () => {
    const request = answering(Response.json({ access_token: "token" }));
    expect(await exchangeInstagramCode(client, "code", "https://gokaku.me/callback", request)).toBe("token");
    expect(Object.fromEntries(sent(request, 0).url.searchParams)).toMatchObject({ code: "code", redirect_uri: "https://gokaku.me/callback" });
    expect(await exchangeInstagramCode(client, "code", "uri", answering(refused(100)))).toBeNull();
    expect(await exchangeInstagramCode(client, "code", "uri", answering(new Error("offline")))).toBeNull();
  });
});

describe("checkInstagramToken", () => {
  it("accepts a token that never expires", async () => {
    const request = answering(debugged({ is_valid: true, expires_at: 0, scopes: PUBLISH_SCOPES }));
    expect(await checkInstagramToken(client, "token", request)).toEqual({ kind: "usable", expiresAt: null });
  });

  it("requires the renewal permission for a token that expires", async () => {
    const data = { is_valid: true, expires_at: 1_800_000_000, scopes: PUBLISH_SCOPES };
    expect(await checkInstagramToken(client, "token", answering(debugged(data)))).toEqual({ kind: "missing_scope" });
    const renewable = { ...data, scopes: [...PUBLISH_SCOPES, "business_management"] };
    expect(await checkInstagramToken(client, "token", answering(debugged(renewable)))).toEqual({
      kind: "usable",
      expiresAt: new Date(1_800_000_000_000),
    });
  });

  it("notices a missing publishing permission", async () => {
    const request = answering(debugged({ is_valid: true, expires_at: 0, scopes: ["instagram_basic"] }));
    expect(await checkInstagramToken(client, "token", request)).toEqual({ kind: "missing_scope" });
  });

  it("tells an invalid token from a check that could not be made", async () => {
    expect(await checkInstagramToken(client, "token", answering(debugged({ is_valid: false, scopes: [] })))).toEqual({ kind: "invalid" });
    expect(await checkInstagramToken(client, "token", answering(refused(190)))).toEqual({ kind: "unknown" });
    expect(await checkInstagramToken(client, "token", answering(new Response("busy", { status: 503 })))).toEqual({ kind: "unknown" });
  });
});

describe("renewInstagramToken", () => {
  it("asks for another 60 days with a proof of the app secret", async () => {
    const request = answering(Response.json({ client_business_id: "500", id: "1" }), Response.json({ access_token: "renewed" }));
    expect(await renewInstagramToken(client, "token", request)).toBe("renewed");
    const { url, init, json } = sent(request, 1);
    expect(url.pathname).toBe("/v27.0/500/system_user_access_tokens");
    expect(init?.method).toBe("POST");
    expect(json).toEqual({
      access_token: "token",
      appsecret_proof: createHmac("sha256", "secret").update("token").digest("hex"),
      set_token_expires_in_60_days: true,
    });
  });

  it("returns nothing when Meta refuses", async () => {
    expect(await renewInstagramToken(client, "token", answering(refused(190)))).toBeNull();
    expect(await renewInstagramToken(client, "token", answering(Response.json({ client_business_id: "500" }), refused(200)))).toBeNull();
  });
});

describe("readInstagramProfiles", () => {
  it("lists every shared account", async () => {
    const request = answering(Response.json({ data: [{ id: "17841", username: "gokaku.me" }, { id: "17842" }] }));
    expect(await readInstagramProfiles("token", request)).toEqual([
      { id: "17841", name: "gokaku.me" },
      { id: "17842", name: "17842" },
    ]);
    expect(sent(request, 0).init?.headers).toMatchObject({ Authorization: "Bearer token" });
  });

  it("does not mistake a refused lookup for having no account", async () => {
    expect(await readInstagramProfiles("token", answering(Response.json({ data: [] })))).toEqual([]);
    expect(await readInstagramProfiles("token", answering(refused(10)))).toBeNull();
  });
});

describe("publishInstagramReel", () => {
  const pause = () => vi.fn(async () => undefined);

  it("creates a reel, waits for it and publishes it", async () => {
    const request = answering(id("900"), container("IN_PROGRESS"), container("FINISHED"), id("media-1"));
    const wait = pause();
    expect(await publishInstagramReel(access, reel, request, wait)).toEqual({ ok: true, externalId: "media-1" });
    expect(wait).toHaveBeenCalledTimes(1);
    const created = sent(request, 0);
    expect(created.url.pathname).toBe("/v27.0/17841/media");
    expect(created.json).toEqual({ media_type: "REELS", video_url: reel.videoUrl, caption: reel.caption, share_to_feed: true });
    const published = sent(request, 3);
    expect(published.url.pathname).toBe("/v27.0/17841/media_publish");
    expect(published.json).toEqual({ creation_id: "900" });
    for (const [input] of request.mock.calls) expect(String(input)).not.toContain("token");
  });

  it("reports a refused reel by its code and never by its message", async () => {
    const result = await publishInstagramReel(access, reel, answering(refused(9004, 2207052)), pause());
    expect(result).toEqual({ ok: false, confirmed: true, reason: "meta_9004_2207052" });
  });

  it("counts a lost answer before publishing as not published", async () => {
    const result = await publishInstagramReel(access, reel, answering(new Error("lost")), pause());
    expect(result).toEqual({ ok: false, confirmed: true, reason: "no_container" });
  });

  it("reports why Instagram could not process the video", async () => {
    const request = answering(id("900"), container("ERROR", "Error: upload failed with error code 2207026"));
    expect(await publishInstagramReel(access, reel, request, pause())).toEqual({ ok: false, confirmed: true, reason: "container_2207026" });
  });

  it("gives up without publishing when processing takes too long", async () => {
    const request = vi.fn<typeof fetch>(async (input) => (String(input).includes("status_code") ? container("IN_PROGRESS") : id("900")));
    const wait = pause();
    expect(await publishInstagramReel(access, reel, request, wait)).toEqual({ ok: false, confirmed: true, reason: "container_timeout" });
    expect(wait).toHaveBeenCalledTimes(11);
    expect(request.mock.calls.some(([input]) => String(input).includes("media_publish"))).toBe(false);
  });

  it("reports a definite refusal to publish", async () => {
    const request = answering(id("900"), container("FINISHED"), refused(9, 2207042), container("FINISHED"));
    expect(await publishInstagramReel(access, reel, request, pause())).toEqual({ ok: false, confirmed: true, reason: "meta_9_2207042" });
  });

  it("finds the reel when the publishing answer was lost", async () => {
    const list = Response.json({ data: [{ id: "media-0", caption: "Yesterday" }, { id: "media-1", caption: reel.caption }] });
    const request = answering(id("900"), container("FINISHED"), new Error("lost"), container("PUBLISHED"), list);
    expect(await publishInstagramReel(access, reel, request, pause())).toEqual({ ok: true, externalId: "media-1" });
  });

  it("does not guess which reel is new", async () => {
    const list = Response.json({ data: [{ id: "media-0", caption: "Yesterday" }] });
    const request = answering(id("900"), container("FINISHED"), new Error("lost"), container("PUBLISHED"), list);
    expect(await publishInstagramReel(access, reel, request, pause())).toEqual({ ok: false, confirmed: false, reason: "published_without_id" });
  });

  it.each(["FINISHED", "IN_PROGRESS", "ERROR", "EXPIRED"])("does not call a lost answer refused when the container is %s", async (status) => {
    const request = answering(id("900"), container("FINISHED"), new Error("lost"), container(status));
    expect(await publishInstagramReel(access, reel, request, pause())).toEqual({ ok: false, confirmed: false, reason: "no_answer" });
  });

  it.each([
    ["a server error", refused(-1, 2207001)],
    ["an unknown error", refused(1)],
    ["a transient error", refused(4, undefined, { is_transient: true })],
    ["an answer without a code", new Response("bad", { status: 400 })],
  ])("does not call %s refused", async (_, answer) => {
    const request = answering(id("900"), container("FINISHED"), answer, container("FINISHED"));
    expect(await publishInstagramReel(access, reel, request, pause())).toMatchObject({ ok: false, confirmed: false });
  });

  it("does not call a refusal definite when the container cannot be read", async () => {
    const request = answering(id("900"), container("FINISHED"), refused(9, 2207042), new Error("lost"));
    expect(await publishInstagramReel(access, reel, request, pause())).toMatchObject({ ok: false, confirmed: false });
  });
});
