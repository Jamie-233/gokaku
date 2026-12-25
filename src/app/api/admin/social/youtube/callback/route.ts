import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "@/server/admin";
import { exchangeYoutubeCode, readYoutubeChannel, readYoutubeClient, type YoutubeClient } from "@/server/youtube";
import { saveYoutubeAccount } from "@/server/youtubeAccount";
import { YOUTUBE_CALLBACK_PATH, YOUTUBE_OAUTH_PATH, YOUTUBE_STATE_COOKIE, type YoutubeOutcome } from "@/social/youtubeOauth";

export const dynamic = "force-dynamic";

function sameState(actual: string | null, expected: string | undefined): boolean {
  if (!actual || !expected) return false;
  const [left, right] = [Buffer.from(actual), Buffer.from(expected)];
  return left.length === right.length && timingSafeEqual(left, right);
}

async function connect(client: YoutubeClient, request: NextRequest): Promise<YoutubeOutcome> {
  const { searchParams, origin } = request.nextUrl;
  if (!sameState(searchParams.get("state"), request.cookies.get(YOUTUBE_STATE_COOKIE)?.value)) return "expired";
  const code = searchParams.get("code");
  if (!code) return "denied";
  const grant = await exchangeYoutubeCode(client, code, `${origin}${YOUTUBE_CALLBACK_PATH}`);
  if (!grant.ok) return grant.reason;
  const found = await readYoutubeChannel(grant.accessToken);
  if (found.kind === "none") return "no_channel";
  if (found.kind === "failed") {
    console.error(`youtube channel lookup failed: ${found.reason}`);
    return "failed";
  }
  return (await saveYoutubeAccount(client, found.channel, grant.refreshToken)) ? "connected" : "failed";
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const client = readYoutubeClient();
  if (!client || !(await isAdmin())) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const outcome = await connect(client, request).catch(() => "failed" as const);
  if (outcome === "failed") console.error("youtube connection failed");
  const response = NextResponse.redirect(new URL(`/admin/social?youtube=${outcome}`, request.nextUrl.origin));
  response.cookies.set(YOUTUBE_STATE_COOKIE, "", { path: YOUTUBE_OAUTH_PATH, maxAge: 0 });
  return response;
}
