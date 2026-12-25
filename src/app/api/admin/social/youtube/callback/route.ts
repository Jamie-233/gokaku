import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "@/server/admin";
import { answersOwnState, returnToAdmin } from "@/server/socialOauth";
import { exchangeYoutubeCode, readYoutubeChannel, readYoutubeClient, type YoutubeClient } from "@/server/youtube";
import { saveYoutubeAccount } from "@/server/youtubeAccount";
import { YOUTUBE_CALLBACK_PATH, YOUTUBE_STATE, type YoutubeOutcome } from "@/social/youtubeOauth";

export const dynamic = "force-dynamic";

async function connect(client: YoutubeClient, request: NextRequest): Promise<YoutubeOutcome> {
  if (!answersOwnState(request, YOUTUBE_STATE)) return "expired";
  const { searchParams, origin } = request.nextUrl;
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
  return returnToAdmin(request, YOUTUBE_STATE, "youtube", outcome);
}
