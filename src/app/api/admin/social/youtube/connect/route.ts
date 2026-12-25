import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "@/server/admin";
import { readYoutubeClient, youtubeAuthorizeUrl } from "@/server/youtube";
import { YOUTUBE_CALLBACK_PATH, YOUTUBE_OAUTH_PATH, YOUTUBE_STATE_COOKIE } from "@/social/youtubeOauth";

export const dynamic = "force-dynamic";

const STATE_SECONDS = 600;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const client = readYoutubeClient();
  if (!client || !(await isAdmin())) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const { origin, protocol } = request.nextUrl;
  const state = randomBytes(32).toString("base64url");
  const response = NextResponse.redirect(youtubeAuthorizeUrl(client, `${origin}${YOUTUBE_CALLBACK_PATH}`, state));
  response.cookies.set(YOUTUBE_STATE_COOKIE, state, {
    httpOnly: true,
    secure: protocol === "https:",
    sameSite: "lax",
    path: YOUTUBE_OAUTH_PATH,
    maxAge: STATE_SECONDS,
  });
  return response;
}
