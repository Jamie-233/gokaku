import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { YOUTUBE_SCOPES } from "@/server/youtube";
import { asRole, createTestDatabase } from "./pglite";
import { pgliteServiceClient } from "./serviceClient";

const holder = vi.hoisted(() => ({ service: null as unknown, admin: true }));

vi.mock("@/server/admin", () => ({ createServiceClient: () => holder.service, isAdmin: async () => holder.admin }));
vi.mock("@/server/munchVideos", () => ({
  loadMunchVideo: async (date: string, edition: string) =>
    date === "2020-01-01"
      ? null
      : { date, edition, questionId: "N2-VOC-0114", seconds: 15, posts: [{ platform: "youtube", title: "Title", text: "Text", tags: ["JLPT"] }] },
  openMunchVideo: async () => new Response(new Uint8Array(8)),
}));

import { NextRequest } from "next/server";
import { GET as connect } from "@/app/api/admin/social/youtube/connect/route";
import { GET as callback } from "@/app/api/admin/social/youtube/callback/route";
import { POST as cron } from "@/app/api/cron/social-publish/route";
import { loadYoutubeState, publishYoutubeDay, removeYoutubeAccount, saveYoutubeAccount } from "@/server/youtubeAccount";

const client = { clientId: "client", clientSecret: "secret" };
const channel = { id: "UC1", name: "Gokaku" };
const DAY = "2026-12-26";
const CALLBACK = "https://gokaku.me/api/admin/social/youtube/callback";

let db: PGlite;
let google: { token: () => Response; channels: () => Response; start: () => Response; send: () => Response; uploads: number; revoked: string[] };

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
  vi.stubEnv("YOUTUBE_CLIENT_ID", client.clientId);
  vi.stubEnv("YOUTUBE_CLIENT_SECRET", client.clientSecret);
  vi.stubEnv("META_APP_ID", "");
  vi.stubEnv("CRON_SECRET", "cron");
  google = {
    token: () => Response.json({ access_token: "access", refresh_token: "refresh-token", scope: YOUTUBE_SCOPES.join(" ") }),
    channels: () => Response.json({ items: [{ id: channel.id, snippet: { title: channel.name } }] }),
    start: () => new Response(null, { status: 200, headers: { location: "https://www.googleapis.com/upload/session" } }),
    send: () => Response.json({ id: `video-${google.uploads}` }, { status: 201 }),
    uploads: 0,
    revoked: [],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      if (input.startsWith("https://oauth2.googleapis.com/token")) return google.token();
      if (input.startsWith("https://oauth2.googleapis.com/revoke")) {
        google.revoked.push(String((init?.body as URLSearchParams).get("token")));
        return new Response(null);
      }
      if (input.includes("/youtube/v3/channels")) return google.channels();
      if (input.includes("uploadType=resumable")) return google.start();
      google.uploads += 1;
      return google.send();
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

describe("access", () => {
  it.each(["social_accounts", "social_posts"])("keeps %s closed to visitors and users", async (table) => {
    const { rows: security } = await db.query(`select relrowsecurity from pg_class where oid = 'public.${table}'::regclass`);
    expect(security).toEqual([{ relrowsecurity: true }]);
    for (const role of ["anon", "authenticated"] as const) {
      await expect(asRole(db, role, null, (tx) => tx.query(`select * from public.${table}`))).rejects.toMatchObject({ code: "42501" });
    }
  });
});

describe("connecting", () => {
  async function start(): Promise<{ state: string; cookie: string }> {
    const response = await connect(new NextRequest("https://gokaku.me/api/admin/social/youtube/connect"));
    const state = new URL(response.headers.get("location") ?? "").searchParams.get("state") ?? "";
    return { state, cookie: `gk_youtube_state=${response.cookies.get("gk_youtube_state")?.value}` };
  }

  function finish(query: string, cookie: string) {
    return callback(new NextRequest(`${CALLBACK}?${query}`, { headers: { cookie } }));
  }

  it("stores the channel and never the readable token", async () => {
    const { state, cookie } = await start();
    const response = await finish(`code=code&state=${state}`, cookie);
    expect(response.headers.get("location")).toBe("https://gokaku.me/admin/social?youtube=connected");
    const [account] = await rows("social_accounts");
    expect(account).toMatchObject({ account_id: "UC1", account_name: "Gokaku", needs_reconnect: false });
    expect(JSON.stringify(account)).not.toContain("refresh-token");
    expect(JSON.stringify(await loadYoutubeState())).not.toContain(String(account.sealed_token));
  });

  it("refuses an answer that this browser did not ask for", async () => {
    const { cookie } = await start();
    const response = await finish("code=code&state=someone-else", cookie);
    expect(response.headers.get("location")).toContain("youtube=expired");
    expect(await rows("social_accounts")).toEqual([]);
  });

  it("reports a cancelled authorization", async () => {
    const { state, cookie } = await start();
    expect((await finish(`error=access_denied&state=${state}`, cookie)).headers.get("location")).toContain("youtube=denied");
  });

  it("reports a failed channel lookup as a failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    google.channels = () => Response.json({ error: { errors: [{ reason: "accessNotConfigured" }] } }, { status: 403 });
    const { state, cookie } = await start();
    expect((await finish(`code=code&state=${state}`, cookie)).headers.get("location")).toContain("youtube=failed");
    expect(console.error).toHaveBeenCalledWith("youtube channel lookup failed: accessNotConfigured");
  });

  it("does not exist for anyone but administrators", async () => {
    const { state, cookie } = await start();
    holder.admin = false;
    expect((await connect(new NextRequest("https://gokaku.me/api/admin/social/youtube/connect"))).status).toBe(404);
    expect((await finish(`code=code&state=${state}`, cookie)).status).toBe(404);
    expect(await rows("social_accounts")).toEqual([]);
  });

  it("withdraws the authorization when disconnecting", async () => {
    await saveYoutubeAccount(client, channel, "refresh-token");
    expect(await removeYoutubeAccount()).toBe(true);
    expect(google.revoked).toEqual(["refresh-token"]);
    expect(await loadYoutubeState()).toEqual({ kind: "not_connected" });
  });
});

describe("publishing", () => {
  beforeEach(async () => {
    await saveYoutubeAccount(client, channel, "refresh-token");
  });

  it("publishes a day once however often it runs", async () => {
    expect(await publishYoutubeDay(DAY)).toEqual({ status: "published", externalId: "video-1" });
    expect(await publishYoutubeDay(DAY)).toEqual({ status: "already_published" });
    expect(google.uploads).toBe(1);
  });

  it("publishes once when two runs start together", async () => {
    const results = await Promise.all([publishYoutubeDay(DAY), publishYoutubeDay(DAY)]);
    expect(results.filter((result) => result.status === "published")).toHaveLength(1);
    expect(google.uploads).toBe(1);
  });

  it("tries again after a refusal", async () => {
    google.start = () => Response.json({ error: { errors: [{ reason: "uploadLimitExceeded" }] } }, { status: 400 });
    expect(await publishYoutubeDay(DAY)).toEqual({ status: "failed", reason: "uploadLimitExceeded" });
    google.start = () => new Response(null, { status: 200, headers: { location: "https://www.googleapis.com/upload/session" } });
    expect(await publishYoutubeDay(DAY)).toMatchObject({ status: "published" });
  });

  it("does not send again when the first result is unknown", async () => {
    google.send = () => new Response(null, { status: 503 });
    expect(await publishYoutubeDay(DAY)).toEqual({ status: "unconfirmed" });
    const sent = google.uploads;
    google.send = () => Response.json({ id: "video-again" }, { status: 201 });
    expect(await publishYoutubeDay(DAY)).toEqual({ status: "unconfirmed" });
    expect(google.uploads).toBe(sent);
  });

  it("stops and asks to reconnect when the authorization was withdrawn", async () => {
    google.token = () => Response.json({ error: "invalid_grant" }, { status: 400 });
    expect(await publishYoutubeDay(DAY)).toEqual({ status: "needs_reconnect" });
    expect(await loadYoutubeState()).toMatchObject({ kind: "connected", needsReconnect: true });
    expect(await rows("social_posts")).toEqual([]);
  });

  it("asks to reconnect when the client secret has changed", async () => {
    vi.stubEnv("YOUTUBE_CLIENT_SECRET", "rotated");
    expect(await publishYoutubeDay(DAY)).toEqual({ status: "needs_reconnect" });
    expect(await loadYoutubeState()).toMatchObject({ kind: "connected", needsReconnect: true });
  });

  it("tells a rejected app from a withdrawn authorization", async () => {
    google.token = () => Response.json({ error: "invalid_client" }, { status: 401 });
    expect(await publishYoutubeDay(DAY)).toEqual({ status: "token_failed" });
    expect(await loadYoutubeState()).toMatchObject({ needsReconnect: false });
    expect(await rows("social_posts")).toEqual([]);
  });

  it("does not report failure when the video is public but could not be recorded", async () => {
    google.send = () => Response.json({ id: "video-1" }, { status: 201 });
    await db.exec("create function public.refuse_update() returns trigger language plpgsql as $$ begin raise exception 'offline'; end $$; create trigger refuse before update on public.social_posts for each row execute function public.refuse_update();");
    try {
      expect(await publishYoutubeDay(DAY)).toEqual({ status: "unconfirmed" });
    } finally {
      await db.exec("drop trigger refuse on public.social_posts; drop function public.refuse_update();");
    }
    expect(await publishYoutubeDay(DAY)).toEqual({ status: "unconfirmed" });
    expect(google.uploads).toBe(1);
  });

  it("says so when the day has no video", async () => {
    expect(await publishYoutubeDay("2020-01-01")).toEqual({ status: "no_video" });
  });
});

describe("POST /api/cron/social-publish", () => {
  function run(secret = "cron") {
    return cron(new Request("https://gokaku.me/api/cron/social-publish", { method: "POST", headers: { authorization: `Bearer ${secret}` } }));
  }

  it("needs the cron secret", async () => {
    expect((await run("wrong")).status).toBe(401);
  });

  it("succeeds quietly before an account is connected or the app is set up", async () => {
    expect((await run()).status).toBe(200);
    vi.stubEnv("YOUTUBE_CLIENT_ID", "");
    expect(await (await run()).json()).toEqual({ ok: true, youtube: { status: "not_configured" }, instagram: { status: "not_configured" } });
  });

  it("fails the job when a connected account could not publish", async () => {
    await saveYoutubeAccount(client, channel, "refresh-token");
    google.token = () => Response.json({ error: "invalid_grant" }, { status: 400 });
    expect((await run()).status).toBe(502);
  });

  it("publishes and returns no secret", async () => {
    await saveYoutubeAccount(client, channel, "refresh-token");
    const response = await run();
    expect(response.status).toBe(200);
    expect(await response.text()).not.toMatch(/refresh-token|access|secret/);
  });
});
