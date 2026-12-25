import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { asRole, createTestDatabase } from "./pglite";
import { pgliteServiceClient } from "./serviceClient";

const holder = vi.hoisted(() => ({ service: null as unknown, admin: true, signed: [] as unknown[][] }));

vi.mock("@/server/admin", () => ({ createServiceClient: () => holder.service, isAdmin: async () => holder.admin }));
vi.mock("@/server/munchVideos", () => ({
  loadMunchVideo: async (date: string, edition: string) =>
    date === "2020-01-01"
      ? null
      : {
          date,
          edition,
          questionId: "N2-VOC-0114",
          seconds: 15,
          posts: [
            { platform: "youtube", title: "Title", text: "Text", tags: ["JLPT"] },
            { platform: "instagram", title: null, text: "Caption", tags: ["JLPT"] },
          ],
        },
  openMunchVideo: async () => new Response(new Uint8Array(8)),
  signMunchVideo: async (...args: unknown[]) => {
    holder.signed.push(args);
    return "https://r2.example.com/social/video.mp4?signature=1";
  },
}));

import { NextRequest } from "next/server";
import { GET as callback } from "@/app/api/admin/social/instagram/callback/route";
import { GET as connect } from "@/app/api/admin/social/instagram/connect/route";
import { POST as cron } from "@/app/api/cron/social-publish/route";
import { loadInstagramState, publishInstagramDay, removeInstagramAccount, saveInstagramAccount } from "@/server/instagramAccount";
import { openToken } from "@/server/tokenCipher";
import { saveYoutubeAccount } from "@/server/youtubeAccount";

const client = { appId: "100", appSecret: "app-secret", configId: "300" };
const profile = { id: "17841", name: "gokaku.me" };
const DAY = "2026-12-26";
const CONNECT = "https://gokaku.me/api/admin/social/instagram/connect";
const CALLBACK = "https://gokaku.me/api/admin/social/instagram/callback";
const SCOPES = ["instagram_basic", "instagram_content_publish", "business_management"];
const DAY_SECONDS = 24 * 3600;

let db: PGlite;
let meta: {
  exchange: () => Response;
  debug: () => Response;
  accounts: () => Response;
  renew: () => Response;
  create: () => Response;
  status: () => Response;
  publish: () => Response;
  created: { token: string | null; body: unknown }[];
  published: number;
  revoked: string[];
};

const usable = (expires = 0, scopes = SCOPES) => Response.json({ data: { is_valid: true, expires_at: expires, scopes } });
const expiresIn = (days: number) => Math.floor(Date.now() / 1000) + days * DAY_SECONDS;
const refused = (code: number, subcode?: number) => Response.json({ error: { code, error_subcode: subcode } }, { status: 400 });

function answerMeta(url: URL, init?: RequestInit): Response {
  const path = url.pathname.replace("/v27.0", "");
  if (path === "/oauth/access_token") return meta.exchange();
  if (path === "/oauth/revoke") {
    meta.revoked.push(url.searchParams.get("revoke_token") ?? "");
    return Response.json({ success: true });
  }
  if (path === "/debug_token") return meta.debug();
  if (path === "/me/assigned_instagram_accounts") return meta.accounts();
  if (path === "/me") return Response.json({ client_business_id: "500" });
  if (path === "/500/system_user_access_tokens") return meta.renew();
  if (path === `/${profile.id}/media_publish`) {
    meta.published += 1;
    return meta.publish();
  }
  if (path === `/${profile.id}/media` && init?.method === "POST") {
    meta.created.push({ token: new Headers(init.headers).get("authorization"), body: JSON.parse(String(init.body)) });
    return meta.create();
  }
  if (path === "/900") return meta.status();
  throw new Error(`unexpected request: ${path}`);
}

beforeAll(async () => {
  db = await createTestDatabase();
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.exec("delete from public.social_accounts; delete from public.social_posts;");
  holder.service = pgliteServiceClient(db);
  holder.admin = true;
  holder.signed = [];
  vi.stubEnv("META_APP_ID", client.appId);
  vi.stubEnv("META_APP_SECRET", client.appSecret);
  vi.stubEnv("INSTAGRAM_LOGIN_CONFIG_ID", client.configId);
  vi.stubEnv("YOUTUBE_CLIENT_ID", "");
  vi.stubEnv("YOUTUBE_CLIENT_SECRET", "");
  vi.stubEnv("CRON_SECRET", "cron");
  meta = {
    exchange: () => Response.json({ access_token: "meta-token" }),
    debug: () => usable(),
    accounts: () => Response.json({ data: [{ id: profile.id, username: profile.name }] }),
    renew: () => Response.json({ access_token: "renewed-token" }),
    create: () => Response.json({ id: "900" }),
    status: () => Response.json({ status_code: "FINISHED" }),
    publish: () => Response.json({ id: `media-${meta.published}` }),
    created: [],
    published: 0,
    revoked: [],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = new URL(input);
      if (url.origin === "https://oauth2.googleapis.com") return Response.json({ error: "invalid_grant" }, { status: 400 });
      return answerMeta(url, init);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function rows(table: string): Promise<Record<string, unknown>[]> {
  return (await db.query<Record<string, unknown>>(`select * from public.${table}`)).rows;
}

async function storedToken(): Promise<string | null> {
  const [account] = await rows("social_accounts");
  return openToken(String(account.sealed_token), client.appSecret);
}

describe("platforms", () => {
  it.each(["youtube", "instagram"])("accepts %s", async (platform) => {
    await asRole(db, "service_role", null, async (tx) => {
      await tx.query("insert into public.social_accounts (platform, account_id, account_name, sealed_token) values ($1, '1', 'name', 'sealed')", [platform]);
      await tx.query("insert into public.social_posts (platform, edition, post_date, question_id) values ($1, 'en', '2026-12-26', 'N2-VOC-0114')", [platform]);
    });
  });

  it("refuses any other platform", async () => {
    const insert = "insert into public.social_posts (platform, edition, post_date, question_id) values ('tiktok', 'en', '2026-12-26', 'N2-VOC-0114')";
    await expect(asRole(db, "service_role", null, (tx) => tx.query(insert))).rejects.toMatchObject({ code: "23514" });
  });
});

describe("connecting", () => {
  async function start(): Promise<{ state: string; cookie: string }> {
    const response = await connect(new NextRequest(CONNECT));
    const target = new URL(response.headers.get("location") ?? "");
    expect(target.searchParams.get("redirect_uri")).toBe(CALLBACK);
    return {
      state: target.searchParams.get("state") ?? "",
      cookie: `gk_instagram_state=${response.cookies.get("gk_instagram_state")?.value}`,
    };
  }

  async function finish(query: string, cookie: string): Promise<string | null> {
    const response = await callback(new NextRequest(`${CALLBACK}?${query}`, { headers: { cookie } }));
    return response.headers.get("location");
  }

  async function connectOnce(): Promise<string | null> {
    const { state, cookie } = await start();
    return finish(`code=code&state=${state}`, cookie);
  }

  it("stores the account and never the readable token", async () => {
    expect(await connectOnce()).toBe("https://gokaku.me/admin/social?instagram=connected");
    const [account] = await rows("social_accounts");
    expect(account).toMatchObject({ platform: "instagram", account_id: profile.id, account_name: profile.name, needs_reconnect: false });
    expect(JSON.stringify(account)).not.toContain("meta-token");
    expect(await storedToken()).toBe("meta-token");
    expect(JSON.stringify(await loadInstagramState())).not.toContain(String(account.sealed_token));
  });

  it("refuses an answer that this browser did not ask for", async () => {
    const { cookie } = await start();
    expect(await finish("code=code&state=someone-else", cookie)).toContain("instagram=expired");
    expect(await rows("social_accounts")).toEqual([]);
  });

  it("reports a cancelled authorization", async () => {
    const { state, cookie } = await start();
    expect(await finish(`error=access_denied&state=${state}`, cookie)).toContain("instagram=denied");
  });

  it("refuses a login configuration that cannot publish or cannot be renewed", async () => {
    meta.debug = () => usable(0, ["instagram_basic"]);
    expect(await connectOnce()).toContain("instagram=missing_scope");
    meta.debug = () => usable(expiresIn(60), SCOPES.slice(0, 2));
    expect(await connectOnce()).toContain("instagram=missing_scope");
    expect(await rows("social_accounts")).toEqual([]);
  });

  it("needs exactly one account", async () => {
    meta.accounts = () => Response.json({ data: [] });
    expect(await connectOnce()).toContain("instagram=no_account");
    meta.accounts = () => Response.json({ data: [{ id: "1", username: "a" }, { id: "2", username: "b" }] });
    expect(await connectOnce()).toContain("instagram=many_accounts");
    expect(await rows("social_accounts")).toEqual([]);
  });

  it("reports a refused exchange without writing the token or the secret to the log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    meta.exchange = () => refused(100);
    expect(await connectOnce()).toContain("instagram=failed");
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/meta-token|app-secret/);
  });

  it("does not exist for anyone but administrators or before it is set up", async () => {
    const { state, cookie } = await start();
    holder.admin = false;
    expect((await connect(new NextRequest(CONNECT))).status).toBe(404);
    expect(await finish(`code=code&state=${state}`, cookie)).toBeNull();
    holder.admin = true;
    vi.stubEnv("INSTAGRAM_LOGIN_CONFIG_ID", "");
    expect((await connect(new NextRequest(CONNECT))).status).toBe(404);
    expect(await loadInstagramState()).toEqual({ kind: "not_configured" });
  });

  it("withdraws the authorization when disconnecting", async () => {
    await saveInstagramAccount(client, profile, "meta-token");
    expect(await removeInstagramAccount()).toBe(true);
    expect(meta.revoked).toEqual(["meta-token"]);
    expect(await loadInstagramState()).toEqual({ kind: "not_connected" });
  });
});

describe("publishing", () => {
  beforeEach(async () => {
    await saveInstagramAccount(client, profile, "meta-token");
  });

  it("publishes a day once however often it runs", async () => {
    expect(await publishInstagramDay(DAY)).toEqual({ status: "published", externalId: "media-1" });
    expect(await publishInstagramDay(DAY)).toEqual({ status: "already_published" });
    expect(meta.published).toBe(1);
    expect(meta.created).toEqual([
      {
        token: "Bearer meta-token",
        body: { media_type: "REELS", video_url: "https://r2.example.com/social/video.mp4?signature=1", caption: "Caption", share_to_feed: true },
      },
    ]);
    expect(holder.signed[0]).toEqual([DAY, "en", 900]);
  });

  it("publishes once when two runs start together", async () => {
    const results = await Promise.all([publishInstagramDay(DAY), publishInstagramDay(DAY)]);
    expect(results.filter((result) => result.status === "published")).toHaveLength(1);
    expect(meta.published).toBe(1);
  });

  it("tries again after a refusal", async () => {
    meta.create = () => refused(9004, 2207052);
    expect(await publishInstagramDay(DAY)).toEqual({ status: "failed", reason: "meta_9004_2207052" });
    expect(await loadInstagramState()).toMatchObject({ posts: [{ status: "failed", reason: "meta_9004_2207052" }] });
    meta.create = () => Response.json({ id: "900" });
    expect(await publishInstagramDay(DAY)).toMatchObject({ status: "published" });
  });

  it("does not publish again when the first result is unknown", async () => {
    meta.publish = () => new Response(null, { status: 503 });
    expect(await publishInstagramDay(DAY)).toEqual({ status: "unconfirmed" });
    meta.publish = () => Response.json({ id: "media-again" });
    expect(await publishInstagramDay(DAY)).toEqual({ status: "unconfirmed" });
    expect(meta.published).toBe(1);
    expect(await rows("social_posts")).toMatchObject([{ status: "posting", reason: "no_answer" }]);
  });

  it("stops and asks to reconnect when the authorization was withdrawn", async () => {
    meta.debug = () => Response.json({ data: { is_valid: false, scopes: [] } });
    expect(await publishInstagramDay(DAY)).toEqual({ status: "needs_reconnect" });
    expect(await loadInstagramState()).toMatchObject({ kind: "connected", needsReconnect: true });
    expect(await rows("social_posts")).toEqual([]);
  });

  it("asks to reconnect when the app secret has changed", async () => {
    vi.stubEnv("META_APP_SECRET", "rotated");
    expect(await publishInstagramDay(DAY)).toEqual({ status: "needs_reconnect" });
    expect(await loadInstagramState()).toMatchObject({ kind: "connected", needsReconnect: true });
  });

  it("keeps the connection when Meta cannot check the authorization", async () => {
    meta.debug = () => refused(1);
    expect(await publishInstagramDay(DAY)).toEqual({ status: "token_failed" });
    expect(await loadInstagramState()).toMatchObject({ needsReconnect: false });
    expect(await rows("social_posts")).toEqual([]);
  });

  it("says so when the day has no video", async () => {
    expect(await publishInstagramDay("2020-01-01")).toEqual({ status: "no_video" });
  });
});

describe("renewing", () => {
  beforeEach(async () => {
    await saveInstagramAccount(client, profile, "meta-token");
  });

  it("stores a new sealed token before the old one lapses and publishes with it", async () => {
    meta.debug = () => usable(expiresIn(20));
    expect(await publishInstagramDay(DAY)).toMatchObject({ status: "published" });
    expect(meta.created[0].token).toBe("Bearer renewed-token");
    expect(await storedToken()).toBe("renewed-token");
    expect(JSON.stringify(await rows("social_accounts"))).not.toContain("renewed-token");
  });

  it("renews even on a day without a video", async () => {
    meta.debug = () => usable(expiresIn(20));
    expect(await publishInstagramDay("2020-01-01")).toEqual({ status: "no_video" });
    expect(await storedToken()).toBe("renewed-token");
  });

  it.each([
    ["never expires", () => usable()],
    ["is still fresh", () => usable(expiresIn(50))],
  ])("leaves a token alone that %s", async (_, debug) => {
    meta.debug = debug;
    expect(await publishInstagramDay(DAY)).toMatchObject({ status: "published" });
    expect(await storedToken()).toBe("meta-token");
  });

  it("goes on with the valid token when renewing fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    meta.debug = () => usable(expiresIn(20));
    meta.renew = () => refused(2);
    expect(await publishInstagramDay(DAY)).toMatchObject({ status: "published" });
    expect(await storedToken()).toBe("meta-token");
    expect(JSON.stringify(log.mock.calls)).not.toContain("meta-token");
  });
});

describe("POST /api/cron/social-publish", () => {
  function run() {
    return cron(new Request("https://gokaku.me/api/cron/social-publish", { method: "POST", headers: { authorization: "Bearer cron" } }));
  }

  it("stays quiet before an account is connected or the app is set up", async () => {
    expect(await (await run()).json()).toEqual({ ok: true, youtube: { status: "not_configured" }, instagram: { status: "not_connected" } });
    vi.stubEnv("META_APP_ID", "");
    const response = await run();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, youtube: { status: "not_configured" }, instagram: { status: "not_configured" } });
  });

  it("publishes to Instagram when YouTube fails, and reports the failure", async () => {
    vi.stubEnv("YOUTUBE_CLIENT_ID", "client");
    vi.stubEnv("YOUTUBE_CLIENT_SECRET", "secret");
    await saveYoutubeAccount({ clientId: "client", clientSecret: "secret" }, { id: "UC1", name: "Gokaku" }, "refresh-token");
    await saveInstagramAccount(client, profile, "meta-token");
    const response = await run();
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ ok: false, youtube: { status: "needs_reconnect" }, instagram: { status: "published" } });
  });

  it("returns no secret", async () => {
    await saveInstagramAccount(client, profile, "meta-token");
    const response = await run();
    expect(response.status).toBe(200);
    expect(await response.text()).not.toMatch(/meta-token|app-secret|signature/);
  });
});
